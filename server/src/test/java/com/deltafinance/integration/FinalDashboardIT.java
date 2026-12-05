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
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;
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

/**
 * Reconciliação final de dashboard e drill-down (T186).
 *
 * <p>Cobre viradas de semana, mês e ano em America/Sao_Paulo, filtros inclusivos, pendentes fora
 * dos totais, item de fatura sem transação no drill-down e soma das categorias igual às despesas.
 */
@AutoConfigureMockMvc
class FinalDashboardIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.final.dashboard";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-final-dashboard";

  @DynamicPropertySource
  static void pluggyProperties(DynamicPropertyRegistry registry) {
    registry.add("delta.pluggy.base-url", PLUGGY::baseUrl);
  }

  @AfterAll
  static void stopStub() {
    PLUGGY.stop();
  }

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;
  @Autowired private PluggyRateLimiter rateLimiter;
  @Autowired private SyncJobService syncJobService;

  private AuthTestClient alice;
  private String bankId;
  private String cardId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret-alice");
    PLUGGY.addItem("item-final-dashboard", "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        "item-final-dashboard",
        new AccountFixture(
            "acc-final-dashboard-bank", "BANK", "CHECKING_ACCOUNT", "Conta", "1000.00", null));
    PLUGGY.addAccount(
        "item-final-dashboard",
        new AccountFixture(
            "acc-final-dashboard-card", "CREDIT", "CREDIT_CARD", "Cartão", "0.00", null));
    PLUGGY.addTransaction(
        "acc-final-dashboard-card",
        new TransactionFixture(
            "tx-final-dashboard-card",
            "acc-final-dashboard-card",
            "Compra no cartão",
            "200.00",
            "2026-12-29",
            "POSTED",
            "Compras"));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
    alice
        .post("/api/v1/connections", Map.of("itemId", "item-final-dashboard"))
        .andExpect(status().isCreated());
    String connectionId =
        json(alice
                .get("/api/v1/connections")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("items")
            .get(0)
            .path("id")
            .asString();
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("final-dashboard", "final-dashboard");

    for (JsonNode account : accounts().path("items")) {
      if ("CREDIT".equals(account.path("type").asString())) {
        cardId = account.path("id").asString();
      } else {
        bankId = account.path("id").asString();
      }
    }
    alice
        .put(
            "/api/v1/cards/" + cardId + "/profile",
            Map.of("closingDay", 5, "dueDay", 15, "creditLimit", "5000.00"))
        .andExpect(status().isOk());

    createTransaction("CREDIT", bankId, "1000.00", "Salário dezembro", "2026-12-28", false);
    createTransaction("DEBIT", bankId, "100.00", "Feira dezembro", "2026-12-31", false);
    createTransaction("DEBIT", bankId, "50.00", "Feira janeiro", "2027-01-01", false);
    createTransaction("DEBIT", bankId, "25.00", "Pendente janeiro", "2027-01-02", true);

    String invoiceId =
        json(alice
                .get("/api/v1/cards/" + cardId + "/invoices")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("items")
            .get(0)
            .path("id")
            .asString();
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/items",
            Map.of(
                "kind", "INTEREST",
                "reportingEffect", "EXPENSE_INCREASE",
                "description", "Juros sem transação",
                "amount", "20.00",
                "occurredOn", "2026-12-30"))
        .andExpect(status().isCreated());
  }

  @Test
  void viradasDePeriodoPendentesEDrilldownBatemComOsTotais() throws Exception {
    JsonNode week = summary("from=2026-12-28&to=2027-01-03");
    assertThat(week.path("periodStart").asString()).isEqualTo("2026-12-28");
    assertThat(week.path("periodEnd").asString()).isEqualTo("2027-01-03");
    assertThat(week.path("income").asString()).isEqualTo("1000.00");
    // F19 (FR-001, ADR-0016): a compra de 29/12 e os juros pertencem à fatura que vence em
    // 15/01/2027; contam no vencimento, fora desta semana e de 2026.
    assertThat(week.path("expenses").asString()).isEqualTo("150.00");
    assertThat(week.path("periodResult").asString()).isEqualTo("850.00");
    assertThat(week.path("pendingCount").asInt()).isEqualTo(1);
    assertThat(week.path("pendingExpenses").asString()).isEqualTo("25.00");
    assertThat(week.has("cashFlow")).isFalse();
    assertThat(week.path("currentBalance").asString()).isEqualTo("1000.00");
    assertThat(week.path("cardOutstandingBalance").asString()).isEqualTo("220.00");
    assertThat(week.path("balanceQuality").path("coverageState").asString()).isNotBlank();
    assertThat(week.path("balanceQuality").path("freshnessState").asString()).isNotBlank();
    assertThat(week.has("nextInvoice")).isTrue();
    assertThat(week.path("nextInvoice").isNull() || week.path("nextInvoice").isObject()).isTrue();

    JsonNode year = summary("from=2026-01-01&to=2026-12-31");
    assertThat(year.path("income").asString()).isEqualTo("1000.00");
    assertThat(year.path("expenses").asString()).isEqualTo("100.00");
    assertThat(year.path("pendingCount").asInt()).isZero();

    JsonNode categories = categories("from=2026-01-01&to=2026-12-31");
    BigDecimal categoryTotal = BigDecimal.ZERO;
    for (JsonNode category : categories) {
      categoryTotal = categoryTotal.add(new BigDecimal(category.path("amount").asString()));
    }
    assertThat(categoryTotal.setScale(2)).isEqualByComparingTo("100.00");

    JsonNode entries = entries("from=2026-01-01&to=2026-12-31");
    BigDecimal entrySum = BigDecimal.ZERO;
    boolean interestWithoutTransaction = false;
    for (JsonNode entry : entries.path("items")) {
      entrySum = entrySum.add(new BigDecimal(entry.path("amount").asString()));
      if ("Juros sem transação".equals(entry.path("description").asString())) {
        interestWithoutTransaction = true;
        assertThat(entry.path("source").asString()).isEqualTo("INVOICE_ITEM");
        assertThat(entry.path("transactionId").isNull()).isTrue();
      }
    }
    assertThat(entrySum.setScale(2)).isEqualByComparingTo("900.00");
    assertThat(interestWithoutTransaction).isFalse();

    JsonNode january = summary("from=2027-01-01&to=2027-01-31");
    assertThat(january.path("expenses").asString()).isEqualTo("270.00");
    JsonNode januaryEntries = entries("from=2027-01-01&to=2027-01-31");
    for (JsonNode entry : januaryEntries.path("items")) {
      if ("Juros sem transação".equals(entry.path("description").asString())) {
        interestWithoutTransaction = true;
        assertThat(entry.path("source").asString()).isEqualTo("INVOICE_ITEM");
        assertThat(entry.path("transactionId").isNull()).isTrue();
        assertThat(entry.path("analysisDate").asString()).isEqualTo("2027-01-15");
      }
    }
    assertThat(interestWithoutTransaction).isTrue();

    JsonNode singleDay = summary("from=2026-12-31&to=2026-12-31");
    assertThat(singleDay.path("expenses").asString()).isEqualTo("100.00");
  }

  @Test
  void reembolsoVinculadoEReclassificacaoFechamResumoCategoriasSerieEDrilldown() throws Exception {
    String account =
        json(alice
                .post(
                    "/api/v1/accounts",
                    Map.of(
                        "type", "BANK",
                        "alias", "Conta março",
                        "referenceBalance", "0.00",
                        "referenceDate", "2027-03-01T12:00:00Z"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    String food =
        json(alice
                .post("/api/v1/categories", Map.of("name", "Alimentação março", "kind", "EXPENSE"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    String transport =
        json(alice
                .post("/api/v1/categories", Map.of("name", "Transporte março", "kind", "EXPENSE"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    String purchase = createManualTransaction(account, food, "50.00", "Compra março", "2027-03-02");
    createManualTransaction(account, transport, "50.00", "Outra compra março", "2027-03-05");
    Map<String, Object> refund = new LinkedHashMap<>();
    refund.put("accountId", account);
    refund.put("type", "REFUND");
    refund.put("amount", "30.00");
    refund.put("description", "Estorno março");
    refund.put("postedOn", "2027-03-04");
    refund.put("categoryId", food);
    refund.put("relatedTransactionId", purchase);
    alice.post("/api/v1/transactions", refund).andExpect(status().isCreated());

    JsonNode summary = summary("from=2027-03-01&to=2027-03-31");
    assertThat(summary.path("expenses").asString()).isEqualTo("70.00");
    assertThat(summary.path("periodResult").asString()).isEqualTo("-70.00");

    JsonNode categories = categories("from=2027-03-01&to=2027-03-31");
    BigDecimal categoryTotal = BigDecimal.ZERO;
    String foodAmount = null;
    String transportAmount = null;
    for (JsonNode category : categories) {
      BigDecimal amount = new BigDecimal(category.path("amount").asString());
      categoryTotal = categoryTotal.add(amount);
      if (food.equals(category.path("categoryId").asString())) {
        foodAmount = category.path("amount").asString();
      }
      if (transport.equals(category.path("categoryId").asString())) {
        transportAmount = category.path("amount").asString();
      }
    }
    assertThat(categoryTotal).isEqualByComparingTo("70.00");
    assertThat(foodAmount).isEqualTo("20.00");
    assertThat(transportAmount).isEqualTo("50.00");

    BigDecimal series = BigDecimal.ZERO;
    for (JsonNode bucket :
        json(
            alice
                .get("/api/v1/dashboard/timeseries?from=2027-03-01&to=2027-03-31")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())) {
      series = series.add(new BigDecimal(bucket.path("expenses").asString()));
    }
    assertThat(series).isEqualByComparingTo("70.00");

    BigDecimal entrySum = BigDecimal.ZERO;
    String cursor = null;
    do {
      JsonNode page =
          json(
              alice
                  .get(
                      "/api/v1/reports/entries?from=2027-03-01&to=2027-03-31&limit=1"
                          + (cursor == null ? "" : "&cursor=" + cursor))
                  .andExpect(status().isOk())
                  .andReturn()
                  .getResponse()
                  .getContentAsString());
      for (JsonNode entry : page.path("items")) {
        entrySum = entrySum.add(new BigDecimal(entry.path("amount").asString()));
      }
      cursor = page.path("nextCursor").isNull() ? null : page.path("nextCursor").asString();
    } while (cursor != null);
    assertThat(entrySum).isEqualByComparingTo("-70.00");

    alice
        .patch("/api/v1/transactions/" + purchase, Map.of("categoryId", transport))
        .andExpect(status().isOk());
    JsonNode recategorized = categories("from=2027-03-01&to=2027-03-31");
    for (JsonNode category : recategorized) {
      if (transport.equals(category.path("categoryId").asString())) {
        assertThat(category.path("amount").asString()).isEqualTo("70.00");
      }
      if (food.equals(category.path("categoryId").asString())) {
        assertThat(category.path("amount").asString()).isEqualTo("0.00");
      }
    }
    JsonNode refundEntry =
        json(alice
                .get("/api/v1/reports/entries?from=2027-03-01&to=2027-03-31&limit=10")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("items")
            .get(0);
    assertThat(refundEntry.path("description").asString()).isNotBlank();
  }

  private String createManualTransaction(
      String accountId, String categoryId, String amount, String description, String postedOn)
      throws Exception {
    Map<String, Object> request = new LinkedHashMap<>();
    request.put("accountId", accountId);
    request.put("type", "DEBIT");
    request.put("amount", amount);
    request.put("description", description);
    request.put("postedOn", postedOn);
    request.put("categoryId", categoryId);
    return json(alice
            .post("/api/v1/transactions", request)
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private void createTransaction(
      String type,
      String accountId,
      String amount,
      String description,
      String postedOn,
      boolean pending)
      throws Exception {
    Map<String, Object> request = new LinkedHashMap<>();
    request.put("accountId", accountId);
    request.put("type", type);
    request.put("amount", amount);
    request.put("description", description);
    request.put("postedOn", postedOn);
    JsonNode created =
        json(
            alice
                .post("/api/v1/transactions", request)
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString());
    if (pending) {
      jdbcTemplate.update(
          "update transaction set status = 'PENDING', updated_at = now() where id = ?",
          java.util.UUID.fromString(created.path("id").asString()));
    }
  }

  private JsonNode summary(String query) throws Exception {
    return json(
        alice
            .get("/api/v1/dashboard/summary?" + query)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode categories(String query) throws Exception {
    return json(
        alice
            .get("/api/v1/dashboard/categories?" + query)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode entries(String query) throws Exception {
    return json(
        alice
            .get("/api/v1/reports/entries?" + query + "&limit=100")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode accounts() throws Exception {
    return json(
        alice
            .get("/api/v1/accounts")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}
