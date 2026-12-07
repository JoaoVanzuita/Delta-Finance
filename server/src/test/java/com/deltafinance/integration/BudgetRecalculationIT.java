package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.connections.application.SyncJobService;
import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PluggyStub.TransactionFixture;
import com.deltafinance.support.PostgresTestBase;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Recálculo do orçamento após correções, reclassificação e mudanças de estado. */
@AutoConfigureMockMvc
class BudgetRecalculationIT extends PostgresTestBase {

  private static final String ALICE = "alice.budget.recalc";
  private static final String IMPORT_USER = "alice.budget.import";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String IMPORT_CLIENT = "client-budget-recalc";
  private static final String IMPORT_ITEM = "item-budget-recalc";

  @DynamicPropertySource
  static void pluggyProperties(DynamicPropertyRegistry registry) {
    registry.add("delta.pluggy.base-url", PLUGGY::baseUrl);
    registry.add("delta.sync.daily-window-days", () -> "3650");
  }

  @AfterAll
  static void stopStub() {
    PLUGGY.stop();
  }

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;
  @Autowired private SyncJobService syncJobService;
  @Autowired private PluggyRateLimiter rateLimiter;

  private AuthTestClient alice;
  private String accountId;
  private String foodCategory;
  private String transportCategory;
  private String purchaseId;
  private String refundId;
  private String limitToken;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    accountId = createAccount("Conta recálculo");
    foodCategory = createCategory("Alimentação recálculo");
    transportCategory = createCategory("Transporte recálculo");
    purchaseId =
        createTransaction("DEBIT", "100.00", "Compra recálculo", "2026-11-02", foodCategory, null);
    refundId =
        createTransaction(
            "REFUND", "30.00", "Estorno recálculo", "2026-11-03", foodCategory, purchaseId);
    JsonNode limit =
        json(
            alice
                .putWithHeader(
                    "/api/v1/budgets/months/2026-11/limits/categories/" + foodCategory,
                    Map.of("limit", "200.00", "currency", "BRL"),
                    "Budget-Precondition",
                    "create/" + UUID.randomUUID())
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    limitToken = limit.path("writeToken").asString();
  }

