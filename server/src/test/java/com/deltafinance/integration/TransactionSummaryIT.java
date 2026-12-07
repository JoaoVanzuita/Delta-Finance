package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.connections.application.SyncJobService;
import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.MutableTestClock;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PostgresTestBase;
import com.deltafinance.transactions.application.SearchIndexBackfillService;
import com.deltafinance.transactions.config.SearchProperties;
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
 * Totais do filtro de Transações (ADR-0017). Dados sintéticos.
 *
 * <p>Cartão com fechamento no dia 25 e vencimento no dia 5. Café no cartão em 10/10 (R$ 12) e 20/10
 * (R$ 15, com reembolso de R$ 5) e na conta em 12/11 (R$ 9); mercado de R$ 300 em 3× no cartão;
 * transferência de R$ 200 em 15/11; US$ 20 em 14/11; pagamento de R$ 122 da fatura de 05/11.
 */
@AutoConfigureMockMvc
@org.springframework.context.annotation.Import(TransactionSummaryIT.ClockConfig.class)
class TransactionSummaryIT extends PostgresTestBase {

  @org.springframework.boot.test.context.TestConfiguration
  static class ClockConfig {
    static final MutableTestClock CLOCK = new MutableTestClock();

    @org.springframework.context.annotation.Bean
    @org.springframework.context.annotation.Primary
    com.deltafinance.shared.time.Clock summaryClock() {
      return CLOCK;
    }
  }

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.totais";
  private static final String BOB = "bob.totais";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String NOVEMBER = "from=2026-11-01&to=2026-11-30";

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
  @Autowired private SearchIndexBackfillService backfillService;
  @Autowired private SearchProperties searchProperties;

  private AuthTestClient alice;
  private String cardId;
  private String cashId;
  private String foreignId;
  private String coffee;
  private String coffee12;
  private String market;

  @BeforeEach
  void setUp() throws Exception {
    // Antes do fechamento de 25/10, para as compras de outubro caírem na fatura de 05/11.
    ClockConfig.CLOCK.setDay("2026-10-22");
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient("client-alice-totais", "secret-alice");
    PLUGGY.addItem("item-alice-totais", "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        "item-alice-totais",
        new AccountFixture("acc-alice-card", "CREDIT", "CREDIT_CARD", "Cartão Alfa", "0.00", null));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    cardId = connectCard(alice, "client-alice-totais", "secret-alice", "item-alice-totais");
    configureCycle(alice, cardId, 25, 5);
    cashId = createAccount("Conta F08", "BRL");
    foreignId = createAccount("Conta Exterior", "USD");
    coffee = createCategory(alice, "Café F08");
    market = createCategory(alice, "Mercado F08");
    String transfers = createCategory(alice, "Reservas F08", "TRANSFER");

    coffee12 =
        createTransaction(
            alice, "DEBIT", cardId, "12.00", "Café Centro", "2026-10-10", coffee, null);
    String coffee20 =
        createTransaction(
            alice, "DEBIT", cardId, "15.00", "Café Centro", "2026-10-20", coffee, null);
    createTransaction(
        alice, "REFUND", cardId, "5.00", "Estorno café", "2026-10-22", coffee, coffee20);
    String purchase =
        createTransaction(alice, "DEBIT", cardId, "300.00", "Mercado", "2026-10-10", market, null);
    alice
        .post(
            "/api/v1/invoices/" + invoiceDueOn(alice, cardId, "2026-11-05") + "/items",
            Map.of(
                "kind", "INSTALLMENT",
                "reportingEffect", "NONE",
                "description", "Mercado",
                "amount", "100.00",
                "occurredOn", "2026-10-10",
                "transactionId", purchase,
                "installmentNumber", 1,
                "totalInstallments", 3))
        .andExpect(status().isCreated());

    ClockConfig.CLOCK.setDay("2026-11-22");
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.login(ALICE, PASSWORD);
    createTransaction(alice, "DEBIT", cashId, "9.00", "Café Centro", "2026-11-12", coffee, null);
    createTransaction(
        alice, "DEBIT", cashId, "200.00", "Reserva café", "2026-11-15", transfers, null);
    createTransaction(
        alice, "DEBIT", foreignId, "20.00", "Café exterior", "2026-11-14", coffee, null);
    alice
        .post(
            "/api/v1/invoices/" + invoiceDueOn(alice, cardId, "2026-11-05") + "/payments",
            Map.of("paymentAccountId", cashId, "amount", "122.00", "paidOn", "2026-11-05"))
        .andExpect(status().isCreated());
    indexAll();
  }

