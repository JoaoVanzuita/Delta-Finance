package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PostgresTestBase;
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

/** Limite com vigência (ADR-0028, R15/R16): daqui em diante, geral calculado e escopo de edição. */
@AutoConfigureMockMvc
class BudgetHistoryIT extends PostgresTestBase {

  private static final String ALICE = "alice.budget.history";
  private static final String BOB = "bob.budget.history";
  private static final String PASSWORD = "cavalo correto bateria grampo";

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;

  private AuthTestClient alice;
  private AuthTestClient bob;
  private String accountId;
  private String foodCategory;
  private String foodToken;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);
    accountId = createAccount(alice, "Conta histórico");
    foodCategory = createCategory(alice, "Alimentação histórico");
    createTransaction(alice, accountId, "100.00", "Compra 100", "2026-11-02", foodCategory, null);
    createTransaction(alice, accountId, "40.00", "Compra 40", "2026-11-03", foodCategory, null);

    foodToken =
        json(alice
                .putWithHeader(
                    "/api/v1/budgets/months/2026-11/limits/categories/" + foodCategory,
                    Map.of("limit", "200.00", "currency", "BRL"),
                    "Budget-Precondition",
                    "create/" + UUID.randomUUID())
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("writeToken")
            .asString();
  }

  @Test
  void limiteVaiDoMesDefinidoEmDianteENadaECopiadoParaTras() throws Exception {
    JsonNode november = month(alice, "2026-11");
    assertThat(november.path("periodStart").asString()).isEqualTo("2026-11-01");
    assertThat(november.path("general").path("spent").asString()).isEqualTo("140.00");
    // R16: com limite por categoria, o geral é a soma das categorias.
    assertThat(november.path("general").path("limit").asString()).isEqualTo("200.00");
    assertThat(november.path("general").path("limitDerived").asBoolean()).isTrue();
    assertThat(november.path("general").path("remaining").asString()).isEqualTo("60.00");
    assertThat(november.path("general").path("percentage").asString()).isEqualTo("70");

    assertThat(month(alice, "2026-10").path("general").path("limit").isNull()).isTrue();
    JsonNode december = month(alice, "2026-12");
    assertThat(category(december, foodCategory).path("limit").asString()).isEqualTo("200.00");
    assertThat(category(december, foodCategory).path("limitEffectiveFrom").asString())
        .isEqualTo("2026-11");
    assertThat(month(alice, "2027-03").path("general").path("limit").asString())
        .isEqualTo("200.00");

    // A leitura não grava e nenhum outro mês recebeu registro.
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from monthly_budget_limit where effective_from <> '2026-11-01'",
                Integer.class))
        .isZero();
  }

  @Test
  void geralDerivadoComparaSoOGastoDasCategoriasComLimite() throws Exception {
    String otherCategory = createCategory(alice, "Lazer sem limite");
    createTransaction(
        alice, accountId, "500.00", "Compra lazer", "2026-11-04", otherCategory, null);

    JsonNode general = month(alice, "2026-11").path("general");
    // O gasto do mês todo segue em `spent`; a comparação com o limite usa só Alimentação.
    assertThat(general.path("spent").asString()).isEqualTo("640.00");
    assertThat(general.path("limitedSpent").asString()).isEqualTo("140.00");
    assertThat(general.path("limit").asString()).isEqualTo("200.00");
    assertThat(general.path("remaining").asString()).isEqualTo("60.00");
    assertThat(general.path("percentage").asString()).isEqualTo("70");
  }

  @Test
  void categoriasQueNaoSaoDespesaNaoEntramNaListaDeGastos() throws Exception {
    String incomeCategory = createCategory(alice, "Bônus avulso", "INCOME");
    Map<String, Object> credit = new LinkedHashMap<>();
    credit.put("accountId", accountId);
    credit.put("type", "CREDIT");
    credit.put("amount", "300.00");
    credit.put("description", "Bônus");
    credit.put("postedOn", "2026-11-05");
    credit.put("categoryId", incomeCategory);
    alice.post("/api/v1/transactions", credit).andExpect(status().isCreated());

    JsonNode november = month(alice, "2026-11");
    // A entrada é uma exclusão do gasto (conta no geral), mas a categoria de receita não vira
    // linha.
    assertThat(november.path("general").path("excludedCount").asInt()).isPositive();
    assertThat(hasCategory(november, incomeCategory)).isFalse();
    // Sem gasto sem categoria, a linha "Sem categoria" também não aparece.
    for (JsonNode group : november.path("categories")) {
      assertThat(group.path("scope").asString()).isNotEqualTo("UNCATEGORIZED");
    }
    assertThat(category(november, foodCategory).path("spent").asString()).isEqualTo("140.00");
  }

  @Test
  void geralAvulsoSoSemLimitesPorCategoria() throws Exception {
    alice
        .putWithHeader(
            "/api/v1/budgets/months/2026-11/limits/general",
            Map.of("limit", "250.00", "currency", "BRL"),
            "Budget-Precondition",
            "create/" + UUID.randomUUID())
        .andExpect(status().isConflict());
    // Em outro mês anterior ao primeiro limite por categoria, o geral próprio é aceito.
    alice
        .putWithHeader(
            "/api/v1/budgets/months/2026-10/limits/general",
            Map.of("limit", "250.00", "currency", "BRL"),
            "Budget-Precondition",
            "create/" + UUID.randomUUID())
        .andExpect(status().isOk());
    assertThat(month(alice, "2026-10").path("general").path("limit").asString())
        .isEqualTo("250.00");
    assertThat(month(alice, "2026-10").path("general").path("limitDerived").asBoolean()).isFalse();
  }

  @Test
  void removerEmMesPosteriorGravaRegistroNuloEPreservaMesesAnteriores() throws Exception {
    String token =
        category(month(alice, "2026-12"), foodCategory).path("limitWriteToken").asString();
    alice
        .deleteWithHeader(
            "/api/v1/budgets/months/2026-12/limits/categories/" + foodCategory,
            "Budget-Precondition",
            token)
        .andExpect(status().isNoContent());
    // Repetir com o mesmo token é idempotente.
    alice
        .deleteWithHeader(
            "/api/v1/budgets/months/2026-12/limits/categories/" + foodCategory,
            "Budget-Precondition",
            token)
        .andExpect(status().isNoContent());

    assertThat(category(month(alice, "2026-11"), foodCategory).path("limit").asString())
        .isEqualTo("200.00");
    assertThat(month(alice, "2026-12").path("general").path("limit").isNull()).isTrue();
    assertThat(month(alice, "2027-02").path("general").path("limit").isNull()).isTrue();
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from monthly_budget_limit"
                    + " where effective_from = '2026-12-01' and limit_amount_enc is null",
                Integer.class))
        .isEqualTo(1);
  }

  @Test
  void editarSoEsteMesRestauraOValorAnteriorNoSeguinteEDaquiEmDianteMantem() throws Exception {
    String path = "/api/v1/budgets/months/2026-12/limits/categories/" + foodCategory;
    String token =
        category(month(alice, "2026-12"), foodCategory).path("limitWriteToken").asString();
    alice
        .putWithHeader(
            path + "?apply=ONLY_THIS_MONTH",
            Map.of("limit", "300.00", "currency", "BRL"),
            "Budget-Precondition",
            token)
        .andExpect(status().isOk());
    assertThat(category(month(alice, "2026-12"), foodCategory).path("limit").asString())
        .isEqualTo("300.00");
    assertThat(category(month(alice, "2027-01"), foodCategory).path("limit").asString())
        .isEqualTo("200.00");

    String decemberToken =
        category(month(alice, "2026-12"), foodCategory).path("limitWriteToken").asString();
    alice
        .putWithHeader(
            path,
            Map.of("limit", "350.00", "currency", "BRL"),
            "Budget-Precondition",
            decemberToken)
        .andExpect(status().isOk());
    assertThat(category(month(alice, "2026-12"), foodCategory).path("limit").asString())
        .isEqualTo("350.00");
    // Janeiro já tem registro próprio (restaurado) e não muda.
    assertThat(category(month(alice, "2027-01"), foodCategory).path("limit").asString())
        .isEqualTo("200.00");
    assertThat(category(month(alice, "2026-11"), foodCategory).path("limit").asString())
        .isEqualTo("200.00");
  }

  @Test
  void limitesDeOutroTitularNaoVazam() throws Exception {
    createTransaction(
        bob, createAccount(bob, "Conta B"), "80.00", "Compra B", "2026-11-02", null, null);
    bob.putWithHeader(
            "/api/v1/budgets/months/2026-11/limits/general",
            Map.of("limit", "120.00", "currency", "BRL"),
            "Budget-Precondition",
            "create/" + UUID.randomUUID())
        .andExpect(status().isOk());
    assertThat(month(bob, "2026-11").path("general").path("limit").asString()).isEqualTo("120.00");
    assertThat(month(bob, "2026-11").path("general").path("spent").asString()).isEqualTo("80.00");
    assertThat(month(bob, "2026-12").path("general").path("limit").asString()).isEqualTo("120.00");
  }

  private JsonNode month(AuthTestClient client, String month) throws Exception {
    return json(
        client
            .get("/api/v1/budgets/months/" + month)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private boolean hasCategory(JsonNode month, String categoryId) {
    for (JsonNode item : month.path("categories")) {
      if (categoryId.equals(item.path("categoryId").asString())) {
        return true;
      }
    }
    return false;
  }

  private JsonNode category(JsonNode month, String categoryId) {
    for (JsonNode item : month.path("categories")) {
      if (categoryId.equals(item.path("categoryId").asString())) {
        return item;
      }
    }
    throw new AssertionError("Categoria ausente: " + categoryId);
  }

  private String createAccount(AuthTestClient client, String alias) throws Exception {
    return json(client
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", "BANK",
                    "alias", alias,
                    "referenceBalance", "0.00",
                    "referenceDate", "2026-11-01T12:00:00Z"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private String createCategory(AuthTestClient client, String name) throws Exception {
    return createCategory(client, name, "EXPENSE");
  }

  private String createCategory(AuthTestClient client, String name, String kind) throws Exception {
    return json(client
            .post("/api/v1/categories", Map.of("name", name, "kind", kind))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private void createTransaction(
      AuthTestClient client,
      String account,
      String amount,
      String description,
      String postedOn,
      String category,
      String related)
      throws Exception {
    Map<String, Object> request = new LinkedHashMap<>();
    request.put("accountId", account);
    request.put("type", "DEBIT");
    request.put("amount", amount);
    request.put("description", description);
    request.put("postedOn", postedOn);
    if (category != null) {
      request.put("categoryId", category);
    }
    if (related != null) {
      request.put("relatedTransactionId", related);
    }
    client.post("/api/v1/transactions", request).andExpect(status().isCreated());
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}