  @Test
  void reclassificarAlterarValorPendenciaERemocaoAtualizamResumoEDetalhe() throws Exception {
    JsonNode first = month("2026-11");
    assertThat(category(first, foodCategory).path("spent").asString()).isEqualTo("70.00");
    assertThat(category(first, foodCategory).path("remaining").asString()).isEqualTo("130.00");

    alice
        .patch("/api/v1/transactions/" + purchaseId, Map.of("categoryId", transportCategory))
        .andExpect(status().isOk());
    JsonNode moved = month("2026-11");
    assertThat(category(moved, foodCategory).path("spent").asString()).isEqualTo("0.00");
    assertThat(category(moved, transportCategory).path("spent").asString()).isEqualTo("70.00");
    assertThat(category(moved, foodCategory).path("limit").asString()).isEqualTo("200.00");
    assertThat(category(moved, foodCategory).path("remaining").asString()).isEqualTo("200.00");
    assertThat(category(moved, foodCategory).path("percentage").asString()).isEqualTo("0");

    alice
        .patch("/api/v1/transactions/" + refundId, Map.of("amount", "20.00"))
        .andExpect(status().isOk());
    JsonNode changedAmount = month("2026-11");
    assertThat(category(changedAmount, transportCategory).path("spent").asString())
        .isEqualTo("80.00");

    jdbcTemplate.update(
        "update transaction set status = 'PENDING', updated_at = now() where id = ?",
        UUID.fromString(purchaseId));
    JsonNode pending = month("2026-11");
    assertThat(category(pending, transportCategory).path("spent").asString()).isEqualTo("0.00");
    assertThat(category(pending, transportCategory).path("excludedCount").asInt()).isEqualTo(1);
    String pendingRevision =
        alice
            .get("/api/v1/budgets/months/2026-11")
            .andReturn()
            .getResponse()
            .getHeader("Spending-Revision");
    JsonNode exclusions =
        json(
            alice
                .get(
                    "/api/v1/budgets/months/2026-11/entries?scope=GENERAL&view=EXCLUSIONS&expectedRevision="
                        + pendingRevision)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(exclusions.path("items").toString()).contains("PENDING_PURCHASE");

    jdbcTemplate.update(
        "update transaction set status = 'POSTED', updated_at = now() where id = ?",
        UUID.fromString(purchaseId));
    JsonNode restored = month("2026-11");
    assertThat(category(restored, transportCategory).path("spent").asString()).isEqualTo("80.00");

    jdbcTemplate.update(
        "update transaction set status = 'SOURCE_REMOVED', updated_at = now() where id = ?",
        UUID.fromString(purchaseId));
    JsonNode removed = month("2026-11");
    assertThat(category(removed, transportCategory).path("spent").asString()).isEqualTo("0.00");
    jdbcTemplate.update(
        "update transaction set status = 'POSTED', updated_at = now() where id = ?",
        UUID.fromString(purchaseId));
    assertThat(category(month("2026-11"), transportCategory).path("spent").asString())
        .isEqualTo("80.00");
  }

  @Test
  void ignorarEIncluirNovamenteAtualizamRealizadoEDisponivel() throws Exception {
    JsonNode before = month("2026-11");
    assertThat(category(before, foodCategory).path("spent").asString()).isEqualTo("70.00");
    assertThat(category(before, foodCategory).path("remaining").asString()).isEqualTo("130.00");

    alice
        .patch("/api/v1/transactions/" + purchaseId, Map.of("excludedFromAnalysis", true))
        .andExpect(status().isOk());
    JsonNode ignored = month("2026-11");
    assertThat(category(ignored, foodCategory).path("spent").asString()).isEqualTo("0.00");
    assertThat(category(ignored, foodCategory).path("remaining").asString()).isEqualTo("200.00");
    assertThat(category(ignored, foodCategory).path("excludedCount").asInt()).isEqualTo(1);

    alice
        .patch("/api/v1/transactions/" + purchaseId, Map.of("excludedFromAnalysis", false))
        .andExpect(status().isOk());
    JsonNode restored = month("2026-11");
    assertThat(category(restored, foodCategory).path("spent").asString()).isEqualTo("70.00");
    assertThat(category(restored, foodCategory).path("remaining").asString()).isEqualTo("130.00");
  }

  @Test
  void limiteContinuaNaCategoriaOriginalENaoSeMoveComACompra() throws Exception {
    alice
        .patch("/api/v1/transactions/" + purchaseId, Map.of("categoryId", transportCategory))
        .andExpect(status().isOk());
    JsonNode month = month("2026-11");
    assertThat(category(month, foodCategory).path("limit").asString()).isEqualTo("200.00");
    assertThat(category(month, foodCategory).path("limitVersion").asLong()).isEqualTo(1);
    assertThat(category(month, foodCategory).path("limitWriteToken").asString()).isNotBlank();
    assertThat(category(month, transportCategory).path("limit").isNull()).isTrue();
    JsonNode limits =
        json(
            alice
                .get("/api/v1/budgets/months/2026-11/limits")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(limits.path("items").get(0).path("categoryId").asString()).isEqualTo(foodCategory);
  }

  @Test
  void recalculoComImportacaoPluggyReimportacaoVinculoPendenciaRemocaoETransferencia()
      throws Exception {
    AuthTestClient imported = new AuthTestClient(mockMvc, jsonMapper).csrf();
    imported.register(IMPORT_USER, PASSWORD).login(IMPORT_USER, PASSWORD);
    String food = createCategory(imported, "Alimentação importada");
    String transport = createCategory(imported, "Transporte importado");
    configureImport(imported);
    sync(imported);
    String card = accountId(imported, "CREDIT", "BRL");
    String bank = accountId(imported, "BANK", "BRL");
    assertThat(card).isNotBlank();
    assertThat(bank).isNotBlank();

    String cardPurchase = transactionId(imported, "Compra cartão 100");
    String bank60 = transactionId(imported, "Débito 60");
    String transport40 = transactionId(imported, "Transporte 40");
    String pending15 = transactionId(imported, "Pendente 15");
    String usd10 = transactionId(imported, "Dólar 10");
    patchCategory(imported, cardPurchase, food);
    patchCategory(imported, bank60, food);
    patchCategory(imported, transport40, transport);
    patchCategory(imported, pending15, food);
    patchCategory(imported, usd10, food);
    String refund =
        createTransaction(
            imported, "REFUND", bank, "20.00", "Estorno importado", "2026-11-04", food, bank60);
    putCategoryLimit(imported, food, "200.00");

    JsonNode first = month(imported, "2026-11");
    assertThat(first.path("general").path("spent").asString()).isEqualTo("200.00");
    assertThat(category(first, food).path("spent").asString()).isEqualTo("140.00");
    String revision = revision(imported, "2026-11");
    JsonNode exclusions =
        entries(imported, "2026-11", "view=EXCLUSIONS&expectedRevision=" + revision);
    assertThat(exclusions.path("items").toString())
        .contains("PENDING_PURCHASE", "FOREIGN_CURRENCY");

    imported
        .patch("/api/v1/transactions/" + bank60, Map.of("categoryId", transport))
        .andExpect(status().isOk());
    JsonNode moved = month(imported, "2026-11");
    assertThat(category(moved, food).path("spent").asString()).isEqualTo("100.00");
    assertThat(category(moved, transport).path("spent").asString()).isEqualTo("80.00");
    assertThat(category(moved, food).path("limit").asString()).isEqualTo("200.00");

    imported
        .patch("/api/v1/transactions/" + refund, Map.of("amount", "10.00"))
        .andExpect(status().isOk());
    assertThat(category(month(imported, "2026-11"), transport).path("spent").asString())
        .isEqualTo("90.00");

    imported
        .patch(
            "/api/v1/transactions/" + refund,
            Map.of("clearRelatedTransactionId", true, "relatedTransactionId", bank60))
        .andExpect(status().isUnprocessableEntity());
    imported
        .patch("/api/v1/transactions/" + bank60, Map.of("clearRelatedTransactionId", true))
        .andExpect(status().isUnprocessableEntity());
    imported
        .patch("/api/v1/transactions/" + refund, Map.of("clearRelatedTransactionId", true))
        .andExpect(status().isOk());
    imported
        .patch("/api/v1/transactions/" + refund, Map.of("clearRelatedTransactionId", true))
        .andExpect(status().isOk());
    JsonNode unlinked = month(imported, "2026-11");
    assertThat(category(unlinked, food).path("spent").asString()).isEqualTo("100.00");
    assertThat(unlinked.path("general").path("spent").asString()).isEqualTo("220.00");
    String unlinkedRevision = revision(imported, "2026-11");
    assertThat(
            entries(imported, "2026-11", "view=EXCLUSIONS&expectedRevision=" + unlinkedRevision)
                .path("items")
                .toString())
        .contains("UNLINKED_REFUND");

    imported
        .patch("/api/v1/transactions/" + refund, Map.of("relatedTransactionId", bank60))
        .andExpect(status().isOk());
    assertThat(category(month(imported, "2026-11"), transport).path("spent").asString())
        .isEqualTo("90.00");

    PLUGGY.setTransactions("acc-import-bank", bankFixtures("POSTED", null));
    sync(imported);
    JsonNode pendingPosted = month(imported, "2026-11");
    assertThat(category(pendingPosted, food).path("spent").asString()).isEqualTo("115.00");
    assertThat(pendingPosted.path("general").path("spent").asString()).isEqualTo("225.00");

    PLUGGY.removeTransaction("acc-import-bank", "tx-transport-40");
    sync(imported);
    assertThat(category(month(imported, "2026-11"), transport).path("spent").asString())
        .isEqualTo("50.00");
    PLUGGY.addTransaction(
        "acc-import-bank",
        bankFixture(
            "tx-transport-40", "Transporte 40", "-40.00", "2026-11-06", "POSTED", "Transporte"));
    sync(imported);
    assertThat(category(month(imported, "2026-11"), transport).path("spent").asString())
        .isEqualTo("90.00");

    String stableRevision = revision(imported, "2026-11");
    java.util.Set<String> stableIds = entryIds(imported, "2026-11", stableRevision);
    sync(imported);
    assertThat(revision(imported, "2026-11")).isEqualTo(stableRevision);
    assertThat(entryIds(imported, "2026-11", stableRevision))
        .containsExactlyInAnyOrderElementsOf(stableIds);

    String cash = createAccount(imported, "CASH", "Carteira importada", "BRL");
    PLUGGY.addTransaction(
        "acc-import-bank",
        bankFixture(
            "tx-transfer-out", "Saída transferência", "-100.00", "2026-10-22", "POSTED", null));
    createTransaction(
        imported, "CREDIT", cash, "100.00", "Entrada transferência", "2026-10-22", null, null);
    sync(imported);
    JsonNode match =
        json(imported
                .get("/api/v1/internal-matches?status=PENDING")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("items")
            .get(0);
    imported
        .post("/api/v1/internal-matches/" + match.path("id").asString() + "/confirm", null)
        .andExpect(status().isOk());
    assertThat(month(imported, "2026-10").path("general").path("spent").asString())
        .isEqualTo("0.00");

    PLUGGY.setTransactions("acc-import-bank", bankFixtures("POSTED", "-90.00"));
    sync(imported);
    assertThat(month(imported, "2026-10").path("general").path("spent").asString())
        .isEqualTo("90.00");
    assertThat(
            json(imported
                    .get("/api/v1/internal-matches?status=CONFIRMED")
                    .andExpect(status().isOk())
                    .andReturn()
                    .getResponse()
                    .getContentAsString())
                .path("items"))
        .isEmpty();
  }

  private void configureImport(AuthTestClient client) throws Exception {
    PLUGGY.registerClient(IMPORT_CLIENT, "secret");
    PLUGGY.addItem(IMPORT_ITEM, "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        IMPORT_ITEM,
        new AccountFixture(
            "acc-import-bank", "BANK", "CHECKING_ACCOUNT", "Conta", "1000.00", null));
    PLUGGY.addAccount(
        IMPORT_ITEM,
        new AccountFixture("acc-import-card", "CREDIT", "CREDIT_CARD", "Cartão", "0.00", null));
    PLUGGY.addAccount(
        IMPORT_ITEM,
        new AccountFixture(
            "acc-import-usd", "BANK", "CHECKING_ACCOUNT", "Dólar", "100.00", null, "USD"));
    PLUGGY.addTransaction(
        "acc-import-card",
        new TransactionFixture(
            "tx-card-100",
            "acc-import-card",
            "Compra cartão 100",
            "100.00",
            "2026-11-02",
            "POSTED",
            "Alimentação"));
    PLUGGY.addTransaction(
        "acc-import-bank",
        bankFixture("tx-bank-60", "Débito 60", "-60.00", "2026-11-03", "POSTED", "Alimentação"));
    PLUGGY.addTransaction(
        "acc-import-bank",
        bankFixture(
            "tx-transport-40", "Transporte 40", "-40.00", "2026-11-06", "POSTED", "Transporte"));
    PLUGGY.addTransaction(
        "acc-import-bank",
        bankFixture("tx-uncat-20", "Sem categoria 20", "-20.00", "2026-11-07", "POSTED", null));
    PLUGGY.addTransaction(
        "acc-import-bank",
        bankFixture(
            "tx-pending-15", "Pendente 15", "-15.00", "2026-11-08", "PENDING", "Alimentação"));
    PLUGGY.addTransaction(
        "acc-import-usd",
        new TransactionFixture(
            "tx-usd-10",
            "acc-import-usd",
            "Dólar 10",
            "-10.00",
            "2026-11-09",
            "POSTED",
            "Alimentação",
            "USD",
            null));
    client
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", IMPORT_CLIENT, "clientSecret", "secret"))
        .andExpect(status().isOk());
    client
        .post("/api/v1/connections", Map.of("itemId", IMPORT_ITEM))
        .andExpect(status().isCreated());
  }

  private static TransactionFixture bankFixture(
      String externalId,
      String description,
      String amount,
      String date,
      String status,
      String category) {
    return new TransactionFixture(
        externalId, "acc-import-bank", description, amount, date, status, category);
  }

  private static List<TransactionFixture> bankFixtures(
      String pendingStatus, String transferAmount) {
    List<TransactionFixture> fixtures =
        new java.util.ArrayList<>(
            List.of(
                bankFixture(
                    "tx-bank-60", "Débito 60", "-60.00", "2026-11-03", "POSTED", "Alimentação"),
                bankFixture(
                    "tx-transport-40",
                    "Transporte 40",
                    "-40.00",
                    "2026-11-06",
                    "POSTED",
                    "Transporte"),
                bankFixture(
                    "tx-uncat-20", "Sem categoria 20", "-20.00", "2026-11-07", "POSTED", null),
                bankFixture(
                    "tx-pending-15",
                    "Pendente 15",
                    "-15.00",
                    "2026-11-08",
                    pendingStatus,
                    "Alimentação")));
    if (transferAmount != null) {
      fixtures.add(
          bankFixture(
              "tx-transfer-out",
              "Saída transferência",
              transferAmount,
              "2026-10-22",
              "POSTED",
              null));
    }
    return fixtures;
  }

  private void sync(AuthTestClient client) throws Exception {
    String connectionId =
        json(client
                .get("/api/v1/connections")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("items")
            .get(0)
            .path("id")
            .asString();
    client
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    while (syncJobService.processNext("budget-recalc", "budget-recalc").isPresent()) {
      // processa a fila até esvaziar
    }
  }

  private String accountId(AuthTestClient client, String type, String currency) throws Exception {
    JsonNode accounts =
        json(
            client
                .get("/api/v1/accounts")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    for (JsonNode account : accounts.path("items")) {
      if (type.equals(account.path("type").asString())
          && currency.equals(account.path("currency").asString())) {
        return account.path("id").asString();
      }
    }
    throw new AssertionError("Conta ausente: " + type + "/" + currency);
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
    throw new AssertionError("Transação ausente: " + description);
  }

  private void patchCategory(AuthTestClient client, String transactionId, String category)
      throws Exception {
    client
        .patch("/api/v1/transactions/" + transactionId, Map.of("categoryId", category))
        .andExpect(status().isOk());
  }

  private void putCategoryLimit(AuthTestClient client, String category, String amount)
      throws Exception {
    client
        .putWithHeader(
            "/api/v1/budgets/months/2026-11/limits/categories/" + category,
            Map.of("limit", amount, "currency", "BRL"),
            "Budget-Precondition",
            "create/" + UUID.randomUUID())
        .andExpect(status().isOk());
  }

  private String revision(AuthTestClient client, String month) throws Exception {
    return client
        .get("/api/v1/budgets/months/" + month)
        .andExpect(status().isOk())
        .andReturn()
        .getResponse()
        .getHeader("Spending-Revision");
  }

  private JsonNode entries(AuthTestClient client, String month, String query) throws Exception {
    return json(
        client
            .get("/api/v1/budgets/months/" + month + "/entries?scope=GENERAL&" + query)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private java.util.Set<String> entryIds(AuthTestClient client, String month, String revision)
      throws Exception {
    JsonNode page =
        json(
            client
                .get(
                    "/api/v1/budgets/months/"
                        + month
                        + "/entries?scope=GENERAL&expectedRevision="
                        + revision
                        + "&pageSize=100")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    java.util.Set<String> ids = new java.util.LinkedHashSet<>();
    for (JsonNode item : page.path("items")) {
      ids.add(item.path("lineId").asString());
    }
    return ids;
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

  private JsonNode month(String month) throws Exception {
    return month(alice, month);
  }

  private JsonNode category(JsonNode month, String categoryId) {
    for (JsonNode item : month.path("categories")) {
      if (categoryId.equals(item.path("categoryId").asString())) {
        return item;
      }
    }
    throw new AssertionError("Categoria ausente: " + categoryId);
  }

  private String createAccount(String alias) throws Exception {
    return createAccount(alice, "BANK", alias, "BRL");
  }

  private String createAccount(AuthTestClient client, String type, String alias, String currency)
      throws Exception {
    return json(client
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", type,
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
    return createCategory(alice, name);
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

  private String createTransaction(
      String type,
      String amount,
      String description,
      String postedOn,
      String category,
      String related)
      throws Exception {
    return createTransaction(
        alice, type, accountId, amount, description, postedOn, category, related);
  }

  private String createTransaction(
      AuthTestClient client,
      String type,
      String account,
      String amount,
      String description,
      String postedOn,
      String category,
      String related)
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
    return json(client
            .post("/api/v1/transactions", request)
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
