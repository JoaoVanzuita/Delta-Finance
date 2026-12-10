package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PostgresTestBase;
import java.math.BigDecimal;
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

/** Orçamento mensal: resumo, limites, composição, concorrência e isolamento. */
@AutoConfigureMockMvc
class BudgetIT extends PostgresTestBase {

  private static final String ALICE = "alice.orcamento";
  private static final String BOB = "bob.orcamento";
  private static final String PASSWORD = "cavalo correto bateria grampo";

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;

  private AuthTestClient alice;
  private AuthTestClient bob;
  private String accountId;
  private String foodCategory;
  private String transportCategory;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);
    accountId = createAccount(alice, "Conta orçamento");
    foodCategory = createCategory(alice, "Alimentação orçamento", "EXPENSE");
    transportCategory = createCategory(alice, "Transporte orçamento", "EXPENSE");

    createTransaction(
        alice, "DEBIT", accountId, "100.00", "Compra 100", "2026-11-02", foodCategory, null, false);
    String second =
        createTransaction(
            alice,
            "DEBIT",
            accountId,
            "60.00",
            "Compra 60",
            "2026-11-03",
            foodCategory,
            null,
            false);
    createTransaction(
        alice,
        "REFUND",
        accountId,
        "20.00",
        "Estorno 20",
        "2026-11-04",
        foodCategory,
        second,
        false);
    createTransaction(
        alice,
        "DEBIT",
        accountId,
        "15.00",
        "Compra pendente",
        "2026-11-05",
        foodCategory,
        null,
        true);
  }

  @Test
  void resumoLimitesComposicaoERevisaoFecham() throws Exception {
    JsonNode monthResponse =
        json(
            alice
                .get("/api/v1/budgets/months/2026-11")
                .andExpect(status().isOk())
                .andExpect(header().exists("Spending-Revision"))
                .andReturn()
                .getResponse()
                .getContentAsString());
    String revision =
        alice
            .get("/api/v1/budgets/months/2026-11")
            .andReturn()
            .getResponse()
            .getHeader("Spending-Revision");
    assertThat(monthResponse.path("quality").path("coverage").asString()).isEqualTo("COMPLETE");
    assertThat(monthResponse.path("general").path("spent").asString()).isEqualTo("140.00");
    JsonNode food = category(monthResponse, foodCategory);
    assertThat(food.path("spent").asString()).isEqualTo("140.00");
    assertThat(food.path("excludedCount").asInt()).isEqualTo(1);
    assertThat(food.path("limit").isNull()).isTrue();

    String generalCreate = "create/" + UUID.randomUUID();
    generalResponse(
        "/api/v1/budgets/months/2026-11/limits/general",
        Map.of("limit", "250.00", "currency", "BRL"),
        generalCreate);
    JsonNode limited =
        json(
            alice
                .get("/api/v1/budgets/months/2026-11")
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(limited.path("general").path("limit").asString()).isEqualTo("250.00");
    assertThat(limited.path("general").path("remaining").asString()).isEqualTo("110.00");
    assertThat(limited.path("general").path("percentage").asString()).isEqualTo("56");
    assertThat(limited.path("general").path("band").asString()).isEqualTo("NORMAL");
    String generalToken = limited.path("general").path("limitWriteToken").asString();
    assertThat(generalToken).isNotBlank();

    JsonNode categoryLimitResponse =
        json(
            putWithHeader(
                    alice,
                    "/api/v1/budgets/months/2026-11/limits/categories/" + foodCategory,
                    Map.of("limit", "400.00", "currency", "BRL"),
                    "create/" + UUID.randomUUID())
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(categoryLimitResponse.path("limit").asString()).isEqualTo("400.00");
    assertThat(categoryLimitResponse.path("version").asInt()).isEqualTo(1);

    JsonNode refreshed =
        json(
            alice
                .get("/api/v1/budgets/months/2026-11")
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(category(refreshed, foodCategory).path("remaining").asString()).isEqualTo("260.00");
    assertThat(category(refreshed, foodCategory).path("percentage").asString()).isEqualTo("35");
    assertThat(refreshed.path("general").path("remaining").asString()).isEqualTo("260.00");

    JsonNode entries =
        json(
            alice
                .get(
                    "/api/v1/budgets/months/2026-11/entries?scope=CATEGORY&categoryId="
                        + foodCategory
                        + "&expectedRevision="
                        + revision
                        + "&pageSize=1")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(entries.path("items").size()).isEqualTo(1);
    assertThat(entries.path("hasMore").asBoolean()).isTrue();
    assertThat(entries.path("nextCursor").asString()).isNotBlank();
    BigDecimal total = BigDecimal.ZERO;
    int pages = 0;
    String cursor = null;
    do {
      JsonNode page =
          json(
              alice
                  .get(
                      "/api/v1/budgets/months/2026-11/entries?scope=CATEGORY&categoryId="
                          + foodCategory
                          + (cursor == null ? "&expectedRevision=" + revision : "&cursor=" + cursor)
                          + "&pageSize=1")
                  .andExpect(status().isOk())
                  .andReturn()
                  .getResponse()
                  .getContentAsString());
      for (JsonNode item : page.path("items")) {
        total = total.add(new BigDecimal(item.path("contribution").asString()));
      }
      cursor = page.path("nextCursor").isNull() ? null : page.path("nextCursor").asString();
      pages++;
    } while (cursor != null);
    assertThat(total).isEqualByComparingTo("140.00");
    assertThat(pages).isEqualTo(3);

    alice
        .patch(
            "/api/v1/transactions/" + transactionId(alice, "Compra 60"),
            Map.of("categoryId", transportCategory))
        .andExpect(status().isOk());

    JsonNode stale =
        json(
            alice
                .get(
                    "/api/v1/budgets/months/2026-11/entries?scope=GENERAL&expectedRevision="
                        + revision)
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(stale.path("code").asString()).isEqualTo("SPENDING_VIEW_CHANGED");
  }

  @Test
  void remocaoReplayRecriacaoEIsolamentoEntreTitulares() throws Exception {
    String createHeader = "create/" + UUID.randomUUID();
    JsonNode first =
        json(
            putWithHeader(
                    alice,
                    "/api/v1/budgets/months/2026-11/limits/general",
                    Map.of("limit", "250.00", "currency", "BRL"),
                    createHeader)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(first.path("version").asLong()).isEqualTo(1);
    String firstToken = first.path("writeToken").asString();

    JsonNode replay =
        json(
            putWithHeader(
                    alice,
                    "/api/v1/budgets/months/2026-11/limits/general",
                    Map.of("limit", "250.00", "currency", "BRL"),
                    createHeader)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(replay.path("version").asLong()).isEqualTo(1);
    assertThat(replay.path("writeToken").asString()).isNotBlank();

    JsonNode edited =
        json(
            putWithHeader(
                    alice,
                    "/api/v1/budgets/months/2026-11/limits/general",
                    Map.of("limit", "300.00", "currency", "BRL"),
                    firstToken)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(edited.path("version").asLong()).isEqualTo(2);
    String secondToken = edited.path("writeToken").asString();

    alice
        .delete("/api/v1/budgets/months/2026-11/limits/general")
        .andExpect(status().isUnprocessableEntity());
    deleteWithHeader(alice, "/api/v1/budgets/months/2026-11/limits/general", secondToken)
        .andExpect(status().isNoContent());
    deleteWithHeader(alice, "/api/v1/budgets/months/2026-11/limits/general", secondToken)
        .andExpect(status().isNoContent());

    putWithHeader(
            alice,
            "/api/v1/budgets/months/2026-11/limits/general",
            Map.of("limit", "250.00", "currency", "BRL"),
            createHeader)
        .andExpect(status().isConflict());
    putWithHeader(
            alice,
            "/api/v1/budgets/months/2026-11/limits/general",
            Map.of("limit", "350.00", "currency", "BRL"),
            secondToken)
        .andExpect(status().isConflict());

    JsonNode recreated =
        json(
            putWithHeader(
                    alice,
                    "/api/v1/budgets/months/2026-11/limits/general",
                    Map.of("limit", "250.00", "currency", "BRL"),
                    "create/" + UUID.randomUUID())
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(recreated.path("version").asLong()).isEqualTo(1);
    assertThat(recreated.path("writeToken").asString()).isNotEqualTo(firstToken);
    putWithHeader(
            alice,
            "/api/v1/budgets/months/2026-11/limits/general",
            Map.of("limit", "250.00", "currency", "BRL"),
            secondToken)
        .andExpect(status().isConflict());
    deleteWithHeader(alice, "/api/v1/budgets/months/2026-11/limits/general", secondToken)
        .andExpect(status().isConflict());

    UUID bobCategory =
        UUID.fromString(createCategoryJson(bob, "Alimentação orçamento").path("id").asString());
    putWithHeader(
            bob,
            "/api/v1/budgets/months/2026-11/limits/categories/" + bobCategory,
            Map.of("limit", "100.00", "currency", "BRL"),
            "create/" + UUID.randomUUID())
        .andExpect(status().isOk());
    alice.get("/api/v1/budgets/months/2026-11/limits").andExpect(status().isOk());
    alice.get("/api/v1/budgets/months/2026-11").andExpect(status().isOk());

    // Categoria de B é indistinguível de inexistente para A.
    putWithHeader(
            alice,
            "/api/v1/budgets/months/2026-11/limits/categories/" + bobCategory,
            Map.of("limit", "100.00", "currency", "BRL"),
            "create/" + UUID.randomUUID())
        .andExpect(status().isNotFound());
  }

  @Test
  void categoriaSemFatosPredefinidaInativaERemocaoPreservamConfiguracao() throws Exception {
    JsonNode categories =
        json(
            alice
                .get("/api/v1/categories")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    String predefined = null;
    for (JsonNode item : categories.path("items")) {
      if (item.path("predefined").asBoolean()
          && "EXPENSE".equals(item.path("kind").asString())
          && item.path("active").asBoolean()) {
        predefined = item.path("id").asString();
        break;
      }
    }
    assertThat(predefined).isNotNull();

    JsonNode predefinedLimit =
        json(
            putWithHeader(
                    alice,
                    "/api/v1/budgets/months/2026-11/limits/categories/" + predefined,
                    Map.of("limit", "300.00", "currency", "BRL"),
                    "create/" + UUID.randomUUID())
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(predefinedLimit.path("limit").asString()).isEqualTo("300.00");

    String noFacts = createCategory(alice, "Categoria sem fatos orçamento", "EXPENSE");
    JsonNode noFactsLimit =
        json(
            putWithHeader(
                    alice,
                    "/api/v1/budgets/months/2026-11/limits/categories/" + noFacts,
                    Map.of("limit", "100.00", "currency", "BRL"),
                    "create/" + UUID.randomUUID())
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    JsonNode month =
        json(
            alice
                .get("/api/v1/budgets/months/2026-11")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    JsonNode noFactsGroup = category(month, noFacts);
    assertThat(noFactsGroup.path("spent").asString()).isEqualTo("0.00");
    assertThat(noFactsGroup.path("remaining").asString()).isEqualTo("100.00");
    assertThat(noFactsGroup.path("percentage").asString()).isEqualTo("0");
    assertThat(noFactsGroup.path("band").asString()).isEqualTo("NORMAL");
    assertThat(category(month, predefined).path("limit").asString()).isEqualTo("300.00");

    JsonNode limits =
        json(
            alice
                .get("/api/v1/budgets/months/2026-11/limits")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(limits.path("items").size()).isGreaterThanOrEqualTo(2);

    String inactive = createCategory(alice, "Categoria inativa remoção", "EXPENSE");
    JsonNode inactiveLimit =
        json(
            putWithHeader(
                    alice,
                    "/api/v1/budgets/months/2026-11/limits/categories/" + inactive,
                    Map.of("limit", "50.00", "currency", "BRL"),
                    "create/" + UUID.randomUUID())
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    alice.delete("/api/v1/categories/" + inactive).andExpect(status().isNoContent());
    String inactiveToken = inactiveLimit.path("writeToken").asString();
    deleteWithHeader(
            alice, "/api/v1/budgets/months/2026-11/limits/categories/" + inactive, inactiveToken)
        .andExpect(status().isNoContent());
    deleteWithHeader(
            alice, "/api/v1/budgets/months/2026-11/limits/categories/" + inactive, inactiveToken)
        .andExpect(status().isNoContent());

    String transfer = createCategory(alice, "Transferência orçamento", "TRANSFER");
    putWithHeader(
            alice,
            "/api/v1/budgets/months/2026-11/limits/categories/" + transfer,
            Map.of("limit", "10.00", "currency", "BRL"),
            "create/" + UUID.randomUUID())
        .andExpect(status().isUnprocessableEntity());
    String other = createCategory(alice, "Outros orçamento", "OTHER");
    putWithHeader(
            alice,
            "/api/v1/budgets/months/2026-11/limits/categories/" + other,
            Map.of("limit", "10.00", "currency", "BRL"),
            "create/" + UUID.randomUUID())
        .andExpect(status().isUnprocessableEntity());
    putWithHeader(
            alice,
            "/api/v1/budgets/months/2026-11/limits/categories/00000000-0000-4000-8000-000000000000",
            Map.of("limit", "10.00", "currency", "BRL"),
            "create/" + UUID.randomUUID())
        .andExpect(status().isNotFound());

    JsonNode december =
        json(
            alice
                .get("/api/v1/budgets/months/2026-12")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(december.path("categories").isArray()).isTrue();
    // Vigência: o limite criado em novembro continua valendo em dezembro (ADR-0028).
    assertThat(december.path("general").path("limit").isNull()).isFalse();

    putWithHeader(
            alice,
            "/api/v1/budgets/months/2026-11/limits/categories/" + noFacts,
            Map.of("limit", "invalido", "currency", "BRL"),
            "create/" + UUID.randomUUID())
        .andExpect(status().isUnprocessableEntity());
    JsonNode preserved =
        json(
            alice
                .get("/api/v1/budgets/months/2026-11")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(category(preserved, noFacts).path("limit").asString()).isEqualTo("100.00");
    assertThat(noFactsLimit.path("version").asLong()).isEqualTo(1);
  }

  @Test
  void validacaoDeMesValorCategoriaENatureza() throws Exception {
    alice.get("/api/v1/budgets/months/2026-13").andExpect(status().isUnprocessableEntity());
    for (String invalid : new String[] {"0", "-1.00", "0.009", "1e2", "1.234", "abc"}) {
      putWithHeader(
              alice,
              "/api/v1/budgets/months/2026-11/limits/general",
              Map.of("limit", invalid, "currency", "BRL"),
              "create/" + UUID.randomUUID())
          .andExpect(status().isUnprocessableEntity());
    }
    JsonNode minimum =
        json(
            putWithHeader(
                    alice,
                    "/api/v1/budgets/months/2026-11/limits/general",
                    Map.of("limit", "0.01", "currency", "BRL"),
                    "create/" + UUID.randomUUID())
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(minimum.path("limit").asString()).isEqualTo("0.01");

    String income = createCategory(alice, "Salário orçamento", "INCOME");
    putWithHeader(
            alice,
            "/api/v1/budgets/months/2026-11/limits/categories/" + income,
            Map.of("limit", "100.00", "currency", "BRL"),
            "create/" + UUID.randomUUID())
        .andExpect(status().isUnprocessableEntity());

    String inactive = createCategory(alice, "Categoria inativa orçamento", "EXPENSE");
    alice.delete("/api/v1/categories/" + inactive).andExpect(status().isNoContent());
    putWithHeader(
            alice,
            "/api/v1/budgets/months/2026-11/limits/categories/" + inactive,
            Map.of("limit", "100.00", "currency", "BRL"),
            "create/" + UUID.randomUUID())
        .andExpect(status().isUnprocessableEntity());
  }

  @Test
  void coberturaDesconhecidaSemContasPreservaLimiteSemMetricas() throws Exception {
    AuthTestClient carol = new AuthTestClient(mockMvc, jsonMapper).csrf();
    carol
        .register("carol.orcamento.sem.contas", PASSWORD)
        .login("carol.orcamento.sem.contas", PASSWORD);

    putWithHeader(
            carol,
            "/api/v1/budgets/months/2026-11/limits/general",
            Map.of("limit", "250.00", "currency", "BRL"),
            "create/" + UUID.randomUUID())
        .andExpect(status().isOk());

    JsonNode month =
        json(
            carol
                .get("/api/v1/budgets/months/2026-11")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());

    assertThat(month.path("quality").path("coverage").asString()).isEqualTo("UNKNOWN");
    assertThat(month.path("quality").path("reason").asString()).isEqualTo("NO_ACCOUNTS");
    JsonNode general = month.path("general");
    assertThat(general.path("limit").asString()).isEqualTo("250.00");
    assertThat(general.path("spent").isNull()).isTrue();
    assertThat(general.path("remaining").isNull()).isTrue();
    assertThat(general.path("percentage").isNull()).isTrue();
    assertThat(general.path("band").isNull()).isTrue();
  }

  private void generalResponse(String path, Map<String, Object> body, String header)
      throws Exception {
    putWithHeader(alice, path, body, header).andExpect(status().isOk());
  }

  private String createAccount(AuthTestClient client, String alias) throws Exception {
    return json(client
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", "BANK",
                    "alias", alias,
                    "referenceBalance", "1000.00",
                    "referenceDate", "2026-11-01T12:00:00Z"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private String createCategory(AuthTestClient client, String name, String kind) throws Exception {
    return createCategoryJson(client, name, kind).path("id").asString();
  }

  private JsonNode createCategoryJson(AuthTestClient client, String name) throws Exception {
    return createCategoryJson(client, name, "EXPENSE");
  }

  private JsonNode createCategoryJson(AuthTestClient client, String name, String kind)
      throws Exception {
    return json(
        client
            .post("/api/v1/categories", Map.of("name", name, "kind", kind))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private String createTransaction(
      AuthTestClient client,
      String type,
      String account,
      String amount,
      String description,
      String postedOn,
      String category,
      String related,
      boolean pending)
      throws Exception {
    Map<String, Object> request = new LinkedHashMap<>();
    request.put("accountId", account);
    request.put("type", type);
    request.put("amount", amount);
    request.put("description", description);
    request.put("postedOn", postedOn);
    if (category != null) {
      request.put("categoryId", category);
    }
    if (related != null) {
      request.put("relatedTransactionId", related);
    }
    JsonNode created =
        json(
            client
                .post("/api/v1/transactions", request)
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString());
    String id = created.path("id").asString();
    if (pending) {
      jdbcTemplate.update(
          "update transaction set status = 'PENDING', updated_at = now() where id = ?",
          UUID.fromString(id));
    }
    return id;
  }

  private String transactionId(AuthTestClient client, String description) throws Exception {
    JsonNode page =
        json(
            client
                .get("/api/v1/transactions?limit=100")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    for (JsonNode item : page.path("items")) {
      if (description.equals(item.path("description").asString())) {
        return item.path("id").asString();
      }
    }
    throw new AssertionError("Transação não encontrada: " + description);
  }

  private JsonNode category(JsonNode month, String categoryId) {
    for (JsonNode item : month.path("categories")) {
      if (categoryId.equals(item.path("categoryId").asString())) {
        return item;
      }
    }
    throw new AssertionError("Categoria ausente no resumo: " + categoryId);
  }

  private org.springframework.test.web.servlet.ResultActions putWithHeader(
      AuthTestClient client, String path, Object body, String precondition) throws Exception {
    return client.putWithHeader(path, body, "Budget-Precondition", precondition);
  }

  private org.springframework.test.web.servlet.ResultActions deleteWithHeader(
      AuthTestClient client, String path, String precondition) throws Exception {
    return client.deleteWithHeader(path, "Budget-Precondition", precondition);
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}
