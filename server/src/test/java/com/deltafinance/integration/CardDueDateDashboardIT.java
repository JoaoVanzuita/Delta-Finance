package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.connections.application.SyncJobService;
import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PluggyStub.BillFixture;
import com.deltafinance.support.PostgresTestBase;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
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

/**
 * F19 · compras de cartão contam no mês de vencimento da fatura (ADR-0016).
 *
 * <p>Cenário sintético do roteiro de validação: cartão com fechamento no dia 25 e vencimento no dia
 * 5; compras em 10/10 (R$ 100, Alimentação), 20/10 (R$ 50, Transporte) e 28/10 (R$ 80,
 * Alimentação); débito em conta de R$ 40 em 12/11; pagamento da fatura de 05/11 quando o cenário
 * exige.
 */
@AutoConfigureMockMvc
@org.springframework.context.annotation.Import(CardDueDateDashboardIT.FixedClock.class)
class CardDueDateDashboardIT extends PostgresTestBase {

  /**
   * Calendário em 22/10/2026, antes do fechamento de 25/10.
   *
   * <p>Compras lançadas depois do fechamento de um ciclo vão para a fatura aberta seguinte; com o
   * relógio antes do fechamento, cada compra fica no ciclo nominal da sua data.
   */
  @org.springframework.boot.test.context.TestConfiguration
  static class FixedClock {
    @org.springframework.context.annotation.Bean
    @org.springframework.context.annotation.Primary
    com.deltafinance.shared.time.Clock fixedClock() {
      return com.deltafinance.shared.time.Clock.fixed(
          java.time.Instant.parse("2026-10-22T12:00:00Z"),
          java.time.ZoneId.of("America/Sao_Paulo"));
    }
  }

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.cartao.fatura";
  private static final String BOB = "bob.cartao.fatura";
  private static final String PASSWORD = "cavalo correto bateria grampo";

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
  private String cardId;
  private String cashId;
  private String food;
  private String transport;
  private String purchaseOctober10;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient("client-alice-cartao", "secret-alice");
    PLUGGY.addItem("item-alice-cartao", "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        "item-alice-cartao",
        new AccountFixture("acc-alice-card", "CREDIT", "CREDIT_CARD", "Cartão Alfa", "0.00", null));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    cardId = connectCard(alice, "client-alice-cartao", "secret-alice", "item-alice-cartao");
    configureCycle(alice, cardId, 25, 5);

    cashId = createManualAccount(alice, "Carteira F19");
    food = createCategory(alice, "Alimentação F19");
    transport = createCategory(alice, "Transporte F19");

