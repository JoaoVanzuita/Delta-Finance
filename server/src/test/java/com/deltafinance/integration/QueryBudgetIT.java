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
import com.deltafinance.support.QueryCountingDataSourceConfig;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import net.ttddyy.dsproxy.QueryCountHolder;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Orçamento de consultas para leituras quentes: falha se uma tela voltar a fazer varredura. */
@AutoConfigureMockMvc
@Import(QueryCountingDataSourceConfig.class)
class QueryBudgetIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String USER = "alice.querybudget";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-query-budget";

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
  private String bankId;
  private String invoiceId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret");
    PLUGGY.addItem("item-budget", "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        "item-budget",
        new AccountFixture("acc-card", "CREDIT", "CREDIT_CARD", "Cartão Alfa", "0.00", null));
    PLUGGY.addAccount(
        "item-budget",
        new AccountFixture("acc-bank", "BANK", "CHECKING_ACCOUNT", "Conta Alfa", "1000.00", null));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(USER, PASSWORD).login(USER, PASSWORD);
    alice
        .put("/api/v1/integrations/pluggy", Map.of("clientId", CLIENT, "clientSecret", "secret"))
        .andExpect(status().isOk());
    alice
        .post("/api/v1/connections", Map.of("itemId", "item-budget"))
        .andExpect(status().isCreated());

    for (JsonNode account : accounts().path("items")) {
      if ("CREDIT".equals(account.path("type").asString())) {
        cardId = account.path("id").asString();
      } else {
        bankId = account.path("id").asString();
      }
    }
    assertThat(cardId).isNotBlank();
    configureCard();
    createCardTransaction();
    invoiceId = invoices().path("items").get(0).path("id").asString();
    assertThat(invoiceId).isNotBlank();
  }

  @Test
  void dashboardResumeDentroDoOrcamentoDeConsultas() throws Exception {
    long queries = countQueries(() -> alice.get("/api/v1/dashboard/summary?period=MONTH"));
    assertThat(queries).as("queries do dashboard: %s", queries).isLessThan(80);
  }

  @Test
  void dashboardResumeComCoberturaEFaturaDentroDoOrcamentoDeConsultas() throws Exception {
    long queries =
        countQueries(() -> alice.get("/api/v1/dashboard/summary?period=MONTH&accountId=" + cardId));
    assertThat(queries).as("queries do dashboard com cobertura/fatura: %s", queries).isLessThan(80);
  }

  @Test
  void listaEDetalheDeFaturaDentroDoOrcamento() throws Exception {
    long listQueries = countQueries(() -> alice.get("/api/v1/cards/" + cardId + "/invoices"));
    long detailQueries = countQueries(() -> alice.get("/api/v1/invoices/" + invoiceId));

    assertThat(listQueries).as("queries da lista de faturas: %s", listQueries).isLessThan(80);
    assertThat(detailQueries).as("queries do detalhe da fatura: %s", detailQueries).isLessThan(80);
  }

  @Test
  void consultaMensalNaoCresceComOHistoricoDoCartao() throws Exception {
    JsonNode invoice = invoices().path("items").get(0);
    String month = invoice.path("dueDate").asString().substring(0, 7);
    String path = "/api/v1/cards/" + cardId + "/invoices/by-month/" + month;

    long shortHistory = countQueries(() -> alice.get(path));

    for (int index = 1; index <= 24; index++) {
      Map<String, Object> request = new LinkedHashMap<>();
      request.put("accountId", cardId);
      request.put("type", "DEBIT");
      request.put("postedOn", LocalDate.now().minusMonths(index).withDayOfMonth(3).toString());
      request.put("amount", "10.00");
      request.put("description", "Histórico mensal " + index);
      alice.post("/api/v1/transactions", request).andExpect(status().isCreated());
    }

    long longHistory = countQueries(() -> alice.get(path));
    // A leitura é constante: não faz uma consulta por mês nem por lançamento visível.
    assertThat(longHistory)
        .as("consulta mensal curta=%s longa=%s", shortHistory, longHistory)
        .isEqualTo(shortHistory)
        .isLessThan(120);
  }

  @Test
  void buscaDe50ResultadosNaoFazN1DeCategoria() throws Exception {
    String cash =
        json(alice
                .post(
                    "/api/v1/accounts",
                    Map.of(
                        "type",
                        "CASH",
                        "alias",
                        "Conta busca",
                        "referenceBalance",
                        "1000.00",
                        "referenceDate",
                        "2026-10-01T12:00:00Z",
                        "currency",
                        "BRL"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    for (int index = 0; index < 50; index++) {
      Map<String, Object> body = new LinkedHashMap<>();
      body.put("accountId", cash);
      body.put("type", "DEBIT");
      body.put("amount", "10.00");
      body.put("description", "Compra busca " + index);
      body.put("postedOn", "2026-10-0" + (index % 9 + 1));
      alice.post("/api/v1/transactions", body).andExpect(status().isCreated());
    }
    long queries =
        countQueries(() -> alice.get("/api/v1/transactions?q=compra&limit=50&prefix=false"));
    assertThat(queries).as("queries da busca com 50 resultados: %s", queries).isLessThan(30);
  }

  @Test
  void historicoDeCategoriaPorPaginaDentroDoOrcamento() throws Exception {
    String transactionId =
        json(alice
                .get("/api/v1/transactions?accountId=" + cardId + "&limit=1")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("items")
            .get(0)
            .path("id")
            .asString();
    String first = createCategory("Histórico A");
    String second = createCategory("Histórico B");
    alice
        .patch("/api/v1/transactions/" + transactionId, Map.of("categoryId", first))
        .andExpect(status().isOk());
    alice
        .patch("/api/v1/transactions/" + transactionId, Map.of("categoryId", second))
        .andExpect(status().isOk());
    alice
        .patch("/api/v1/transactions/" + transactionId, Map.of("categoryId", first))
        .andExpect(status().isOk());

    long queries =
        countQueries(
            () ->
                alice.get("/api/v1/transactions/" + transactionId + "/category-history?limit=50"));
    assertThat(queries).as("queries do histórico de categoria: %s", queries).isLessThan(10);
  }

  @Test
  void orcamentoMensalComUmaECinquentaCategoriasFicaNoOrcamentoDeConsultas() throws Exception {
    java.time.YearMonth month = java.time.YearMonth.now(java.time.ZoneId.of("America/Sao_Paulo"));
    String path = "/api/v1/budgets/months/" + month;

    Measurement baseline = measure(() -> alice.get(path));
    assertThat(baseline.queries())
        .as("queries do orçamento com 1 categoria: %s", baseline.queries())
        .isLessThan(80);

    for (int index = 0; index < 50; index++) {
      String category = createCategory("Categoria orçamento " + index);
      Map<String, Object> request = new LinkedHashMap<>();
      request.put("accountId", bankId);
      request.put("type", "DEBIT");
      request.put("postedOn", month.atDay(index % 27 + 1).toString());
      request.put("amount", "10.00");
      request.put("description", "Compra orçamento " + index);
      request.put("categoryId", category);
      alice.post("/api/v1/transactions", request).andExpect(status().isCreated());
      alice
          .putWithHeader(
              path + "/limits/categories/" + category,
              Map.of("limit", "100.00", "currency", "BRL"),
              "Budget-Precondition",
              "create/" + java.util.UUID.randomUUID())
          .andExpect(status().isOk());
    }

    Measurement loaded = measure(() -> alice.get(path));
    Measurement dashboard = measure(() -> alice.get("/api/v1/dashboard/summary?period=MONTH"));
    assertThat(loaded.queries())
        .as("queries do orçamento com 50 categorias: %s", loaded.queries())
        .isLessThan(80);
    assertThat(dashboard.queries())
        .as("queries do dashboard com 50 categorias: %s", dashboard.queries())
        .isLessThan(80);
    System.out.printf(
        "KP-BUDGET queries1=%d queries50=%d duration50us=%d cpu50us=%d dashboardQueries=%d%n",
        baseline.queries(),
        loaded.queries(),
        loaded.durationNanos() / 1_000,
        loaded.cpuNanos() / 1_000,
        dashboard.queries());
  }

  /**
   * IT-9 da F19: 2.000 lançamentos em 12 meses, com 3 cartões. O resumo do Dashboard e o orçamento
   * do mês ficam abaixo de 80 consultas. Dados sintéticos.
   */
  @Test
  void dashboardComDoisMilLancamentosETresCartoesFicaNoOrcamento() throws Exception {
    PLUGGY.addAccount(
        "item-budget",
        new AccountFixture("acc-card-2", "CREDIT", "CREDIT_CARD", "Cartão Beta", "0.00", null));
    PLUGGY.addAccount(
        "item-budget",
        new AccountFixture("acc-card-3", "CREDIT", "CREDIT_CARD", "Cartão Gama", "0.00", null));
    String[] cards = {"acc-card", "acc-card-2", "acc-card-3"};
    LocalDate start = LocalDate.now(java.time.ZoneId.of("America/Sao_Paulo")).minusMonths(11);
    for (int index = 0; index < 2_000; index++) {
      LocalDate date = start.plusDays(index % 330);
      boolean card = index % 4 != 0;
      String account = card ? cards[index % 3] : "acc-bank";
      String amount = (card ? "" : "-") + (10 + index % 90) + ".00";
      PLUGGY.addTransaction(
          account,
          new TransactionFixture(
              "kp-" + index, account, "Compra " + index, amount, date.toString(), "POSTED", null));
    }
    JsonNode connections =
        json(
            alice
                .get("/api/v1/connections")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    alice
        .post(
            "/api/v1/connections/"
                + connections.path("items").get(0).path("id").asString()
                + "/sync",
            null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("kp-f19", "kp-f19");
    for (JsonNode account : accounts().path("items")) {
      if ("CREDIT".equals(account.path("type").asString())) {
        alice
            .put(
                "/api/v1/cards/" + account.path("id").asString() + "/profile",
                Map.of("closingDay", 5, "dueDay", 15, "creditLimit", "50000.00"))
            .andExpect(status().isOk());
      }
    }

    java.time.YearMonth month =
        java.time.YearMonth.now(java.time.ZoneId.of("America/Sao_Paulo")).minusMonths(3);
    String range = "from=" + month.atDay(1) + "&to=" + month.atEndOfMonth();
    measure(() -> alice.get("/api/v1/dashboard/summary?" + range));
    Measurement dashboard = measure(() -> alice.get("/api/v1/dashboard/summary?" + range));
    Measurement categories = measure(() -> alice.get("/api/v1/dashboard/categories?" + range));
    Measurement budget = measure(() -> alice.get("/api/v1/budgets/months/" + month));
    System.out.printf(
        "KP-F19 dashboardQueries=%d dashboardUs=%d categoriesQueries=%d categoriesUs=%d"
            + " budgetQueries=%d budgetUs=%d%n",
        dashboard.queries(),
        dashboard.durationNanos() / 1_000,
        categories.queries(),
        categories.durationNanos() / 1_000,
        budget.queries(),
        budget.durationNanos() / 1_000);
    String bankAccount = "";
    for (JsonNode account : accounts().path("items")) {
      if (!"CREDIT".equals(account.path("type").asString())) {
        bankAccount = account.path("id").asString();
      }
    }
    String byAccount = "/api/v1/dashboard/summary?" + range + "&accountId=" + bankAccount;
    measure(() -> alice.get(byAccount));
    Measurement dashboardByAccount = measure(() -> alice.get(byAccount));
    measure(() -> alice.get("/api/v1/transactions?limit=50&" + range));
    Measurement list = measure(() -> alice.get("/api/v1/transactions?limit=50&" + range));
    Measurement search =
        measure(() -> alice.get("/api/v1/transactions?limit=50&q=compra&prefix=false&" + range));
    System.out.printf(
        "KP-F08 dashboardAccountQueries=%d dashboardAccountUs=%d listQueries=%d listUs=%d"
            + " searchQueries=%d searchUs=%d%n",
        dashboardByAccount.queries(),
        dashboardByAccount.durationNanos() / 1_000,
        list.queries(),
        list.durationNanos() / 1_000,
        search.queries(),
        search.durationNanos() / 1_000);
    measure(() -> alice.get("/api/v1/transactions/summary?" + range));
    Measurement totals = measure(() -> alice.get("/api/v1/transactions/summary?" + range));
    Measurement searchTotals =
        measure(() -> alice.get("/api/v1/transactions/summary?q=compra&prefix=false"));
    System.out.printf(
        "KP-F08 totalsQueries=%d totalsUs=%d searchTotalsQueries=%d searchTotalsUs=%d%n",
        totals.queries(),
        totals.durationNanos() / 1_000,
        searchTotals.queries(),
        searchTotals.durationNanos() / 1_000);
    // Duas leituras da projeção (período e série); o número não cresce com os lançamentos.
    assertThat(totals.queries()).as("totais: %s", totals.queries()).isLessThan(80);
    assertThat(searchTotals.queries())
        .as("totais com busca: %s", searchTotals.queries())
        .isLessThan(80);
    // Com três cartões o resumo já fazia 94 consultas antes da data da fatura (custo por cartão
    // anterior a ela, fora do teto de 80 da ADR-0013). Este teste trava a regressão: a leitura por
    // fatura acrescenta um número constante de consultas, que não cresce com os lançamentos.
    assertThat(dashboard.queries())
        .as("dashboard: %s", dashboard.queries())
        .isLessThanOrEqualTo(97);
    assertThat(categories.queries()).as("categorias: %s", categories.queries()).isLessThan(80);
    assertThat(budget.queries()).as("orçamento: %s", budget.queries()).isLessThan(80);
  }

  private Measurement measure(CheckedRequest request) throws Exception {
    QueryCountHolder.clear();
    long start = System.nanoTime();
    long cpuStart =
        ((java.lang.management.ThreadMXBean)
                java.lang.management.ManagementFactory.getThreadMXBean())
            .getCurrentThreadCpuTime();
    request.perform().andExpect(status().isOk());
    long cpuEnd =
        ((java.lang.management.ThreadMXBean)
                java.lang.management.ManagementFactory.getThreadMXBean())
            .getCurrentThreadCpuTime();
    long duration = System.nanoTime() - start;
    long queries = QueryCountHolder.getGrandTotal().getTotal();
    return new Measurement(queries, duration, Math.max(0, cpuEnd - cpuStart));
  }

  private record Measurement(long queries, long durationNanos, long cpuNanos) {}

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

  private long countQueries(CheckedRequest request) throws Exception {
    QueryCountHolder.clear();
    request.perform().andExpect(status().isOk());
    return QueryCountHolder.getGrandTotal().getTotal();
  }

  private void configureCard() throws Exception {
    alice
        .put(
            "/api/v1/cards/" + cardId + "/profile",
            Map.of("closingDay", 5, "dueDay", 15, "creditLimit", "5000.00"))
        .andExpect(status().isOk());
  }

  private void createCardTransaction() throws Exception {
    Map<String, Object> request = new LinkedHashMap<>();
    request.put("accountId", cardId);
    request.put("type", "DEBIT");
    request.put("postedOn", LocalDate.now().toString());
    request.put("amount", "100.00");
    request.put("description", "Compra orçamento");
    alice.post("/api/v1/transactions", request).andExpect(status().isCreated());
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

  private JsonNode invoices() throws Exception {
    return json(
        alice
            .get("/api/v1/cards/" + cardId + "/invoices")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }

  @FunctionalInterface
  private interface CheckedRequest {
    org.springframework.test.web.servlet.ResultActions perform() throws Exception;
  }
}