  @Test
  void it1BuscaSomaSaidasEExplicaOQueFicouFora() throws Exception {
    JsonNode body = totals(alice, "q=caf&" + NOVEMBER);

    assertThat(body.path("scope").asString()).isEqualTo("PERIOD");
    // 12 + 15 − 5 no cartão (fatura de 05/11) + 9 na conta.
    assertThat(body.path("expenses").asString()).isEqualTo("31.00");
    assertThat(body.path("income").asString()).isEqualTo("0.00");
    assertThat(body.path("result").asString()).isEqualTo("-31.00");
    assertThat(excluded(body, "OWN_TRANSFER").path("count").asInt()).isEqualTo(1);
    assertThat(excluded(body, "OWN_TRANSFER").path("amount").asString()).isEqualTo("200.00");
    assertThat(excluded(body, "FOREIGN_CURRENCY").path("count").asInt()).isEqualTo(1);
    assertThat(excluded(body, "FOREIGN_CURRENCY").path("amount").isNull()).isTrue();
    JsonNode usd = body.path("otherCurrencies").get(0);
    assertThat(usd.path("currency").asString()).isEqualTo("USD");
    assertThat(usd.path("expenses").asString()).isEqualTo("20.00");
    assertThat(body.path("coverage").path("status").asString()).isEqualTo("FULL");
    assertThat(body.path("months")).hasSize(12);
  }

  @Test
  void it2ComprasContamNoMesDoVencimentoTambemNaBusca() throws Exception {
    for (String range :
        new String[] {"from=2026-10-01&to=2026-10-31", "from=2026-12-01&to=2026-12-31"}) {
      assertThat(totals(alice, "q=caf&" + range).path("expenses").asString()).isEqualTo("0.00");
    }
  }

  @Test
  void filtrosDeStatusEMoedaZeramOTotalEmReais() throws Exception {
    JsonNode pending = totals(alice, "status=PENDING&" + NOVEMBER);
    assertThat(pending.path("expenses").asString()).isEqualTo("0.00");

    JsonNode dollar = totals(alice, "currency=USD&" + NOVEMBER);
    assertThat(dollar.path("expenses").asString()).isEqualTo("0.00");
    assertThat(dollar.path("otherCurrencies").get(0).path("expenses").asString())
        .isEqualTo("20.00");
  }

  @Test
  void it11RecorteGrandeDemaisRecusaOTotalSemAfetarALista() throws Exception {
    int original = searchProperties.getMaxAmountScan();
    searchProperties.setMaxAmountScan(2);
    try {
      for (String query : new String[] {NOVEMBER, "q=caf&" + NOVEMBER}) {
        String body =
            alice
                .get("/api/v1/transactions/summary?" + query)
                .andExpect(status().isConflict())
                .andReturn()
                .getResponse()
                .getContentAsString();
        assertThat(json(body).path("code").asString()).isEqualTo("SUMMARY_TOO_LARGE");
      }
      alice.get("/api/v1/transactions?" + NOVEMBER).andExpect(status().isOk());
    } finally {
      searchProperties.setMaxAmountScan(original);
    }
    alice
        .get("/api/v1/transactions/summary?from=2024-01-01&to=2026-11-30")
        .andExpect(status().isConflict());
  }

  @Test
  void it12OutroTitularNaoRecebeNenhumTotalAlheio() throws Exception {
    AuthTestClient bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);

