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

/** Histórico do orçamento: competências, limite geral independente e preservação. */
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
  private String generalToken;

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

    JsonNode general =
        json(
            alice
                .putWithHeader(
                    "/api/v1/budgets/months/2026-11/limits/general",
                    Map.of("limit", "250.00", "currency", "BRL"),
                    "Budget-Precondition",
                    "create/" + UUID.randomUUID())
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    generalToken = general.path("writeToken").asString();
    alice
        .putWithHeader(
            "/api/v1/budgets/months/2026-11/limits/categories/" + foodCategory,
            Map.of("limit", "200.00", "currency", "BRL"),
            "Budget-Precondition",
            "create/" + UUID.randomUUID())
        .andExpect(status().isOk());
  }

  @Test
  void competenciasNaoCopiamConfiguracaoELeituraNaoGrava() throws Exception {
    JsonNode november = month(alice, "2026-11");
    assertThat(november.path("periodStart").asString()).isEqualTo("2026-11-01");
    assertThat(november.path("periodEnd").asString()).isEqualTo("2026-11-30");
    assertThat(november.path("general").path("spent").asString()).isEqualTo("140.00");
    assertThat(november.path("general").path("limit").asString()).isEqualTo("250.00");
    assertThat(november.path("general").path("remaining").asString()).isEqualTo("110.00");
    assertThat(november.path("general").path("percentage").asString()).isEqualTo("56");

    JsonNode october = month(alice, "2026-10");
    assertThat(october.path("general").path("limit").isNull()).isTrue();
    JsonNode december = month(alice, "2026-12");
    assertThat(december.path("general").path("limit").isNull()).isTrue();
    JsonNode january = month(alice, "2027-01");
    assertThat(january.path("periodStart").asString()).isEqualTo("2027-01-01");
    assertThat(january.path("periodEnd").asString()).isEqualTo("2027-01-31");
    assertThat(january.path("general").path("limit").isNull()).isTrue();

    Integer count =
        jdbcTemplate.queryForObject(
            "select count(*) from monthly_budget_limit where month_start in ('2026-10-01','2026-12-01','2027-01-01')",
            Integer.class);
    assertThat(count).isZero();

    assertThat(category(november, foodCategory).path("limit").asString()).isEqualTo("200.00");
    assertThat(category(november, foodCategory).path("spent").asString()).isEqualTo("140.00");
  }

  @Test
  void removerGeralPreservaIndividuaisOutrosMesesGastoEComposicao() throws Exception {
    String revision =
        alice
            .get("/api/v1/budgets/months/2026-11")
            .andReturn()
            .getResponse()
            .getHeader("Spending-Revision");
    alice
        .deleteWithHeader(
            "/api/v1/budgets/months/2026-11/limits/general", "Budget-Precondition", generalToken)
        .andExpect(status().isNoContent());
    alice
        .deleteWithHeader(
            "/api/v1/budgets/months/2026-11/limits/general", "Budget-Precondition", generalToken)
        .andExpect(status().isNoContent());

    JsonNode november = month(alice, "2026-11");
    assertThat(november.path("general").path("limit").isNull()).isTrue();
    assertThat(november.path("general").path("spent").asString()).isEqualTo("140.00");
    assertThat(category(november, foodCategory).path("limit").asString()).isEqualTo("200.00");
    assertThat(category(november, foodCategory).path("spent").asString()).isEqualTo("140.00");

    JsonNode entries =
        json(
            alice
                .get(
                    "/api/v1/budgets/months/2026-11/entries?scope=GENERAL&expectedRevision="
                        + revision)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(entries.path("items").size()).isEqualTo(2);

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
    return json(client
            .post("/api/v1/categories", Map.of("name", name, "kind", "EXPENSE"))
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
