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
import java.time.LocalDate;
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

/** Reconcilição diária de compras de cartão antigas que mudam de PENDING para POSTED. */
@AutoConfigureMockMvc
class CardPendingReconciliationIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.pendingcard";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-pendingcard";
  private static final String ITEM = "item-pendingcard";
  private static final String CARD = "acc-pendingcard";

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

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret-alice");
    PLUGGY.addItem(ITEM, "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        ITEM,
        new AccountFixture(
            CARD,
            "CREDIT",
            "CREDIT_CARD",
            "Cartão pendente",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-10-05",
                "balanceDueDate", "2026-10-15",
                "creditLimit", "2000.00")));
    PLUGGY.addTransaction(
        CARD,
        new TransactionFixture(
            "tx-old-pending",
            CARD,
            "Compra antiga pendente",
            "100.00",
            "2026-10-01",
            "PENDING",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-old-pending", Map.of("billForecastDate", "2026-10"));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
    alice.post("/api/v1/connections", Map.of("itemId", ITEM)).andExpect(status().isCreated());

    for (JsonNode account : accounts().path("items")) {
      if ("Cartão pendente".equals(account.path("alias").asString())) {
        cardId = account.path("id").asString();
      }
    }
    assertThat(cardId).isNotBlank();
  }

  @Test
  void sincronizacaoDiariaReleituraDeCartaoAntigoAindaPendente() throws Exception {
    assertThat(transaction().path("status").asString()).isEqualTo("PENDING");

    PLUGGY.updateTransactionStatus(CARD, "tx-old-pending", "POSTED");

    String connectionId = firstConnectionId();
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "pending-card");

    JsonNode transaction = transaction();
    assertThat(transaction.path("status").asString()).isEqualTo("POSTED");
    assertThat(invoiceTotal()).isEqualByComparingTo("100.00");
  }

  @Test
  void pagamentoPostadoSemParNaoQuitaFatura() throws Exception {
    purchase("tx-compra", "166.10", "2026-09-03");
    payment("tx-pag", "Pagamento recebido", "-6154.29", "2026-09-10", "POSTED");
    sync();

    assertThat(invoiceFor("2026-09-05").path("paymentsTotal").asString()).isEqualTo("0.00");
    assertThat(creditBalance()).isEqualTo("0.00");
  }

  @Test
  void pagamentoPostadoPareadoQuitaFatura() throws Exception {
    PLUGGY.addAccount(
        ITEM, new AccountFixture("acc-cc", "BANK", "CHECKING_ACCOUNT", "Conta", "1000.00", null));
    purchase("tx-compra", "275.49", "2026-09-03");
    payment("tx-pag", "Pagamento recebido", "-275.49", "2026-09-10", "POSTED");
    PLUGGY.addTransaction(
        "acc-cc",
        new TransactionFixture(
            "tx-debito",
            "acc-cc",
            "Pagamento de fatura cartao",
            "-275.49",
            "2026-09-10",
            "POSTED",
            null));
    sync();

    assertThat(invoiceFor("2026-09-05").path("status").asString()).isEqualTo("PAID");
  }

  @Test
  void pendenteHaMaisDe5DiasQuitaSemPar() throws Exception {
    LocalDate paidOn = LocalDate.now().minusDays(30);
    purchase("tx-compra", "372.66", paidOn.minusMonths(1).toString());
    payment("tx-pag", "PAGAMENTO-BOLETO BANCARIO", "-372.66", paidOn.toString(), "PENDING");
    sync();

    assertThat(paidInvoices()).isEqualTo(1);
  }

  @Test
  void pendenteRecenteSemParNaoQuita() throws Exception {
    LocalDate paidOn = LocalDate.now().minusDays(3);
    purchase("tx-compra", "372.66", paidOn.minusMonths(1).toString());
    payment("tx-pag", "PAGAMENTO-BOLETO BANCARIO", "-372.66", paidOn.toString(), "PENDING");
    sync();

    assertThat(paidInvoices()).isZero();
  }

  @Test
  void pendenteQueViraPostadoNaoDuplicaPagamento() throws Exception {
    LocalDate paidOn = LocalDate.now().minusDays(30);
    purchase("tx-compra", "372.66", paidOn.minusMonths(1).toString());
    payment("tx-pag", "PAGAMENTO-BOLETO BANCARIO", "-372.66", paidOn.toString(), "PENDING");
    sync();
    PLUGGY.updateTransactionStatus(CARD, "tx-pag", "POSTED");
    sync();

    int payments = 0;
    for (JsonNode invoice : invoices().path("items")) {
      payments += get("/api/v1/invoices/" + invoice.path("id").asString()).path("payments").size();
    }
    assertThat(payments).isEqualTo(1);
    assertThat(paidInvoices()).isEqualTo(1);
  }

  @Test
  void pagamentoAntecipadoQuitaCicloCorrente() throws Exception {
    nubankProfile();
    purchase("tx-c1", "65.00", "2026-03-20");
    purchase("tx-c2", "100.00", "2026-03-20");
    purchase("tx-c3", "90.00", "2026-04-01");
    purchase("tx-c4", "90.00", "2026-04-13");
    purchase("tx-c5", "28.60", "2026-05-14");
    pairedPayment("p1", "165.00", "2026-03-28");
    pairedPayment("p2", "90.00", "2026-04-05");
    pairedPayment("p3", "90.00", "2026-05-04");
    pairedPayment("p4", "28.60", "2026-05-16");
    sync();

    for (String closing : new String[] {"2026-04-12", "2026-05-12", "2026-06-12"}) {
      assertThat(invoiceFor(closing).path("status").asString()).as(closing).isEqualTo("PAID");
    }
    for (JsonNode invoice : invoices().path("items")) {
      if ("2026-03-12".equals(invoice.path("closingDate").asString())) {
        assertThat(invoice.path("paymentsTotal").asString()).isEqualTo("0.00");
      }
    }
  }

  @Test
  void pagamentoAposFechamentoQuitaFaturaAnterior() throws Exception {
    nubankProfile();
    purchase("tx-c6", "3.00", "2026-06-19");
    pairedPayment("p5", "3.00", "2026-07-16");
    sync();

    assertThat(invoiceFor("2026-07-12").path("status").asString()).isEqualTo("PAID");
  }

  @Test
  void pagamentoMaiorQueFaturaAnteriorGeraCredito() throws Exception {
    nubankProfile();
    purchase("tx-c7", "100.00", "2026-06-19");
    pairedPayment("p6", "150.00", "2026-07-16");
    sync();

    assertThat(invoiceFor("2026-07-12").path("status").asString()).isEqualTo("PAID");
    // O excedente abate a fatura seguinte (a da compra pendente do setUp), sem sumir.
    java.math.BigDecimal applied = java.math.BigDecimal.ZERO;
    for (JsonNode invoice : invoices().path("items")) {
      applied = applied.add(new java.math.BigDecimal(invoice.path("appliedCredit").asString()));
    }
    assertThat(applied).isEqualByComparingTo("50.00");
  }

  private void nubankProfile() throws Exception {
    PLUGGY.addAccount(
        ITEM, new AccountFixture("acc-cc", "BANK", "CHECKING_ACCOUNT", "Conta", "1000.00", null));
    alice
        .put("/api/v1/cards/" + cardId + "/profile", Map.of("closingDay", 12, "dueDay", 19))
        .andExpect(status().isOk());
  }

  private void pairedPayment(String id, String amount, String date) {
    payment(id, "Pagamento recebido", "-" + amount, date, "POSTED");
    PLUGGY.addTransaction(
        "acc-cc",
        new TransactionFixture(
            "deb-" + id, "acc-cc", "Pagamento de fatura", "-" + amount, date, "POSTED", null));
  }

  private void purchase(String id, String amount, String date) {
    PLUGGY.addTransaction(
        CARD, new TransactionFixture(id, CARD, "Compra " + id, amount, date, "POSTED", null));
  }

  private void payment(String id, String description, String amount, String date, String status) {
    PLUGGY.addTransaction(
        CARD,
        new TransactionFixture(id, CARD, description, amount, date, status, "Credit card payment"));
  }

  private void sync() throws Exception {
    alice
        .post("/api/v1/connections/" + firstConnectionId() + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "pending-card");
  }

  private JsonNode get(String url) throws Exception {
    return json(
        alice.get(url).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
  }

  private JsonNode invoices() throws Exception {
    return get("/api/v1/cards/" + cardId + "/invoices");
  }

  private JsonNode invoiceFor(String closingDate) throws Exception {
    for (JsonNode invoice : invoices().path("items")) {
      if (closingDate.equals(invoice.path("closingDate").asString())) {
        return invoice;
      }
    }
    throw new AssertionError("Fatura não encontrada: " + closingDate);
  }

  private long paidInvoices() throws Exception {
    long paid = 0;
    for (JsonNode invoice : invoices().path("items")) {
      if ("PAID".equals(invoice.path("status").asString())) {
        paid++;
      }
    }
    return paid;
  }

  private String creditBalance() throws Exception {
    return get("/api/v1/accounts/" + cardId).path("cardProfile").path("creditBalance").asString();
  }

  private JsonNode transaction() throws Exception {
    JsonNode transactions =
        json(
            alice
                .get("/api/v1/transactions?limit=100")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    for (JsonNode transaction : transactions.path("items")) {
      if ("tx-old-pending".equals(transaction.path("externalTransactionId").asString())) {
        return transaction;
      }
      if ("Compra antiga pendente".equals(transaction.path("description").asString())) {
        return transaction;
      }
    }
    throw new AssertionError("Transação não encontrada: " + transactions);
  }

  private java.math.BigDecimal invoiceTotal() throws Exception {
    JsonNode invoices =
        json(
            alice
                .get("/api/v1/cards/" + cardId + "/invoices")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    for (JsonNode invoice : invoices.path("items")) {
      if ("2026-09-06".equals(invoice.path("cycleStart").asString())) {
        return new java.math.BigDecimal(invoice.path("total").asString());
      }
    }
    return java.math.BigDecimal.ZERO;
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

  private String firstConnectionId() throws Exception {
    JsonNode connections =
        json(
            alice
                .get("/api/v1/connections")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    return connections.path("items").get(0).path("id").asString();
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}
