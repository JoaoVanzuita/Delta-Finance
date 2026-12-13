package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.connections.application.SyncJobService;
import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PluggyStub.BillFixture;
import com.deltafinance.support.PluggyStub.BillPaymentFixture;
import com.deltafinance.support.PluggyStub.TransactionFixture;
import com.deltafinance.support.PostgresTestBase;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Reconcilição diária de compras de cartão antigas que mudam de PENDING para POSTED. */
@AutoConfigureMockMvc
@Import(CardPendingReconciliationIT.FixedClock.class)
class CardPendingReconciliationIT extends PostgresTestBase {

  // As duas sincronizações dos estornos devem ocorrer antes do fechamento de 12/12.
  @TestConfiguration
  static class FixedClock {
    @Bean
    @Primary
    Clock fixedClock() {
      return Clock.fixed(Instant.parse("2026-12-01T12:00:00Z"), ZoneId.of("America/Sao_Paulo"));
    }
  }

  @Autowired private Clock clock;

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
  @Autowired private JdbcTemplate jdbcTemplate;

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
    LocalDate paidOn = clock.today().minusDays(30);
    purchase("tx-compra", "372.66", paidOn.minusMonths(1).toString());
    payment("tx-pag", "PAGAMENTO-BOLETO BANCARIO", "-372.66", paidOn.toString(), "PENDING");
    sync();

