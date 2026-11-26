package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.shared.crypto.IndexHmacService;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PostgresTestBase;
import com.deltafinance.transactions.application.SearchIndexBackfillService;
import com.deltafinance.transactions.application.SearchIndexStateService;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Rotação de chave de índice: consulta multi-versão, REBUILDING e limpeza após reindexar. */
@AutoConfigureMockMvc
@org.springframework.test.context.TestPropertySource(properties = "delta.search.batch-size=2")
class SearchIndexRotationIT extends PostgresTestBase {

  private static final String USER = "alice.rotacao";
  private static final String PASSWORD = "cavalo correto bateria grampo";

  @org.springframework.boot.test.context.TestConfiguration
  static class RotationKeys {
    @org.springframework.context.annotation.Bean
    @org.springframework.context.annotation.Primary
    com.deltafinance.shared.crypto.KeyRing rotationKeyRing() {
      return new com.deltafinance.shared.crypto.KeyRing(
          java.util.Map.of(1, key((byte) 0x11)),
          1,
          java.util.Map.of(1, key((byte) 0x33), 2, key((byte) 0x44)),
          2);
    }

    private static javax.crypto.SecretKey key(byte seed) {
      byte[] material = new byte[32];
      java.util.Arrays.fill(material, seed);
      return new javax.crypto.spec.SecretKeySpec(material, "AES");
    }
  }

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;
  @Autowired private IndexHmacService hmacService;
  @Autowired private SearchIndexStateService stateService;
  @Autowired private SearchIndexBackfillService backfillService;

  private AuthTestClient client;
  private String accountId;
  private UUID userId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    client = new AuthTestClient(mockMvc, jsonMapper).csrf();
    client.register(USER, PASSWORD).login(USER, PASSWORD);
    accountId = createAccount();
    userId =
        jdbcTemplate.queryForObject(
            "select id from app_user where username_normalized = ?", UUID.class, USER);
  }

  @Test
  void fingerprintDivergenteForcaReindexacaoAntesDeFull() throws Exception {
    createTransaction("Mercado fingerprint");
    for (int attempt = 0; attempt < 10; attempt++) {
      if (backfillService.runTick() == 0) {
        break;
      }
    }
    assertThat(stateService.coverage(userId).status()).isEqualTo("FULL");

    jdbcTemplate.update(
        "update transaction_search_index_state set key_fingerprint = 'divergente' where user_id = ?",
        userId);
    assertThat(stateService.coverage(userId).status()).isEqualTo("PARTIAL");

    for (int attempt = 0; attempt < 10; attempt++) {
      if (backfillService.runTick() == 0) {
        break;
      }
    }
    assertThat(stateService.coverage(userId).status()).isEqualTo("FULL");
  }

  @Test
  void consultaVersaoAnteriorDuranteATransicaoELimpaAposReindexar() throws Exception {
    String transactionId = createTransaction("Mercado do bairro");
    UUID id = UUID.fromString(transactionId);

    // Simula token legado da versão 1, como se a transação tivesse sido indexada antes da rotação.
    jdbcTemplate.update(
        "insert into transaction_search_token"
            + " (id, user_id, transaction_id, field_source, token_kind, token_hmac, key_version,"
            + " created_at) values (?, ?, ?, 'EFFECTIVE', 'EXACT', ?, 1, now())",
        UUID.randomUUID(),
        userId,
        id,
        hmacService.searchToken(userId, 1, "legado"));

    JsonNode legacy = search("legado");
    assertThat(legacy.path("items")).hasSize(1);
    assertThat(legacy.path("coverage").path("status").asString()).isNotEqualTo("UNAVAILABLE");

    stateService.markRebuilding(userId, hmacService.activeKeyVersion());
    assertThat(search("mercado").path("coverage").path("status").asString())
        .isEqualTo("REBUILDING");

    for (int attempt = 0; attempt < 10; attempt++) {
      if (backfillService.runTick() == 0) {
        break;
      }
    }
    assertThat(search("mercado").path("coverage").path("status").asString()).isEqualTo("FULL");
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from transaction_search_token where user_id = ? and key_version = 1",
                Long.class,
                userId))
        .isZero();
    assertThat(search("legado").path("items")).isEmpty();
    assertThat(search("mercado").path("items")).hasSize(1);
  }

  @Test
  void rotacaoRealComHistoricoMaiorQueUmLoteConcluiPorCheckpoint() throws Exception {
    for (int index = 1; index <= 5; index++) {
      createTransaction("Rotacao " + index);
    }
    jdbcTemplate.update(
        "update transaction_search_token set key_version = 1 where user_id = ?", userId);
    jdbcTemplate.update(
        """
        insert into transaction_search_index_state
          (user_id, status, key_version, key_fingerprint, processed_count, total_count, completed_at,
           updated_at, version)
        values (?, 'COMPLETED', 1, ?, 5, 5, now(), now(), 0)
        """,
        userId,
        hmacService.indexFingerprint(1));

    for (int attempt = 0; attempt < 10; attempt++) {
      if (backfillService.runTick() == 0) {
        break;
      }
    }

    JsonNode result = search("rotacao");
    assertThat(result.path("items")).hasSize(5);
    assertThat(result.path("coverage").path("status").asString()).isEqualTo("FULL");
    assertThat(
            jdbcTemplate.queryForObject(
                "select key_version from transaction_search_index_state where user_id = ?",
                Integer.class,
                userId))
        .isEqualTo(hmacService.activeKeyVersion());
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from transaction_search_token where user_id = ? and key_version = 1",
                Long.class,
                userId))
        .isZero();
  }

  @Test
  void correcaoDeDescricaoDuranteRotacaoRemoveTokensDaVersaoAntiga() throws Exception {
    String transactionId = createTransaction("Mercado antigo");
    UUID id = UUID.fromString(transactionId);
    jdbcTemplate.update(
        "insert into transaction_search_token"
            + " (id, user_id, transaction_id, field_source, token_kind, token_hmac, key_version,"
            + " created_at) values (?, ?, ?, 'EFFECTIVE', 'EXACT', ?, 1, now())",
        UUID.randomUUID(),
        userId,
        id,
        hmacService.searchToken(userId, 1, "legado"));
    stateService.markRebuilding(userId, hmacService.activeKeyVersion());

    client
        .patch("/api/v1/transactions/" + transactionId, Map.of("description", "Padaria nova"))
        .andExpect(status().isOk());

    assertThat(search("legado").path("items")).isEmpty();
    assertThat(search("padaria").path("items")).hasSize(1);
  }

  private JsonNode search(String term) throws Exception {
    return jsonMapper.readTree(
        client
            .get("/api/v1/transactions?q=" + term)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private String createTransaction(String description) throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("accountId", accountId);
    body.put("type", "DEBIT");
    body.put("amount", "10.00");
    body.put("description", description);
    body.put("postedOn", "2026-10-01");
    String content =
        client
            .post("/api/v1/transactions", body)
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return jsonMapper.readTree(content).path("id").asString();
  }

  private String createAccount() throws Exception {
    String content =
        client
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", "CASH",
                    "alias", "Conta rotação",
                    "referenceBalance", "1000.00",
                    "referenceDate", "2026-10-01T12:00:00Z",
                    "currency", "BRL"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return jsonMapper.readTree(content).path("id").asString();
  }
}