    for (String query :
        new String[] {NOVEMBER, NOVEMBER + "&accountId=" + cashId, "categoryId=" + coffee}) {
      JsonNode body = totals(bob, query);
      assertThat(body.path("expenses").asString()).isEqualTo("0.00");
      assertThat(body.path("income").asString()).isEqualTo("0.00");
      assertThat(body.path("countedCount").asInt()).isZero();
      assertThat(body.path("excluded")).isEmpty();
    }
  }

  @Test
  void it3ParcelasContamUmaPorMesComNotaNasPosteriores() throws Exception {
    String[][] months = {
      {"2026-11-01", "2026-11-30"}, {"2026-12-01", "2026-12-31"}, {"2027-01-01", "2027-01-31"}
    };
    for (int index = 0; index < months.length; index++) {
      JsonNode body =
          totals(
              alice,
              "categoryId=" + market + "&from=" + months[index][0] + "&to=" + months[index][1]);
      assertThat(body.path("expenses").asString()).isEqualTo("100.00");
      if (index == 0) {
        assertThat(body.path("carriedInstallments").isNull()).isTrue();
      } else {
        assertThat(body.path("carriedInstallments").path("count").asInt()).isEqualTo(1);
        assertThat(body.path("carriedInstallments").path("amount").asString()).isEqualTo("100.00");
      }
    }
  }

  @Test
  void it4SaidasIguaisAoDashboardEAoOrcamento() throws Exception {
    String expenses = totals(alice, NOVEMBER).path("expenses").asString();
    assertThat(expenses).isEqualTo("131.00");
    assertThat(dashboard(NOVEMBER)).isEqualTo(expenses);

    JsonNode categories = json(alice, "/api/v1/dashboard/categories?period=MONTH&" + NOVEMBER);
    JsonNode budget = budgetMonth(alice, "2026-11");
    for (String category : new String[] {coffee, market}) {
      String filtered =
          totals(alice, "categoryId=" + category + "&" + NOVEMBER).path("expenses").asString();
      String inDashboard = null;
      for (JsonNode item : categories) {
        if (category.equals(item.path("categoryId").asString())) {
          inDashboard = item.path("amount").asString();
        }
      }
      assertThat(filtered).isEqualTo(inDashboard);
      assertThat(budgetCategory(budget, category).path("spent").asString()).isEqualTo(filtered);
    }
  }

  @Test
  void it5E6PagamentoContaNaContaPagadoraENuncaNoCartao() throws Exception {
    JsonNode bank = totals(alice, "accountId=" + cashId + "&" + NOVEMBER);
    assertThat(bank.path("expenses").asString()).isEqualTo("131.00");
    assertThat(dashboard("accountId=" + cashId + "&" + NOVEMBER)).isEqualTo("131.00");

    JsonNode card = totals(alice, "accountId=" + cardId + "&" + NOVEMBER);
    assertThat(card.path("expenses").asString()).isEqualTo("122.00");
    assertThat(card.toString()).doesNotContain("INVOICE_PAYMENT");
  }

  @Test
  void it7SemContaComprasContamUmaVezEPagamentoFicaFora() throws Exception {
    JsonNode body = totals(alice, NOVEMBER);

    assertThat(body.path("expenses").asString()).isEqualTo("131.00");
    assertThat(excluded(body, "INVOICE_PAYMENT").path("count").asInt()).isEqualTo(1);
    assertThat(excluded(body, "INVOICE_PAYMENT").path("amount").asString()).isEqualTo("122.00");
    assertThat(budgetMonth(alice, "2026-11").path("general").path("spent").asString())
        .isEqualTo("131.00");
  }

  @Test
  void it8ListaDoMesSegueOVencimentoDaFatura() throws Exception {
    createTransaction(
        alice, "DEBIT", cardId, "7.00", "Café de dezembro", "2026-10-28", coffee, null);
    indexAll();

    for (String base : new String[] {"", "q=caf&"}) {
      JsonNode november =
          json(alice, "/api/v1/transactions?limit=100&accountId=" + cardId + "&" + base + NOVEMBER);
      assertThat(november.toString())
          .contains("\"postedOn\":\"2026-10-10\"", "\"postedOn\":\"2026-10-20\"")
          .doesNotContain("2026-10-28");
      for (JsonNode item : november.path("items")) {
        assertThat(item.path("invoiceDueDate").asString()).isEqualTo("2026-11-05");
      }
      assertThat(november.path("total").asInt()).isEqualTo(november.path("items").size());

      JsonNode december =
          json(
              alice,
              "/api/v1/transactions?accountId="
                  + cardId
                  + "&"
                  + base
                  + "from=2026-12-01&to=2026-12-31");
      assertThat(december.path("items")).hasSize(1);
      assertThat(december.path("items").get(0).path("postedOn").asString()).isEqualTo("2026-10-28");

      // Sem fatura, vale a data do lançamento; o cursor continua por postedOn.
      JsonNode first = json(alice, "/api/v1/transactions?limit=2&" + base + NOVEMBER);
      JsonNode second =
          json(
              alice,
              "/api/v1/transactions?limit=100&"
                  + base
                  + NOVEMBER
                  + "&cursor="
                  + first.path("nextCursor").asString());
      assertThat(first.path("items").size() + second.path("items").size())
          .isEqualTo(first.path("total").asInt());
    }
  }

  @Test
  void selecaoDeTodoOFiltroUsaOMesmoRecorteDaLista() throws Exception {
    createTransaction(
        alice, "DEBIT", cardId, "7.00", "Café de dezembro", "2026-10-28", coffee, null);

    // O banco carimba a criação do lote com a hora real; o prazo do preview precisa vir depois.
    ClockConfig.CLOCK.setDay("2099-01-01");
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.login(ALICE, PASSWORD);

    JsonNode preview =
        json(
            alice
                .post(
                    "/api/v1/transactions/category-batches/preview",
                    Map.of(
                        "mode", "ALL_FILTER",
                        "categoryId", market,
                        "accountId", cardId,
                        "from", "2026-12-01",
                        "to", "2026-12-31"))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());

    assertThat(preview.path("candidateCount").asInt()).isEqualTo(1);
  }

  @Test
  void it9SerieTemDozeMesesEOMesFinalIgualAoPeriodo() throws Exception {
    JsonNode months = totals(alice, "q=caf&to=2026-11-30").path("months");

    assertThat(months).hasSize(12);
    assertThat(months.get(0).path("month").asString()).isEqualTo("2025-12");
    assertThat(months.get(10).path("month").asString()).isEqualTo("2026-10");
    assertThat(months.get(10).path("expenses").asString()).isEqualTo("0.00");
    assertThat(months.get(11).path("month").asString()).isEqualTo("2026-11");
    assertThat(months.get(11).path("expenses").asString())
        .isEqualTo(totals(alice, "q=caf&" + NOVEMBER).path("expenses").asString());

    JsonNode installments =
        totals(alice, "categoryId=" + market + "&from=2027-01-01&to=2027-01-31").path("months");
    for (int index = 9; index < 12; index++) {
      assertThat(installments.get(index).path("expenses").asString()).isEqualTo("100.00");
    }
  }

  @Test
  void it10SemPeriodoCobreOsUltimosDozeMeses() throws Exception {
    JsonNode body = totals(alice, "q=caf");

    assertThat(body.path("scope").asString()).isEqualTo("LAST_12_MONTHS");
    assertThat(body.path("from").asString()).isEqualTo("2025-12-01");
    assertThat(body.path("to").asString()).isEqualTo("2026-11-22");
    assertThat(body.path("expenses").asString()).isEqualTo("31.00");
  }

  private String dashboard(String query) throws Exception {
    return json(alice, "/api/v1/dashboard/summary?period=MONTH&" + query)
        .path("expenses")
        .asString();
  }

  @Test
  void marcaDeAnaliseRecortaTotaisESerieEFiltraALista() throws Exception {
    alice
        .patch("/api/v1/transactions/" + coffee12, Map.of("excludedFromAnalysis", true))
        .andExpect(status().isOk());

    JsonNode body = totals(alice, "q=caf&" + NOVEMBER);
    // 12 + 15 − 5 no cartão + 9 na conta; a compra de 12 ignorada deixa 15 − 5 + 9 = 19.
    assertThat(body.path("expenses").asString()).isEqualTo("19.00");
    assertThat(excluded(body, "IGNORED_BY_USER").path("count").asInt()).isEqualTo(1);
    assertThat(excluded(body, "IGNORED_BY_USER").path("amount").isNull()).isTrue();

    JsonNode ignoredOnly = totals(alice, "q=caf&" + NOVEMBER + "&excludedFromAnalysis=true");
    assertThat(ignoredOnly.path("expenses").asString()).isEqualTo("0.00");
    assertThat(ignoredOnly.path("income").asString()).isEqualTo("0.00");
    assertThat(ignoredOnly.path("countedCount").asInt()).isZero();
    assertThat(excluded(ignoredOnly, "IGNORED_BY_USER").path("count").asInt()).isEqualTo(1);
    for (JsonNode month : ignoredOnly.path("months")) {
      assertThat(month.path("expenses").asString()).isEqualTo("0.00");
    }

    JsonNode includedOnly = totals(alice, "q=caf&" + NOVEMBER + "&excludedFromAnalysis=false");
    assertThat(includedOnly.path("excluded").toString()).doesNotContain("IGNORED_BY_USER");

    JsonNode page =
        json(alice, "/api/v1/transactions?q=caf&" + NOVEMBER + "&excludedFromAnalysis=true");
    assertThat(page.path("total").asInt()).isEqualTo(1);
    assertThat(page.path("items")).hasSize(1);
    assertThat(page.path("items").get(0).path("excludedFromAnalysis").asBoolean()).isTrue();

    JsonNode all = json(alice, "/api/v1/transactions?q=caf&" + NOVEMBER);
    assertThat(all.path("total").asInt()).isGreaterThanOrEqualTo(4);
  }

  private void indexAll() {
    for (int attempt = 0; attempt < 20; attempt++) {
      if (backfillService.runTick() == 0) {
        return;
      }
    }
    throw new IllegalStateException("backfill não convergiu");
  }

  private JsonNode totals(AuthTestClient client, String query) throws Exception {
    return json(client, "/api/v1/transactions/summary?" + query);
  }

  private static JsonNode excluded(JsonNode body, String reason) {
    for (JsonNode group : body.path("excluded")) {
      if (reason.equals(group.path("reason").asString())) {
        return group;
      }
    }
    throw new AssertionError("Motivo ausente: " + reason);
  }

  private String createAccount(String alias, String currency) throws Exception {
    return json(alice
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", "CASH",
                    "alias", alias,
                    "currency", currency,
                    "referenceBalance", "1000.00",
                    "referenceDate", "2026-09-01T12:00:00Z"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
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
    syncJobService.processNext("summary-it", "summary-it");
    for (JsonNode account : json(client, "/api/v1/accounts").path("items")) {
      if ("CREDIT".equals(account.path("type").asString())) {
        return account.path("id").asString();
      }
    }
    throw new AssertionError("Cartão ausente");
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

  private String invoiceDueOn(AuthTestClient client, String card, String dueDate) throws Exception {
    for (JsonNode invoice : json(client, "/api/v1/cards/" + card + "/invoices").path("items")) {
      if (dueDate.equals(invoice.path("dueDate").asString())) {
        return invoice.path("id").asString();
      }
    }
    throw new AssertionError("Fatura com vencimento " + dueDate + " ausente");
  }

  private JsonNode budgetMonth(AuthTestClient client, String month) throws Exception {
    return json(client, "/api/v1/budgets/months/" + month);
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
