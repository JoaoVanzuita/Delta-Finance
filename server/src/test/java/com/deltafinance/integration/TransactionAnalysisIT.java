package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PostgresTestBase;
import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** F27: chave única "Conta nos gastos", direção em lançamento manual e lista sem removidas. */
@AutoConfigureMockMvc
class TransactionAnalysisIT extends PostgresTestBase {

  private static final String ALICE = "alice.analysis";
  private static final String BOB = "bob.analysis";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String RANGE = "from=2026-11-01&to=2026-11-30";

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;

  private AuthTestClient alice;
  private String checking;
  private String wallet;
  private String debit;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .post("/api/v1/categories", Map.of("name", "Transferências F27", "kind", "TRANSFER"))
        .andExpect(status().isCreated());
    checking = createAccount("Conta corrente");
    wallet = createAccount("Carteira");
    debit = createTransaction("OUT", checking, "60.00", "Saque", "2026-11-03");
    createTransaction("OUT", checking, "40.00", "Mercado", "2026-11-04");
  }

  @Test
  void naoContarERetomarMudaOsGastosEERepetirOEstadoENoOp() throws Exception {
    assertThat(expenses()).isEqualTo("100.00");

    JsonNode ignored = put(debit, Map.of("counts", false));
    assertThat(ignored.path("excludedFromAnalysis").asBoolean()).isTrue();
    assertThat(expenses()).isEqualTo("40.00");
    put(debit, Map.of("counts", false));
    assertThat(expenses()).isEqualTo("40.00");

    JsonNode counted = put(debit, Map.of("counts", true));
    assertThat(counted.path("excludedFromAnalysis").asBoolean()).isFalse();
    assertThat(expenses()).isEqualTo("100.00");
    put(debit, Map.of("counts", true));
    assertThat(expenses()).isEqualTo("100.00");
  }

  @Test
  void transferenciaPropriaComContraparteConfirmaAEscolhaDoTitular() throws Exception {
    String credit = createTransaction("IN", wallet, "60.00", "Saque", "2026-11-03");
    JsonNode matched =
        put(debit, Map.of("counts", false, "ownTransfer", Map.of("counterpartId", credit)));

    assertThat(matched.path("reconciliationState").asString()).isEqualTo("MATCHED");
    assertThat(expenses()).isEqualTo("40.00");
    JsonNode confirmed = json(get("/api/v1/internal-matches?status=CONFIRMED"));
    assertThat(confirmed.path("items").get(0).path("origin").asString()).isEqualTo("USER");
    // A escolha do titular não tem desfazer: voltar a contar por aqui é recusado sem efeito.
    JsonNode refusal =
        json(
            alice
                .put("/api/v1/transactions/" + debit + "/analysis", Map.of("counts", true))
                .andExpect(status().isConflict())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(refusal.path("code").asString()).isEqualTo("TRANSFER_CHOICE_CONFIRMED");
    assertThat(expenses()).isEqualTo("40.00");
  }

  @Test
  void transferenciaPropriaSemContraparteAplicaACategoriaCanonica() throws Exception {
    JsonNode categorized = put(debit, Map.of("counts", false, "ownTransfer", Map.of()));

    assertThat(categorized.path("categoryId").asString()).isNotBlank();
    assertThat(expenses()).isEqualTo("40.00");
  }

  @Test
  void transferenciaPropriaExigeNaoContar() throws Exception {
    alice
        .put(
            "/api/v1/transactions/" + debit + "/analysis",
            Map.of("counts", true, "ownTransfer", Map.of()))
        .andExpect(status().isUnprocessableEntity());
    alice
        .put("/api/v1/transactions/" + debit + "/analysis", Map.of())
        .andExpect(status().is4xxClientError());
  }

  @Test
  void lancamentoDeOutroTitularResponde404() throws Exception {
    AuthTestClient bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);
    bob.put("/api/v1/transactions/" + debit + "/analysis", Map.of("counts", false))
        .andExpect(status().isNotFound());
    assertThat(expenses()).isEqualTo("100.00");
  }

  @Test
  void direcaoECoerenteComOTipoLegado() throws Exception {
    Map<String, Object> request = new LinkedHashMap<>();
    request.put("accountId", checking);
    request.put("direction", "IN");
    request.put("type", "DEBIT");
    request.put("amount", "10.00");
    request.put("description", "Conflito");
    request.put("postedOn", "2026-11-05");
    alice.post("/api/v1/transactions", request).andExpect(status().isUnprocessableEntity());

    request.remove("direction");
    request.remove("type");
    alice.post("/api/v1/transactions", request).andExpect(status().isUnprocessableEntity());

    request.put("direction", "SIDEWAYS");
    alice.post("/api/v1/transactions", request).andExpect(status().isUnprocessableEntity());

    request.put("direction", "IN");
    JsonNode created =
        json(
            alice
                .post("/api/v1/transactions", request)
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(created.path("type").asString()).isEqualTo("CREDIT");
    assertThat(created.path("amount").asString()).isEqualTo("10.00");

    request.remove("direction");
    request.put("type", "REFUND");
    request.put("relatedTransactionId", debit);
    alice.post("/api/v1/transactions", request).andExpect(status().isCreated());
  }

  @Test
  void transferenciaPorDirecaoCriaAsDuasPernas() throws Exception {
    Map<String, Object> request = new LinkedHashMap<>();
    request.put("accountId", checking);
    request.put("direction", "TRANSFER");
    request.put("transferAccountId", wallet);
    request.put("amount", "25.00");
    request.put("description", "Reserva");
    request.put("postedOn", "2026-11-06");
    JsonNode created =
        json(
            alice
                .post("/api/v1/transactions", request)
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(created.path("type").asString()).isEqualTo("TRANSFER");
  }

  @Test
  void listaPadraoEscondeRemovidasNaOrigemETodasAsTrazDeVolta() throws Exception {
    jdbcTemplate.update(
        "update transaction set status = 'SOURCE_REMOVED', reconciliation_state = 'SOURCE_REMOVED'"
            + " where id = ?",
        java.util.UUID.fromString(debit));

    JsonNode byDefault = json(get("/api/v1/transactions?limit=100"));
    assertThat(byDefault.path("items")).hasSize(1);
    assertThat(byDefault.path("total").asInt()).isEqualTo(1);

    JsonNode all = json(get("/api/v1/transactions?limit=100&status=ALL"));
    assertThat(all.path("items")).hasSize(2);
    assertThat(all.path("total").asInt()).isEqualTo(2);

    JsonNode only = json(get("/api/v1/transactions?limit=100&status=SOURCE_REMOVED"));
    assertThat(only.path("items")).hasSize(1);
    assertThat(only.path("items").get(0).path("id").asString()).isEqualTo(debit);

    JsonNode summary = json(get("/api/v1/transactions/summary?" + RANGE));
    assertThat(summary.path("excluded").toString()).doesNotContain("OTHER");
  }

  private String expenses() throws Exception {
    return json(get("/api/v1/dashboard/summary?" + RANGE)).path("expenses").asString();
  }

  private JsonNode put(String id, Map<String, Object> body) throws Exception {
    return json(
        alice
            .put("/api/v1/transactions/" + id + "/analysis", body)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private String get(String path) throws Exception {
    return alice
        .get(path)
        .andExpect(status().isOk())
        .andReturn()
        .getResponse()
        .getContentAsString();
  }

  private String createAccount(String alias) throws Exception {
    return json(alice
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", "BANK",
                    "alias", alias,
                    "currency", "BRL",
                    "referenceBalance", "0.00",
                    "referenceDate", "2026-11-01T12:00:00Z"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private String createTransaction(
      String direction, String account, String amount, String description, String postedOn)
      throws Exception {
    return json(alice
            .post(
                "/api/v1/transactions",
                Map.of(
                    "accountId", account,
                    "direction", direction,
                    "amount", amount,
                    "description", description,
                    "postedOn", postedOn))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}