    purchaseOctober10 =
        createTransaction(alice, "DEBIT", cardId, "100.00", "Mercado", "2026-10-10", food, null);
    createTransaction(alice, "DEBIT", cardId, "50.00", "Ônibus", "2026-10-20", transport, null);
    createTransaction(alice, "DEBIT", cardId, "80.00", "Padaria", "2026-10-28", food, null);
    createTransaction(alice, "DEBIT", cashId, "40.00", "Feira", "2026-11-12", food, null);
  }

  private void payNovemberInvoice() throws Exception {
    String novemberInvoice = invoiceDueOn(alice, cardId, "2026-11-05");
    alice
        .post(
            "/api/v1/invoices/" + novemberInvoice + "/payments",
            Map.of("paymentAccountId", cashId, "amount", "150.00", "paidOn", "2026-11-05"))
        .andExpect(status().isCreated());
  }

  @Test
  void dashboardContaComprasNoMesDoVencimentoESemDuplicarPagamento() throws Exception {
    payNovemberInvoice();
    JsonNode october = summary(alice, "2026-10-01", "2026-10-31");
    assertThat(october.path("expenses").asString()).isEqualTo("0.00");

    JsonNode november = summary(alice, "2026-11-01", "2026-11-30");
    assertThat(november.path("expenses").asString()).isEqualTo("190.00");
    Map<String, String> novemberCategories = categories(alice, "2026-11-01", "2026-11-30");
    assertThat(novemberCategories).containsEntry(food, "140.00").containsEntry(transport, "50.00");

    JsonNode december = summary(alice, "2026-12-01", "2026-12-31");
    assertThat(december.path("expenses").asString()).isEqualTo("80.00");
    assertThat(categories(alice, "2026-12-01", "2026-12-31")).containsEntry(food, "80.00");

    JsonNode novemberEntries = entries(alice, "2026-11-01", "2026-11-30");
    JsonNode cardPurchase = entryByDescription(novemberEntries, "Mercado");
    assertThat(cardPurchase.path("occurredOn").asString()).isEqualTo("2026-10-10");
    assertThat(cardPurchase.path("analysisDate").asString()).isEqualTo("2026-11-05");
    assertThat(cardPurchase.path("analysisDateSource").asString()).isEqualTo("INVOICE_DUE");
    JsonNode debit = entryByDescription(novemberEntries, "Feira");
    assertThat(debit.path("analysisDateSource").asString()).isEqualTo("POSTED");
    BigDecimal sum = BigDecimal.ZERO;
    for (JsonNode entry : novemberEntries.path("items")) {
      sum = sum.add(new BigDecimal(entry.path("amount").asString()));
    }
    assertThat(sum).isEqualByComparingTo("-190.00");
  }

  @Test
  void pagamentoDeFaturaContaSoQuandoOCartaoEstaForaDoRecorte() throws Exception {
    payNovemberInvoice();
    String range = "from=2026-11-01&to=2026-11-30&period=MONTH";
    String uncategorized = "00000000-0000-0000-0000-000000000000";

    // Só a conta pagadora: o pagamento é saída do recorte, junto com a feira.
    String byCash = "/api/v1/dashboard/summary?" + range + "&accountId=" + cashId;
    assertThat(json(alice, byCash).path("expenses").asString()).isEqualTo("190.00");
    Map<String, String> cashCategories = new LinkedHashMap<>();
    for (JsonNode category :
        json(alice, "/api/v1/dashboard/categories?" + range + "&accountId=" + cashId)) {
      cashCategories.put(
          category.path("categoryId").asString(), category.path("amount").asString());
    }
    assertThat(cashCategories).containsEntry(uncategorized, "150.00").containsEntry(food, "40.00");
    JsonNode payment =
        entryByDescription(
            json(alice, "/api/v1/reports/entries?" + range + "&limit=100&accountId=" + cashId),
            "Pagamento de fatura");
    assertThat(payment.path("source").asString()).isEqualTo("INVOICE_PAYMENT");
    assertThat(payment.path("invoiceId").asString()).isNotBlank();

    // Só o cartão: as compras contam e o pagamento não aparece.
    assertThat(
            json(alice, "/api/v1/dashboard/summary?" + range + "&accountId=" + cardId)
                .path("expenses")
                .asString())
        .isEqualTo("150.00");

    // Cartão e conta pagadora juntos, e sem filtro: as compras contam uma vez.
    assertThat(
            json(
                    alice,
                    "/api/v1/dashboard/summary?"
                        + range
                        + "&accountId="
                        + cardId
                        + "&accountId="
                        + cashId)
                .path("expenses")
                .asString())
        .isEqualTo("190.00");
    assertThat(summary(alice, "2026-11-01", "2026-11-30").path("expenses").asString())
        .isEqualTo("190.00");
    assertThat(budgetMonth(alice, "2026-11").path("general").path("spent").asString())
        .isEqualTo("190.00");
  }

  @Test
  void serieMensalESemanalUsamDataDaFaturaESomamTodosOsFatos() throws Exception {
    payNovemberInvoice();

    // Período anual: um balde por mês.
    JsonNode monthly = timeseries(alice, "2026-10-01", "2027-01-31", "YEAR");
    Map<String, String> byStart = new LinkedHashMap<>();
    BigDecimal total = BigDecimal.ZERO;
    for (JsonNode bucket : monthly) {
      byStart.put(bucket.path("start").asString(), bucket.path("expenses").asString());
      total = total.add(new BigDecimal(bucket.path("expenses").asString()));
    }
    assertThat(byStart)
        .containsEntry("2026-10-01", "0.00")
        .containsEntry("2026-11-01", "190.00")
        .containsEntry("2026-12-01", "80.00");
    // Nenhuma compra conta em dois meses nem deixa de contar (SC-003): 150 + 80 de cartão + 40.
    assertThat(total).isEqualByComparingTo("270.00");

    // Semana de 02/11 a 08/11: a fatura que vence em 05/11 entra no dia do vencimento.
    JsonNode weekly = timeseries(alice, "2026-11-02", "2026-11-08", "WEEK");
    Map<String, String> byDay = new LinkedHashMap<>();
    for (JsonNode bucket : weekly) {
      byDay.put(bucket.path("start").asString(), bucket.path("expenses").asString());
    }
    assertThat(byDay).containsEntry("2026-11-05", "150.00");
    assertThat(summary(alice, "2026-11-02", "2026-11-08", "WEEK").path("expenses").asString())
        .isEqualTo("150.00");
    assertThat(summary(alice, "2026-11-09", "2026-11-15", "WEEK").path("expenses").asString())
        .isEqualTo("40.00");
  }

  @Test
  void estornoNaFaturaSeguinteAbateNoMesDoVencimentoDela() throws Exception {
    createTransaction(
        alice, "REFUND", cardId, "30.00", "Estorno mercado", "2026-11-10", food, purchaseOctober10);

    assertThat(categories(alice, "2026-11-01", "2026-11-30")).containsEntry(food, "140.00");
    assertThat(categories(alice, "2026-12-01", "2026-12-31")).containsEntry(food, "50.00");
  }

  @Test
  void orcamentoFechaComDashboardNoMesmoMes() throws Exception {
    payNovemberInvoice();
    alice
        .putWithHeader(
            "/api/v1/budgets/months/2026-11/limits/categories/" + food,
            Map.of("limit", "120.00", "currency", "BRL"),
            "Budget-Precondition",
            "create/" + UUID.randomUUID())
        .andExpect(status().isOk());

    JsonNode month = budgetMonth(alice, "2026-11");
    JsonNode foodBudget = budgetCategory(month, food);
    assertThat(foodBudget.path("spent").asString()).isEqualTo("140.00");
    assertThat(foodBudget.path("remaining").asString()).isEqualTo("-20.00");
    assertThat(month.path("general").path("spent").asString()).isEqualTo("190.00");
    assertThat(categories(alice, "2026-11-01", "2026-11-30").get(food))
        .isEqualTo(foodBudget.path("spent").asString());

    JsonNode october = budgetMonth(alice, "2026-10");
    assertThat(october.path("general").path("spent").asString()).isEqualTo("0.00");
  }

  @Test
  void mudancaDeCicloSegueAsFaturasDoModuloDeFaturas() throws Exception {
    // O módulo de faturas preserva as alocações existentes e organiza o que ainda não tem fatura.
    // Qualquer que seja a alocação resultante, o mês de cada compra é o vencimento da sua fatura.
    configureCycle(alice, cardId, 15, 25);

    Map<String, String> dueByInvoice = new LinkedHashMap<>();
    for (JsonNode invoice : json(alice, "/api/v1/cards/" + cardId + "/invoices").path("items")) {
      dueByInvoice.put(invoice.path("id").asString(), invoice.path("dueDate").asString());
    }
    Map<String, BigDecimal> expectedFood = new LinkedHashMap<>();
    for (JsonNode transaction :
        json(alice, "/api/v1/transactions?limit=100&accountId=" + cardId).path("items")) {
      String due = dueByInvoice.get(transaction.path("invoiceId").asString());
      assertThat(due).as("compra alocada após o recálculo").isNotNull();
      if (food.equals(transaction.path("categoryId").asString())) {
        expectedFood.merge(
            due.substring(0, 7),
            new BigDecimal(transaction.path("amount").asString()).negate(),
            BigDecimal::add);
      }
    }
    expectedFood.merge("2026-11", new BigDecimal("40.00"), BigDecimal::add);
    for (Map.Entry<String, BigDecimal> month : expectedFood.entrySet()) {
      java.time.YearMonth value = java.time.YearMonth.parse(month.getKey());
      assertThat(
              new BigDecimal(
                  categories(alice, value.atDay(1).toString(), value.atEndOfMonth().toString())
                      .getOrDefault(food, "0.00")))
          .as("Alimentação em %s", month.getKey())
          .isEqualByComparingTo(month.getValue());
    }
  }

  @Test
  void compraRealocadaMudaMesERevisao() throws Exception {
    String before = budgetRevision(alice, "2026-11");
    String padaria = transactionId(alice, cardId, "Padaria");

    // 28/10 → 20/10: a compra sai da fatura de 05/12 e entra na de 05/11.
    alice
        .patch("/api/v1/transactions/" + padaria, Map.of("postedOn", "2026-10-20"))
        .andExpect(status().isOk());

    assertThat(categories(alice, "2026-11-01", "2026-11-30")).containsEntry(food, "220.00");
    assertThat(categories(alice, "2026-12-01", "2026-12-31")).doesNotContainKey(food);
    assertThat(budgetRevision(alice, "2026-11")).isNotEqualTo(before);
  }

  @Test
  void resumoMostraFaturaAbertaForaDosTotais() throws Exception {
    // Em 22/10 o ciclo corrente é 26/09–25/10 (vence 05/11). A fatura de 05/12 só tem compra
    // com data futura e seu ciclo ainda não começou.
    JsonNode october = summary(alice, "2026-10-01", "2026-10-31");
    assertThat(october.path("expenses").asString()).isEqualTo("0.00");
    JsonNode open = october.path("openInvoices");
    assertThat(open).hasSize(1);
    assertThat(open.get(0).path("total").asString()).isEqualTo("150.00");
    assertThat(open.get(0).path("dueDate").asString()).isEqualTo("2026-11-05");
    assertThat(open.get(0).path("currency").asString()).isEqualTo("BRL");
    assertThat(open.get(0).path("cardAccountId").asString()).isEqualTo(cardId);
    assertThat(open.get(0).path("cardLabel").asString()).isNotBlank();

    payNovemberInvoice();
    assertThat(summary(alice, "2026-10-01", "2026-10-31").path("openInvoices")).isEmpty();
  }

  @Test
  void faturaSoOficialEntraPeloTotalNoVencimentoSemDuplicarCompras() throws Exception {
    // Ciclo 26/12–25/01 sem compras locais: só a Bill do banco. Ciclo 29/10–25/11 tem a Padaria
    // local; a Bill dele não pode somar de novo.
    PLUGGY.addBill(
        "acc-alice-card",
        new BillFixture("bill-f19-2027-02", "2027-01-25", "2027-02-05", "300.00", "30.00"));
    PLUGGY.addBill(
        "acc-alice-card",
        new BillFixture("bill-f19-2026-12", "2026-11-25", "2026-12-05", "80.00", "8.00"));
    resync(alice);

    String undetailed = "00000000-0000-0000-0000-00000000ca7d";
    JsonNode february = summary(alice, "2027-02-01", "2027-02-28");
    assertThat(february.path("expenses").asString()).isEqualTo("300.00");
    assertThat(categories(alice, "2027-02-01", "2027-02-28")).containsEntry(undetailed, "300.00");
    JsonNode bill =
        entryByDescription(entries(alice, "2027-02-01", "2027-02-28"), "Fatura do banco");
    assertThat(bill.path("source").asString()).isEqualTo("OFFICIAL_BILL");
    assertThat(bill.path("analysisDate").asString()).isEqualTo("2027-02-05");
    assertThat(bill.path("analysisDateSource").asString()).isEqualTo("OFFICIAL_DUE");

    assertThat(categories(alice, "2026-12-01", "2026-12-31"))
        .containsEntry(food, "80.00")
        .doesNotContainKey(undetailed);

    JsonNode budget = budgetMonth(alice, "2027-02");
    assertThat(budget.path("general").path("spent").asString()).isEqualTo("300.00");
    JsonNode group = budgetCategory(budget, undetailed);
    assertThat(group.path("categoryName").asString()).isEqualTo("Cartão sem detalhamento");
    assertThat(group.path("canSetLimit").asBoolean()).isFalse();
    alice
        .putWithHeader(
            "/api/v1/budgets/months/2027-02/limits/categories/" + undetailed,
            Map.of("limit", "100.00", "currency", "BRL"),
            "Budget-Precondition",
            "create/" + UUID.randomUUID())
        .andExpect(status().is4xxClientError());

    // F10: o grupo público também pode ser conferido no total e na lista de Transações.
    JsonNode total =
        json(
            alice,
            "/api/v1/transactions/summary?categoryId="
                + undetailed
                + "&from=2027-02-01&to=2027-02-28");
    assertThat(total.path("expenses").asString()).isEqualTo("300.00");
    assertThat(total.path("countedCount").asInt()).isEqualTo(1);
    JsonNode list =
        json(
            alice,
            "/api/v1/transactions?categoryId="
                + undetailed
                + "&from=2027-02-01&to=2027-02-28&limit=50");
    assertThat(list.path("items")).isEmpty();
    assertThat(list.path("total").asInt()).isZero();

    // Categoria privada/desconhecida continua 404 no relatório do Dashboard.
    alice
        .get(
            "/api/v1/dashboard/summary?categoryId="
                + UUID.randomUUID()
                + "&from=2027-02-01&to=2027-02-28")
        .andExpect(status().isNotFound());
  }

  @Test
  void outroTitularNaoEnxergaComprasNemFaturas() throws Exception {
    AuthTestClient bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);

    JsonNode november = summary(bob, "2026-11-01", "2026-11-30");
    assertThat(november.path("expenses").asString()).isEqualTo("0.00");
    assertThat(entries(bob, "2026-11-01", "2026-11-30").path("items")).isEmpty();
    assertThat(november.path("openInvoices")).isEmpty();
  }

  private String connectCard(AuthTestClient client, String clientId, String secret, String item)
      throws Exception {
    client
        .put("/api/v1/integrations/pluggy", Map.of("clientId", clientId, "clientSecret", secret))
        .andExpect(status().isOk());
    client.post("/api/v1/connections", Map.of("itemId", item)).andExpect(status().isCreated());
    String connectionId =
        json(client, "/api/v1/connections").path("items").get(0).path("id").asString();
    client
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("card-due-date-it", "card-due-date-it");
    for (JsonNode account : json(client, "/api/v1/accounts").path("items")) {
      if ("CREDIT".equals(account.path("type").asString())) {
        return account.path("id").asString();
      }
    }
    throw new AssertionError("Cartão ausente");
  }

  private void resync(AuthTestClient client) throws Exception {
    String connectionId =
        json(client, "/api/v1/connections").path("items").get(0).path("id").asString();
    client
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("card-due-date-it", "card-due-date-it");
  }

  private void configureCycle(AuthTestClient client, String card, int closing, int due)
      throws Exception {
    client
        .put(
            "/api/v1/cards/" + card + "/profile",
            Map.of("closingDay", closing, "dueDay", due, "creditLimit", "5000.00"))
        .andExpect(status().isOk());
  }

  private String createManualAccount(AuthTestClient client, String alias) throws Exception {
    return json(client
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", "CASH",
                    "alias", alias,
                    "referenceBalance", "1000.00",
                    "referenceDate", "2026-09-01T12:00:00Z"))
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

  private String createTransaction(
      AuthTestClient client,
      String type,
      String accountId,
      String amount,
      String description,
      String postedOn,
      String categoryId,
      String relatedId)
      throws Exception {
    Map<String, Object> request = new LinkedHashMap<>();
    request.put("accountId", accountId);
    request.put("type", type);
    request.put("postedOn", postedOn);
    request.put("amount", amount);
    request.put("description", description);
    request.put("categoryId", categoryId);
    if (relatedId != null) {
      request.put("relatedTransactionId", relatedId);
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

  private String transactionId(AuthTestClient client, String account, String description)
      throws Exception {
    for (JsonNode transaction :
        json(client, "/api/v1/transactions?limit=100&accountId=" + account).path("items")) {
      if (description.equals(transaction.path("description").asString())) {
        return transaction.path("id").asString();
      }
    }
    throw new AssertionError("Lançamento ausente: " + description);
  }

  private String invoiceDueOn(AuthTestClient client, String card, String dueDate) throws Exception {
    for (JsonNode invoice : json(client, "/api/v1/cards/" + card + "/invoices").path("items")) {
      if (dueDate.equals(invoice.path("dueDate").asString())) {
        return invoice.path("id").asString();
      }
    }
    throw new AssertionError("Fatura com vencimento " + dueDate + " ausente");
  }

  private JsonNode summary(AuthTestClient client, String from, String to) throws Exception {
    return summary(client, from, to, "MONTH");
  }

  private JsonNode summary(AuthTestClient client, String from, String to, String period)
      throws Exception {
    return json(
        client, "/api/v1/dashboard/summary?from=" + from + "&to=" + to + "&period=" + period);
  }

  private Map<String, String> categories(AuthTestClient client, String from, String to)
      throws Exception {
    Map<String, String> result = new LinkedHashMap<>();
    for (JsonNode category :
        json(client, "/api/v1/dashboard/categories?from=" + from + "&to=" + to + "&period=MONTH")) {
      result.put(category.path("categoryId").asString(), category.path("amount").asString());
    }
    return result;
  }

  private JsonNode timeseries(AuthTestClient client, String from, String to, String period)
      throws Exception {
    return json(
        client, "/api/v1/dashboard/timeseries?from=" + from + "&to=" + to + "&period=" + period);
  }

  private JsonNode entries(AuthTestClient client, String from, String to) throws Exception {
    return json(
        client,
        "/api/v1/reports/entries?from=" + from + "&to=" + to + "&direction=EXPENSE&limit=100");
  }

  private static JsonNode entryByDescription(JsonNode page, String description) {
    for (JsonNode entry : page.path("items")) {
      if (description.equals(entry.path("description").asString())) {
        return entry;
      }
    }
    throw new AssertionError("Lançamento ausente: " + description);
  }

  private JsonNode budgetMonth(AuthTestClient client, String month) throws Exception {
    return json(client, "/api/v1/budgets/months/" + month);
  }

  private String budgetRevision(AuthTestClient client, String month) throws Exception {
    return client
        .get("/api/v1/budgets/months/" + month)
        .andExpect(status().isOk())
        .andReturn()
        .getResponse()
        .getHeader("Spending-Revision");
  }

  private static JsonNode budgetCategory(JsonNode month, String categoryId) {
    for (JsonNode item : month.path("categories")) {
      if (categoryId.equals(item.path("categoryId").asString())) {
        return item;
      }
    }
    throw new AssertionError("Categoria ausente: " + categoryId);
  }

  private JsonNode json(String content) {
    return jsonMapper.readTree(content);
  }

  private JsonNode json(AuthTestClient client, String path) throws Exception {
    return jsonMapper.readTree(
        client.get(path).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
  }
}