    assertThat(paidInvoices()).isEqualTo(1);
  }

  @Test
  void pendenteRecenteSemParNaoQuita() throws Exception {
    LocalDate paidOn = clock.today().minusDays(3);
    purchase("tx-compra", "372.66", paidOn.minusMonths(1).toString());
    payment("tx-pag", "PAGAMENTO-BOLETO BANCARIO", "-372.66", paidOn.toString(), "PENDING");
    sync();

    assertThat(paidInvoices()).isZero();
  }

  @Test
  void pendenteQueViraPostadoNaoDuplicaPagamento() throws Exception {
    LocalDate paidOn = clock.today().minusDays(30);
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

  @Test
  void pagamentoListadoAntesDasComprasQuitaFaturaAnterior() throws Exception {
    nubankProfile();
    // O provedor lista o pagamento antes da compra: a alocação não pode depender dessa ordem.
    purchase("tx-atual", "20.00", "2026-04-25");
    payment("tx-pag", "PAGAMENTO-BOLETO BANCARIO", "-90.00", "2026-04-20", "PENDING");
    purchase("tx-compra", "90.00", "2026-04-01");
    sync();

    assertThat(invoiceFor("2026-04-12").path("status").asString()).isEqualTo("PAID");
    assertThat(invoiceFor("2026-05-12").path("paymentsTotal").asString()).isEqualTo("0.00");
  }

  @Test
  void pixDeOutraContaNaoEmpataComPagamentoDeFatura() throws Exception {
    nubankProfile();
    PLUGGY.addAccount(
        ITEM, new AccountFixture("acc-pix", "BANK", "CHECKING_ACCOUNT", "Pix", "1000.00", null));
    purchase("tx-compra", "165.00", "2026-03-20");
    // Cadeia real: Pix para a conta, pagamento de fatura e crédito no cartão, todos de 165,00.
    PLUGGY.addTransaction(
        "acc-pix",
        new TransactionFixture(
            "tx-pix", "acc-pix", "Pix enviado Titular", "-165.00", "2026-03-28", "POSTED", null));
    pairedPayment("p1", "165.00", "2026-03-28");
    sync();

    assertThat(invoiceFor("2026-04-12").path("status").asString()).isEqualTo("PAID");
    assertThat(
            cardTransaction("Pagamento recebido", "2026-03-28")
                .path("excludedFromAnalysis")
                .asBoolean())
        .isFalse();
  }

  @Test
  void reservaDeCofrinhoNaoPagaCartao() throws Exception {
    nubankProfile();
    PLUGGY.addAccount(
        ITEM, new AccountFixture("acc-mp", "BANK", "CHECKING_ACCOUNT", "Mp", "9000.00", null));
    purchase("tx-compra", "50.00", "2026-11-03");
    PLUGGY.addTransaction(
        "acc-mp",
        new TransactionFixture(
            "tx-reserva",
            "acc-mp",
            "Dinheiro reservado Cofrinho Viagem",
            "-5000.00",
            "2026-11-18",
            "POSTED",
            null));
    payment("tx-falso", "Pagamento recebido", "-5000.00", "2026-11-18", "POSTED");
    sync();

    assertThat(invoiceFor("2026-11-12").path("paymentsTotal").asString()).isEqualTo("0.00");
    assertThat(
            cardTransaction("Pagamento recebido", "2026-11-18")
                .path("excludedFromAnalysis")
                .asBoolean())
        .isTrue();
  }

  @Test
  void rajadaImpossivelDePagamentosSemDebitoSaiDosLancamentos() throws Exception {
    nubankProfile();
    purchase("tx-compra", "50.00", "2026-11-03");
    // Limite 2000: três créditos sem débito que somam mais que o dobro do que o cartão comporta.
    phantomBurst();
    // Pagamentos legítimos: par com a conta, boleto sem par no mesmo mês e um antigo sem extrato.
    payment("tx-boleto", "PAGAMENTO-BOLETO BANCARIO", "-50.00", "2026-11-10", "POSTED");
    PLUGGY.addTransaction(
        "acc-cc",
        new TransactionFixture(
            "deb-boleto", "acc-cc", "Pagamento de fatura", "-50.00", "2026-11-10", "POSTED", null));
    payment("tx-sem-par", "PAGAMENTO-BOLETO BANCARIO", "-20.00", "2026-11-11", "POSTED");
    payment("tx-antigo", "Pagamento recebido", "-90.00", "2026-04-20", "POSTED");
    sync();
    sync();

    assertThat(cardAmounts("Pagamento recebido")).containsExactly("90.00");
    assertThat(cardAmounts("PAGAMENTO-BOLETO BANCARIO"))
        .containsExactlyInAnyOrder("50.00", "20.00");
    assertThat(invoiceFor("2026-11-12").path("paymentsTotal").asString()).isEqualTo("50.00");
  }

  @Test
  void pagamentosSemDebitoDentroDoQueOCartaoComportaContinuamVisiveis() throws Exception {
    nubankProfile();
    payment("tx-a", "Pagamento recebido", "-500.00", "2026-11-18", "POSTED");
    payment("tx-b", "Pagamento recebido", "-600.00", "2026-11-19", "POSTED");
    payment("tx-c", "Pagamento recebido", "-700.00", "2026-11-20", "POSTED");
    sync();

    assertThat(cardAmounts("Pagamento recebido"))
        .containsExactlyInAnyOrder("500.00", "600.00", "700.00");
  }

  @Test
  void pagamentoEditadoPeloTitularNaoSaiDosLancamentos() throws Exception {
    nubankProfile();
    payment("tx-editado", "Pagamento recebido", "-900.00", "2026-11-17", "POSTED");
    sync();
    alice
        .patch(
            "/api/v1/transactions/"
                + cardTransaction("Pagamento recebido", "2026-11-17").path("id").asString(),
            Map.of("notes", "conferido no banco"))
        .andExpect(status().isOk());

    phantomBurst();
    sync();

    assertThat(cardAmounts("Pagamento recebido")).containsExactly("900.00");
  }

  @Test
  void sugestaoDeParComPagamentoDescartadoNaoApareceParaRevisao() throws Exception {
    nubankProfile();
    payment("tx-fantasma-0", "Pagamento recebido", "-104.57", "2026-11-18", "POSTED");
    PLUGGY.addTransaction(
        "acc-cc",
        new TransactionFixture(
            "deb-0", "acc-cc", "Pagamento", "-104.80", "2026-11-17", "POSTED", null));
    sync();
    assertThat(get("/api/v1/internal-matches?status=PENDING").path("items")).hasSize(1);

    phantomBurst();
    sync();

    assertThat(get("/api/v1/internal-matches?status=PENDING").path("items")).isEmpty();
  }

  @Test
  void estornoPendenteAbateDaFaturaSemContarDuasVezesAoEfetivar() throws Exception {
    nubankProfile();
    purchase("tx-compra", "100.00", "2026-11-20");
    refund("tx-estorno", "-30.00", "2026-11-21", "PENDING");
    sync();

    assertThat(invoiceFor("2026-12-12").path("total").asString()).isEqualTo("70.00");

    PLUGGY.removeTransaction(CARD, "tx-estorno");
    refund("tx-estorno-efetivado", "-30.00", "2026-11-21", "POSTED");
    sync();

    assertThat(invoiceFor("2026-12-12").path("total").asString()).isEqualTo("70.00");
  }

  @Test
  void estornoPendenteJaImportadoSemItemEntraNaFaturaNaProximaSincronizacao() throws Exception {
    nubankProfile();
    purchase("tx-compra", "100.00", "2026-11-20");
    refund("tx-estorno", "-30.00", "2026-11-21", "PENDING");
    sync();
    // Estado gravado antes da correção: o estorno existe como lançamento, mas não compõe a fatura.
    jdbcTemplate.update("delete from invoice_item where kind = 'REFUND'");
    jdbcTemplate.update("update transaction set invoice_id = null where type = 'REFUND'");
    // O provedor não precisa reenviar a linha para a fatura se acertar.
    PLUGGY.setTransactions(CARD, java.util.List.of());
    sync();

    assertThat(invoiceFor("2026-12-12").path("total").asString()).isEqualTo("70.00");
  }

  @Test
  void pagamentoConfirmadoDepoisDaQuitacaoOficialFicaNaFaturaQuitada() throws Exception {
    nubankProfile();
    officiallyPaidBill();
    sync();

    assertThat(invoiceFor("2026-09-12").path("paymentsTotal").asString()).isEqualTo("50.00");
    assertThat(payments("2026-09-12")).isEqualTo(1);
    assertThat(payments("2026-12-12")).isZero();
    assertThat(creditBalance()).isEqualTo("0.00");
  }

  @Test
  void pagamentoGravadoEmCicloFuturoVoltaParaAFaturaQuitada() throws Exception {
    nubankProfile();
    officiallyPaidBill();
    sync();
    // Estado gravado antes da correção: o pagamento ficou num ciclo que nem existia na data dele.
    jdbcTemplate.update(
        "update invoice_payment set invoice_id = "
            + "(select id from invoice where closing_date = date '2026-12-12')");
    sync();

    assertThat(payments("2026-09-12")).isEqualTo(1);
    assertThat(payments("2026-12-12")).isZero();
    assertThat(invoiceFor("2026-12-12").path("paymentsTotal").asString()).isEqualTo("0.00");
    assertThat(cardTransaction("Pagamento recebido", "2026-09-15").path("invoiceId").asString())
        .isEqualTo(invoiceFor("2026-09-12").path("id").asString());
  }

  @Test
  void sobraEmCicloAnteriorAoHistoricoImportadoNaoViraCredito() throws Exception {
    // O histórico começa há 12 meses: o ciclo que abre antes disso está incompleto.
    LocalDate windowStart = clock.today().minusMonths(12);
    int closingDay = Math.min(28, windowStart.plusDays(10).getDayOfMonth());
    PLUGGY.addAccount(
        ITEM, new AccountFixture("acc-cc", "BANK", "CHECKING_ACCOUNT", "Conta", "1000.00", null));
    alice
        .put("/api/v1/cards/" + cardId + "/profile", Map.of("closingDay", closingDay, "dueDay", 5))
        .andExpect(status().isOk());
    purchase("tx-primeira", "100.00", windowStart.plusDays(2).toString());
    pairedPayment("p-primeira", "150.00", windowStart.plusDays(14).toString());
    // Já num ciclo coberto pelo histórico, a sobra continua sendo crédito.
    purchase("tx-depois", "100.00", windowStart.plusMonths(4).plusDays(2).toString());
    pairedPayment("p-depois", "130.00", windowStart.plusMonths(4).plusDays(14).toString());
    sync();

    java.math.BigDecimal applied = java.math.BigDecimal.ZERO;
    for (JsonNode invoice : invoices().path("items")) {
      applied = applied.add(new java.math.BigDecimal(invoice.path("appliedCredit").asString()));
    }
    applied = applied.add(new java.math.BigDecimal(creditBalance()));
    assertThat(applied).isEqualByComparingTo("30.00");
  }

  /** Bill de 50 que o banco já informa como paga, com o par do pagamento ainda por confirmar. */
  private void officiallyPaidBill() {
    PLUGGY.addBill(CARD, new BillFixture("bill-09", "2026-09-12", "2026-09-19", "50.00", "5.00"));
    PLUGGY.addBillPayment(
        CARD,
        "bill-09",
        new BillPaymentFixture("bill-09-pago", "2026-09-15", "50.00", "PIX", "FULL_PAYMENT"));
    purchase("tx-setembro", "50.00", "2026-09-01");
    PLUGGY.setCreditCardMetadata("tx-setembro", Map.of("billForecastDate", "2026-09"));
    purchase("tx-novembro", "10.00", "2026-11-20");
    pairedPayment("p-set", "50.00", "2026-09-15");
    PLUGGY.setCreditCardMetadata("p-set", Map.of("billForecastDate", "2026-10"));
  }

  private int payments(String closingDate) throws Exception {
    return get("/api/v1/invoices/" + invoiceFor(closingDate).path("id").asString())
        .path("payments")
        .size();
  }

  private void refund(String id, String amount, String date, String status) {
    PLUGGY.addTransaction(
        CARD, new TransactionFixture(id, CARD, "Estorno de compra", amount, date, status, null));
  }

  private void phantomBurst() {
    payment("tx-fantasma-1", "Pagamento recebido", "-3000.00", "2026-11-18", "POSTED");
    payment("tx-fantasma-2", "Pagamento recebido", "-2500.55", "2026-11-18", "POSTED");
    payment("tx-fantasma-3", "Pagamento recebido", "-0.02", "2026-11-18", "POSTED");
  }

  private java.util.List<String> cardAmounts(String description) throws Exception {
    java.util.List<String> amounts = new java.util.ArrayList<>();
    JsonNode items = get("/api/v1/transactions?limit=100&accountId=" + cardId).path("items");
    for (JsonNode transaction : items) {
      if (description.equals(transaction.path("description").asString())) {
        amounts.add(transaction.path("amount").asString());
      }
    }
    return amounts;
  }

  private JsonNode cardTransaction(String description, String postedOn) throws Exception {
    JsonNode items = get("/api/v1/transactions?limit=100&accountId=" + cardId).path("items");
    for (JsonNode transaction : items) {
      if (description.equals(transaction.path("description").asString())
          && postedOn.equals(transaction.path("postedOn").asString())) {
        return transaction;
      }
    }
    throw new AssertionError("Transação não encontrada: " + description + " " + postedOn);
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
