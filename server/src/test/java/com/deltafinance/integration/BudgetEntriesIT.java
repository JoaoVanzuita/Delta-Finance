package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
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

/** Composição paginada do orçamento e igualdade com o modo de contribuições do Dashboard. */
@AutoConfigureMockMvc
class BudgetEntriesIT extends PostgresTestBase {

  private static final String ALICE = "alice.entries";
  private static final String BOB = "bob.entries";
  private static final String PASSWORD = "cavalo correto bateria grampo";

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;

  private AuthTestClient alice;
  private String accountId;
  private String foodCategory;
  private String transportCategory;
  private String purchase60;
  private String purchase100;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    accountId = createAccount("Conta entries", "BRL");
    foodCategory = createCategory("Alimentação entries");
    transportCategory = createCategory("Transporte entries");
    purchase100 =
        createTransaction(
            "DEBIT", accountId, "100.00", "Compra 100", "2026-11-02", foodCategory, null, null);
    purchase60 =
        createTransaction(
            "DEBIT", accountId, "60.00", "Compra 60", "2026-11-03", foodCategory, null, null);
    createTransaction(
        "REFUND", accountId, "20.00", "Estorno 20", "2026-11-04", foodCategory, purchase100, null);
    createTransaction(
        "DEBIT", accountId, "15.00", "Compra pendente", "2026-11-05", foodCategory, null, true);
    String dollarAccount = createAccount("Carteira dólar", "USD");
    createTransaction(
        "DEBIT", dollarAccount, "10.00", "Compra em dólar", "2026-11-06", foodCategory, null, null);
  }

  @Test
  void composicaoGeralECategoriaFechamComDashboardEPaginamSemRepetirIds() throws Exception {
    String revision = revision("/api/v1/budgets/months/2026-11");
    Page general = readAll("/api/v1/budgets/months/2026-11/entries?scope=GENERAL", revision);
    assertThat(general.sum).isEqualByComparingTo("140.00");
    assertThat(general.ids).hasSize(3);

    Page category =
        readAll(
            "/api/v1/budgets/months/2026-11/entries?scope=CATEGORY&categoryId=" + foodCategory,
            revision);
    assertThat(category.sum).isEqualByComparingTo("140.00");
    assertThat(category.ids).containsExactlyInAnyOrderElementsOf(general.ids);

    JsonNode dashboardSummary =
        json(
            alice
                .get("/api/v1/dashboard/summary?from=2026-11-01&to=2026-11-30")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(dashboardSummary.path("expenses").asString()).isEqualTo("140.00");
    String dashboardRevision =
        alice
            .get("/api/v1/dashboard/summary?from=2026-11-01&to=2026-11-30")
            .andReturn()
            .getResponse()
            .getHeader("Spending-Revision");
    assertThat(dashboardRevision).isNotBlank();
    assertThat(dashboardRevision).as("revisão do resumo e do orçamento").isEqualTo(revision);

    Page dashboardGeneral =
        readAll(
            "/api/v1/reports/entries?view=CONTRIBUTIONS&direction=EXPENSE&from=2026-11-01&to=2026-11-30",
            dashboardRevision);
    assertThat(dashboardGeneral.sum).isEqualByComparingTo("140.00");
    assertThat(dashboardGeneral.ids).containsExactlyInAnyOrderElementsOf(general.ids);

    Page dashboardCategory =
        readAll(
            "/api/v1/reports/entries?view=CONTRIBUTIONS&direction=EXPENSE&categoryId="
                + foodCategory
                + "&from=2026-11-01&to=2026-11-30",
            dashboardRevision);
    assertThat(dashboardCategory.sum).isEqualByComparingTo("140.00");
    assertThat(dashboardCategory.ids).containsExactlyInAnyOrderElementsOf(category.ids);

    Page exclusions =
        readAll("/api/v1/budgets/months/2026-11/entries?scope=GENERAL&view=EXCLUSIONS", revision);
    assertThat(exclusions.reasons)
        .containsExactlyInAnyOrder("PENDING_PURCHASE", "FOREIGN_CURRENCY");
  }

  @Test
  void moverCompraInvalidaRevisaoECursorAntigos() throws Exception {
    String revision = revision("/api/v1/budgets/months/2026-11");
    String cursor =
        json(alice
                .get(
                    "/api/v1/budgets/months/2026-11/entries?scope=GENERAL&expectedRevision="
                        + revision
                        + "&pageSize=1")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("nextCursor")
            .asString();

    alice
        .patch("/api/v1/transactions/" + purchase60, Map.of("categoryId", transportCategory))
        .andExpect(status().isOk());

    JsonNode staleOpen =
        json(
            alice
                .get(
                    "/api/v1/budgets/months/2026-11/entries?scope=GENERAL&expectedRevision="
                        + revision)
                .andExpect(status().isConflict())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(staleOpen.path("code").asString()).isEqualTo("SPENDING_VIEW_CHANGED");
    assertThat(staleOpen.path("items")).isEmpty();

    JsonNode staleCursor =
        json(
            alice
                .get("/api/v1/budgets/months/2026-11/entries?scope=GENERAL&cursor=" + cursor)
                .andExpect(status().isConflict())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(staleCursor.path("code").asString()).isEqualTo("SPENDING_VIEW_CHANGED");

    String refreshed = revision("/api/v1/budgets/months/2026-11");
    Page general = readAll("/api/v1/budgets/months/2026-11/entries?scope=GENERAL", refreshed);
    assertThat(general.sum).isEqualByComparingTo("140.00");
    Page food =
        readAll(
            "/api/v1/budgets/months/2026-11/entries?scope=CATEGORY&categoryId=" + foodCategory,
            refreshed);
    Page transport =
        readAll(
            "/api/v1/budgets/months/2026-11/entries?scope=CATEGORY&categoryId=" + transportCategory,
            refreshed);
    assertThat(food.sum).isEqualByComparingTo("80.00");
    assertThat(transport.sum).isEqualByComparingTo("60.00");
  }

  @Test
  void correcaoApenasDeDescricaoMudaRevisaoSemMudarTotais() throws Exception {
    String revision = revision("/api/v1/budgets/months/2026-11");
    JsonNode first =
        json(
            alice
                .get(
                    "/api/v1/budgets/months/2026-11/entries?scope=GENERAL&expectedRevision="
                        + revision
                        + "&pageSize=1")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    String cursor = first.path("nextCursor").asString();
    String firstId = first.path("items").get(0).path("lineId").asString();

    alice
        .patch("/api/v1/transactions/" + purchase60, Map.of("description", "Compra corrigida"))
        .andExpect(status().isOk());

    alice
        .get("/api/v1/budgets/months/2026-11/entries?scope=GENERAL&expectedRevision=" + revision)
        .andExpect(status().isConflict());
    alice
        .get("/api/v1/budgets/months/2026-11/entries?scope=GENERAL&cursor=" + cursor)
        .andExpect(status().isConflict());

    String refreshed = revision("/api/v1/budgets/months/2026-11");
    Page all = readAll("/api/v1/budgets/months/2026-11/entries?scope=GENERAL", refreshed);
    assertThat(all.sum).isEqualByComparingTo("140.00");
    assertThat(all.ids).contains(firstId);
    assertThat(all.descriptions).contains("Compra corrigida");
  }

  private record Page(
      BigDecimal sum,
      java.util.Set<String> ids,
      java.util.List<String> reasons,
      java.util.List<String> descriptions) {}

  private Page readAll(String path, String revision) throws Exception {
    BigDecimal sum = BigDecimal.ZERO;
    java.util.Set<String> ids = new java.util.LinkedHashSet<>();
    java.util.List<String> reasons = new java.util.ArrayList<>();
    java.util.List<String> descriptions = new java.util.ArrayList<>();
    String cursor = null;
    int pages = 0;
    do {
      String separator = path.contains("?") ? "&" : "?";
      JsonNode page =
          json(
              alice
                  .get(
                      path
                          + separator
                          + (cursor == null ? "expectedRevision=" + revision : "cursor=" + cursor)
                          + "&pageSize=1")
                  .andExpect(status().isOk())
                  .andReturn()
                  .getResponse()
                  .getContentAsString());
      for (JsonNode item : page.path("items")) {
        assertThat(ids.add(item.path("lineId").asString())).isTrue();
        if (!item.path("contribution").isNull()) {
          sum = sum.add(new BigDecimal(item.path("contribution").asString()));
        }
        if (!item.path("reasonCode").isNull()) {
          reasons.add(item.path("reasonCode").asString());
        }
        descriptions.add(item.path("description").asString());
      }
      cursor = page.path("nextCursor").isNull() ? null : page.path("nextCursor").asString();
      pages++;
    } while (cursor != null);
    assertThat(pages).isGreaterThan(0);
    return new Page(sum, ids, reasons, descriptions);
  }

  @Test
  void tetoDaCompraExplicaOExcedenteNaApiDeComposicao() throws Exception {
    String purchase =
        createTransaction(
            "DEBIT",
            accountId,
            "100.00",
            "Compra com teto",
            "2026-11-10",
            foodCategory,
            null,
            null);
    createTransaction(
        "REFUND",
        accountId,
        "80.00",
        "Reembolso teto 80",
        "2026-11-11",
        foodCategory,
        purchase,
        null);
    createTransaction(
        "REFUND",
        accountId,
        "50.00",
        "Reembolso teto 50",
        "2026-11-12",
        foodCategory,
        purchase,
        null);
    String revision = revision("/api/v1/budgets/months/2026-11");

    JsonNode page =
        json(
            alice
                .get(
                    "/api/v1/budgets/months/2026-11/entries?scope=GENERAL&expectedRevision="
                        + revision)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());

    boolean found = false;
    for (JsonNode item : page.path("items")) {
      if ("PURCHASE_CAP".equals(item.path("reasonCode").asString())) {
        assertThat(item.path("contribution").asString()).isEqualTo("0.00");
        assertThat(item.path("unappliedAmount").asString()).isEqualTo("30.00");
        found = true;
      }
    }
    assertThat(found).as("linha de excedente do teto da compra").isTrue();
  }

  @Test
  void categoriaAlheiaOuInexistenteRetornaO404IndistinguivelNaComposicao() throws Exception {
    AuthTestClient bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);
    String bobCategory =
        json(bob.post("/api/v1/categories", Map.of("name", "Alimentação de B", "kind", "EXPENSE"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    String revision = revision("/api/v1/budgets/months/2026-11");

    alice
        .get(
            "/api/v1/budgets/months/2026-11/entries?scope=CATEGORY&categoryId="
                + bobCategory
                + "&expectedRevision="
                + revision)
        .andExpect(status().isNotFound());
    alice
        .get(
            "/api/v1/budgets/months/2026-11/entries?scope=CATEGORY&categoryId="
                + UUID.randomUUID()
                + "&expectedRevision="
                + revision)
        .andExpect(status().isNotFound());
  }

  private String revision(String path) throws Exception {
    return alice
        .get(path)
        .andExpect(status().isOk())
        .andReturn()
        .getResponse()
        .getHeader("Spending-Revision");
  }

  private String createAccount(String alias, String currency) throws Exception {
    return json(alice
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", "BANK",
                    "alias", alias,
                    "currency", currency,
                    "referenceBalance", "0.00",
                    "referenceDate", "2026-11-01T12:00:00Z"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private String createCategory(String name) throws Exception {
    return json(alice
            .post("/api/v1/categories", Map.of("name", name, "kind", "EXPENSE"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private String createTransaction(
      String type,
      String account,
      String amount,
      String description,
      String postedOn,
      String category,
      String related,
      Boolean pending)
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
    String id =
        json(alice
                .post("/api/v1/transactions", request)
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    if (Boolean.TRUE.equals(pending)) {
      jdbcTemplate.update(
          "update transaction set status = 'PENDING', updated_at = now() where id = ?",
          UUID.fromString(id));
    }
    return id;
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}
