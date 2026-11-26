package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PostgresTestBase;
import com.deltafinance.transactions.application.SearchIndexBackfillService;
import com.deltafinance.transactions.config.SearchProperties;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Backfill retomável, pausável e idempotente; FULL só após conferir a contagem. */
@AutoConfigureMockMvc
@TestPropertySource(
    properties = {"delta.search.batch-size=2", "delta.search.max-batches-per-tick=1"})
class SearchIndexBackfillIT extends PostgresTestBase {

  private static final String USER = "alice.backfill";
  private static final String PASSWORD = "cavalo correto bateria grampo";

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;
  @Autowired private SearchIndexBackfillService backfillService;
  @Autowired private com.deltafinance.transactions.config.SearchBackfillScheduler scheduler;
  @Autowired private SearchProperties searchProperties;

  private AuthTestClient client;
  private String accountId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    searchProperties.setBackfillEnabled(true);
    client = new AuthTestClient(mockMvc, jsonMapper).csrf();
    client.register(USER, PASSWORD).login(USER, PASSWORD);
    accountId = createAccount();
  }

  @Test
  void interrompeEPausaSemDuplicarNemOmitirTokens() throws Exception {
    for (int index = 0; index < 7; index++) {
      createTransaction("Registro " + index, "2026-10-0" + (index + 1));
    }
    // Um lote por tick: cada chamada avança 2 transações. Interrompe e retoma três vezes.
    for (int interruption = 0; interruption < 3; interruption++) {
      assertThat(backfillService.runTick()).isEqualTo(1);
      assertThat(state("status")).isEqualTo("RUNNING");
      backfillService.pauseOwned();
      assertThat(state("status")).isEqualTo("PAUSED");
    }
    searchProperties.setBackfillEnabled(false);
    assertThat(backfillService.runTick()).isZero();
    assertThat(state("status")).isEqualTo("PAUSED");

    searchProperties.setBackfillEnabled(true);
    completa();
    assertThat(state("status")).isEqualTo("COMPLETED");
    UUID userId = userId();
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(distinct transaction_id) from transaction_search_token"
                    + " where user_id = ?",
                Long.class,
                userId))
        .isEqualTo(7);
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) - count(distinct (transaction_id, field_source, token_kind,"
                    + " token_hmac, key_version)) from transaction_search_token where user_id = ?",
                Long.class,
                userId))
        .isZero();
  }

  @Test
  void flagDesligadaMarcaPausedSemDependerDoShutdown() throws Exception {
    for (int index = 0; index < 3; index++) {
      createTransaction("Pausa " + index, "2026-10-0" + (index + 1));
    }
    assertThat(backfillService.runTick()).isEqualTo(1);
    assertThat(state("status")).isEqualTo("RUNNING");

    searchProperties.setBackfillEnabled(false);
    scheduler.tick();
    assertThat(state("status")).isEqualTo("PAUSED");

    searchProperties.setBackfillEnabled(true);
    completa();
    assertThat(state("status")).isEqualTo("COMPLETED");
  }

  @Test
  void descricaoIlegivelSemTokensReportaDegradadoEmVezDeLoopInfinito() throws Exception {
    createTransaction("Registro corrompido", "2026-10-01");
    UUID userId = userId();
    jdbcTemplate.update("delete from transaction_search_token where user_id = ?", userId);
    jdbcTemplate.update(
        "update transaction set description_effective_enc = ? where user_id = ?",
        new byte[] {1, 2, 3},
        userId);

    assertThat(backfillService.runTick()).isZero();
    assertThat(state("status")).isEqualTo("DEGRADED");
    assertThat(state("last_error_code")).isEqualTo("BACKFILL_FAILED");
    client.get("/api/v1/transactions?q=registro").andExpect(status().isServiceUnavailable());
  }

  @Test
  void descricaoSemTokensNaoPrendeBackfillEContaCobertura() throws Exception {
    createTransaction("...", "2026-10-01");

    completa();

    assertThat(state("status")).isEqualTo("COMPLETED");
    assertThat(
            jdbcTemplate.queryForObject(
                "select processed_count from transaction_search_index_state where user_id = ?",
                Long.class,
                userId()))
        .isEqualTo(1L);
    JsonNode search = get("/api/v1/transactions?q=teste");
    assertThat(search.path("coverage").path("status").asString()).isEqualTo("FULL");
    assertThat(search.path("coverage").path("indexedCount").asLong()).isEqualTo(1L);
    assertThat(search.path("coverage").path("totalCount").asLong()).isEqualTo(1L);
  }

  @Test
  void novaTransacaoDuranteBackfillMantemPartialAteConferirContagem() throws Exception {
    for (int index = 0; index < 3; index++) {
      createTransaction("Antes " + index, "2026-10-0" + (index + 1));
    }
    backfillService.runTick();
    createTransaction("Durante", "2026-10-20");

    completa();
    assertThat(state("status")).isEqualTo("COMPLETED");
    assertThat(
            jdbcTemplate.queryForObject(
                "select total_count from transaction_search_index_state where user_id = ?",
                Long.class,
                userId()))
        .isEqualTo(4);
    JsonNode search = get("/api/v1/transactions?q=durante");
    assertThat(search.path("items")).hasSize(1);
    assertThat(search.path("coverage").path("status").asString()).isEqualTo("FULL");
  }

  @Test
  void completedComTokensFaltantesVoltaAoBackfill() throws Exception {
    createTransaction("Registro faltante", "2026-10-01");
    completa();
    assertThat(get("/api/v1/transactions?q=registro").path("coverage").path("status").asString())
        .isEqualTo("FULL");

    jdbcTemplate.update("delete from transaction_search_token where user_id = ?", userId());
    assertThat(get("/api/v1/transactions?q=registro").path("coverage").path("status").asString())
        .isEqualTo("PARTIAL");

    completa();
    assertThat(get("/api/v1/transactions?q=registro").path("coverage").path("status").asString())
        .isEqualTo("FULL");
  }

  private void completa() {
    for (int attempt = 0; attempt < 30; attempt++) {
      if (backfillService.runTick() == 0) {
        return;
      }
    }
    throw new IllegalStateException("backfill não convergiu");
  }

  private String state(String column) {
    return jdbcTemplate.queryForObject(
        "select " + column + " from transaction_search_index_state where user_id = ?",
        String.class,
        userId());
  }

  private UUID userId() {
    return jdbcTemplate.queryForObject(
        "select id from app_user where username_normalized = ?", UUID.class, USER);
  }

  private void createTransaction(String description, String postedOn) throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("accountId", accountId);
    body.put("type", "DEBIT");
    body.put("amount", "10.00");
    body.put("description", description);
    body.put("postedOn", postedOn);
    client.post("/api/v1/transactions", body).andExpect(status().isCreated());
  }

  private String createAccount() throws Exception {
    String content =
        client
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", "CASH",
                    "alias", "Conta backfill",
                    "referenceBalance", "1000.00",
                    "referenceDate", "2026-10-01T12:00:00Z",
                    "currency", "BRL"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return jsonMapper.readTree(content).path("id").asString();
  }

  private JsonNode get(String url) throws Exception {
    return jsonMapper.readTree(
        client.get(url).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
  }
}
