package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.connections.application.SyncJobService;
import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.invoices.application.CardPaymentEligibility;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PluggyStub.BillFixture;
import com.deltafinance.support.PluggyStub.BillPaymentFixture;
import com.deltafinance.support.PluggyStub.TransactionFixture;
import com.deltafinance.support.PostgresTestBase;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionStatus;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Conciliação com as Bills oficiais do provedor.
 *
 * <p>A fatura local continua sendo a fonte de verdade; a Bill apenas informa total, mínimo,
 * vencimento e pagamentos oficiais. A sincronização é idempotente e remove pagamentos que
 * desapareceram da Bill.
 */
@AutoConfigureMockMvc
class ProviderBillIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.providerbill";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-providerbill";
  private static final String ITEM = "item-providerbill";
  private static final String CARD = "acc-providerbill-card";

  @DynamicPropertySource
  static void pluggyProperties(DynamicPropertyRegistry registry) {
    registry.add("delta.pluggy.base-url", PLUGGY::baseUrl);
  }

  @AfterAll
  static void stopStub() {
    PLUGGY.stop();
  }

  @MockitoBean private CardPaymentEligibility cardPaymentEligibility;

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;
  @Autowired private PluggyRateLimiter rateLimiter;
  @Autowired private SyncJobService syncJobService;

  private AuthTestClient alice;
  private String cardId;
  private String officialCardId;
  private String partialCardId;

  @BeforeEach
  void setUp() throws Exception {
    // Estes cenários tratam das Bills; a elegibilidade é coberta em CardPendingReconciliationIT.
    when(cardPaymentEligibility.isEligible(any(), any()))
        .thenAnswer(
            call -> call.<Transaction>getArgument(1).getStatus() != TransactionStatus.PENDING);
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
            "Cartão conciliação",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-10-05",
                "balanceDueDate", "2026-10-15",
                "creditLimit", "2000.00")));
    PLUGGY.addBill(
        CARD, new BillFixture("bill-2026-09", "2026-09-05", "2026-09-15", "100.00", "10.00"));
    PLUGGY.addBill(
        CARD, new BillFixture("bill-2026-10", "2026-10-05", "2026-10-15", "0.00", "0.00"));
    PLUGGY.addAccount(
        ITEM,
        new AccountFixture(
            "acc-providerbill-official",
            "CREDIT",
            "CREDIT_CARD",
            "Cartão só Bill",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-08-05",
                "balanceDueDate", "2026-08-15",
                "creditLimit", "1000.00")));
    PLUGGY.addBill(
        "acc-providerbill-official",
        new BillFixture("official-2026-08", "2026-08-05", "2026-08-15", "50.00", "5.00"));
    PLUGGY.addBill(
        "acc-providerbill-official",
        new BillFixture("official-2026-09", "2026-09-05", "2026-09-15", "0.00", "0.00"));
    PLUGGY.addBillPayment(
        "acc-providerbill-official",
        "official-2026-09",
        new BillPaymentFixture("official-payment", "2026-09-10", "50.00", "PIX", "FULL_PAYMENT"));
    // Cartão com obrigação local de 300 e pagamento oficial parcial de 100 aplicável.
    PLUGGY.addAccount(
        ITEM,
        new AccountFixture(
            "acc-providerbill-partial",
            "CREDIT",
            "CREDIT_CARD",
            "Cartão Bill parcial",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-10-05",
                "balanceDueDate", "2026-10-15",
                "creditLimit", "2000.00")));
    PLUGGY.addBill(
        "acc-providerbill-partial",
        new BillFixture("partial-2026-09", "2026-09-05", "2026-09-15", "300.00", "30.00"));
    PLUGGY.addBill(
        "acc-providerbill-partial",
        new BillFixture("partial-2026-10", "2026-10-05", "2026-10-15", "0.00", "0.00"));
    PLUGGY.addBillPayment(
        "acc-providerbill-partial",
        "partial-2026-10",
        new BillPaymentFixture(
            "partial-payment", "2026-09-10", "100.00", "PIX", "PARTIAL_PAYMENT"));
    PLUGGY.addTransaction(
        "acc-providerbill-partial",
        new TransactionFixture(
            "tx-partial-purchase",
            "acc-providerbill-partial",
            "Compra Bill parcial",
            "300.00",
            "2026-09-03",
            "POSTED",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-partial-purchase", Map.of("billForecastDate", "2026-09"));
    PLUGGY.addTransaction(
        "acc-providerbill-official",
        new TransactionFixture(
            "tx-official-purchase",
            "acc-providerbill-official",
            "Compra só Bill",
            "50.00",
            "2026-07-10",
            "POSTED",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-official-purchase", Map.of("billForecastDate", "2026-08"));
    // Pela regra da Pluggy, os pagamentos da Bill seguinte quitam a Bill anterior.
    PLUGGY.addBillPayment(
        CARD,
        "bill-2026-10",
        new BillPaymentFixture("bill-payment-1", "2026-09-10", "112.50", "PIX", "FULL_PAYMENT"));
    PLUGGY.setBillFinanceCharges(
        CARD,
        "bill-2026-10",
        List.of(new PluggyStub.BillFinanceChargeFixture("charge-1", "IOF", "12.50")));

    PLUGGY.addTransaction(
        CARD,
        new TransactionFixture(
            "tx-provider-purchase",
            CARD,
            "Compra conciliada",
            "100.00",
            "2026-09-03",
            "POSTED",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-provider-purchase", Map.of("billForecastDate", "2026-09"));
    PLUGGY.addTransaction(
        CARD,
        new TransactionFixture(
            "tx-provider-payment",
            CARD,
            "Pagamento recebido",
            "-100.00",
            "2026-09-10",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-provider-payment", Map.of("billForecastDate", "2026-10"));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
    alice.post("/api/v1/connections", Map.of("itemId", ITEM)).andExpect(status().isCreated());

    for (JsonNode account : accounts().path("items")) {
      if ("Cartão conciliação".equals(account.path("alias").asString())) {
        cardId = account.path("id").asString();
      }
      if ("Cartão só Bill".equals(account.path("alias").asString())) {
        officialCardId = account.path("id").asString();
      }
      if ("Cartão Bill parcial".equals(account.path("alias").asString())) {
        partialCardId = account.path("id").asString();
      }
    }
    assertThat(cardId).isNotBlank();
    assertThat(officialCardId).isNotBlank();
    assertThat(partialCardId).isNotBlank();
  }

  @Test
  void conciliaTotalMinimoVencimentoEPagamentosOficiais() throws Exception {
    JsonNode invoice = invoiceForCycle("2026-08-06");
    assertThat(invoice.path("total").asString()).isEqualTo("100.00");
    assertThat(invoice.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(invoice.path("minimumPayment").asString()).isEqualTo("10.00");

    JsonNode bill = invoice.path("providerBill");
    assertThat(bill.isNull()).isFalse();
    assertThat(bill.path("closingDate").asString()).isEqualTo("2026-09-05");
    assertThat(bill.path("dueDate").asString()).isEqualTo("2026-09-15");
    assertThat(bill.path("total").asString()).isEqualTo("100.00");
    assertThat(bill.path("minimumPayment").asString()).isEqualTo("10.00");
    assertThat(bill.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(bill.path("financeCharges").asString()).isEqualTo("12.50");
    assertThat(bill.path("settled").asBoolean()).isTrue();
    assertThat(bill.path("totalDifference").asString()).isEqualTo("0.00");
    assertThat(bill.path("paymentsDifference").asString()).isEqualTo("0.00");
    assertThat(bill.path("reconciled").asBoolean()).isTrue();
    assertThat(bill.path("payments")).hasSize(1);
    assertThat(bill.path("payments").get(0).path("amount").asString()).isEqualTo("112.50");
    assertThat(bill.path("payments").get(0).path("paymentMode").asString()).isEqualTo("PIX");
  }

  @Test
  void centavoDeArredondamentoDaBillNaoViraCreditoNoCicloSeguinte() throws Exception {
    String card = "acc-providerbill-cent";
    PLUGGY.addAccount(
        ITEM,
        new AccountFixture(
            card,
            "CREDIT",
            "CREDIT_CARD",
            "Cartão centavo",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-10-05",
                "balanceDueDate", "2026-10-15",
                "creditLimit", "2000.00")));
    // A Bill (e o pagamento) ficam um centavo abaixo da soma das compras.
    PLUGGY.addBill(
        card, new BillFixture("cent-2026-09", "2026-09-05", "2026-09-15", "455.75", "45.00"));
    PLUGGY.addBill(
        card, new BillFixture("cent-2026-10", "2026-10-05", "2026-10-15", "0.00", "0.00"));
    PLUGGY.addBillPayment(
        card,
        "cent-2026-10",
        new BillPaymentFixture("cent-payment", "2026-09-10", "455.75", "PIX", "FULL_PAYMENT"));
    PLUGGY.addTransaction(
        card,
        new TransactionFixture(
            "tx-cent-purchase",
            card,
            "Compra fechada",
            "455.76",
            "2026-09-03",
            "POSTED",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-cent-purchase", Map.of("billForecastDate", "2026-09"));
    PLUGGY.addTransaction(
        card,
        new TransactionFixture(
            "tx-cent-next", card, "Compra aberta", "50.00", "2026-09-20", "POSTED", "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-cent-next", Map.of("billForecastDate", "2026-10"));
    sync("cent-1");
    sync("cent-2");

    String centCardId = null;
    for (JsonNode account : accounts().path("items")) {
      if ("Cartão centavo".equals(account.path("alias").asString())) {
        centCardId = account.path("id").asString();
      }
    }
    JsonNode closed = invoiceForCycle(centCardId, "2026-08-06");
    assertThat(closed.path("status").asString()).isEqualTo("PAID");
    assertThat(closed.path("outstanding").asString()).isEqualTo("0.00");
    JsonNode next = invoiceForCycle(centCardId, "2026-09-06");
    assertThat(next.path("appliedCredit").asString()).isEqualTo("0.00");
    assertThat(next.path("outstanding").asString()).isEqualTo("50.00");
    assertThat(cardCreditBalance(centCardId)).isEqualTo("0.00");
  }

  @Test
  void pagamentoOficialDaBillSeguinteQuitaFaturaSemPagamentoLocal() throws Exception {
    JsonNode invoice = invoiceForCycle(officialCardId, "2026-07-06");
    assertThat(invoice.path("total").asString()).isEqualTo("50.00");
    assertThat(invoice.path("paymentsTotal").asString()).isEqualTo("50.00");
    assertThat(invoice.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(invoice.path("status").asString()).isEqualTo("PAID");
    assertThat(invoice.path("providerBill").path("settled").asBoolean()).isTrue();
    // O lado Delta usa as liquidações confirmadas nos registros, não o Pago consolidado.
    assertThat(invoice.path("providerBill").path("localPayments").asString()).isEqualTo("0.00");
    assertThat(invoice.path("providerBill").path("paymentsTotal").asString()).isEqualTo("50.00");
    assertThat(invoice.path("providerBill").path("paymentsDifference").asString())
        .isEqualTo("-50.00");
    assertThat(invoice.path("providerBill").path("reconciled").asBoolean()).isFalse();
  }

  @Test
  void billComPagamentosEEncargosImpossiveisSoConsideraOsComprovados() throws Exception {
    // Limite 2000: uma Bill de 300 não recebe 15 mil em pagamentos nem cobra 9 mil de encargos.
    PLUGGY.addTransaction(
        "acc-providerbill-partial",
        new TransactionFixture(
            "tx-partial-payment",
            "acc-providerbill-partial",
            "Pagamento recebido",
            "-100.00",
            "2026-09-10",
            "POSTED",
            "Credit card payment"));
    for (int index = 1; index <= 3; index++) {
      PLUGGY.addBillPayment(
          "acc-providerbill-partial",
          "partial-2026-10",
          new BillPaymentFixture(
              "phantom-" + index, "2026-09-1" + index, "5000.00", "BANK_SLIP", "FULL_PAYMENT"));
    }
    PLUGGY.setBillFinanceCharges(
        "acc-providerbill-partial",
        "partial-2026-10",
        List.of(new PluggyStub.BillFinanceChargeFixture("phantom-charge", "OTHER", "9000.00")));
    alice
        .post("/api/v1/connections/" + firstConnectionId() + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "providerbill-phantom");

    JsonNode bill = invoiceForCycle(partialCardId, "2026-08-06").path("providerBill");
    assertThat(bill.path("payments")).hasSize(1);
    assertThat(bill.path("payments").get(0).path("amount").asString()).isEqualTo("100.00");
    assertThat(bill.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(bill.path("financeCharges").asString()).isEqualTo("0.00");
  }

  @Test
  void pagamentoOficialParcialMantemValoresPorFonte() throws Exception {
    JsonNode first = invoiceForCycle(partialCardId, "2026-08-06");
    assertThat(first.path("total").asString()).isEqualTo("300.00");
    assertThat(first.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(first.path("outstanding").asString()).isEqualTo("200.00");
    assertThat(first.path("providerBill").path("total").asString()).isEqualTo("300.00");
    assertThat(first.path("providerBill").path("localPayments").asString()).isEqualTo("0.00");
    assertThat(first.path("providerBill").path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(first.path("providerBill").path("totalDifference").asString()).isEqualTo("0.00");
    assertThat(first.path("providerBill").path("paymentsDifference").asString())
        .isEqualTo("-100.00");
    assertThat(first.path("providerBill").path("reconciled").asBoolean()).isFalse();

    String connectionId = firstConnectionId();
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "providerbill-partial");

    JsonNode replay = invoiceForCycle(partialCardId, "2026-08-06");
    assertThat(replay.path("total").asString()).isEqualTo("300.00");
    assertThat(replay.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(replay.path("outstanding").asString()).isEqualTo("200.00");
    assertThat(replay.path("providerBill").path("localPayments").asString()).isEqualTo("0.00");
    assertThat(replay.path("providerBill").path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(replay.path("providerBill").path("paymentsDifference").asString())
        .isEqualTo("-100.00");
  }

  @Test
  void ressincronizacaoAtualizaBillSemDuplicarPagamentos() throws Exception {
    assertThat(invoiceForCycle("2026-08-06").path("providerBill").path("total").asString())
        .isEqualTo("100.00");

    PLUGGY.setBills(
        CARD,
        List.of(
            new BillFixture("bill-2026-09", "2026-09-05", "2026-09-15", "90.00", "9.00"),
            new BillFixture("bill-2026-10", "2026-10-05", "2026-10-15", "0.00", "0.00")));
    PLUGGY.setBillPayments(CARD, "bill-2026-10", List.of());
    PLUGGY.setBillFinanceCharges(CARD, "bill-2026-10", List.of());

    String connectionId = firstConnectionId();
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "providerbill");

    JsonNode invoice = invoiceForCycle("2026-08-06");
    assertThat(invoice.path("total").asString()).isEqualTo("90.00");
    assertThat(invoice.path("totalSource").asString()).isEqualTo("PROVIDER_BILL");
    assertThat(invoice.path("providerBill").path("total").asString()).isEqualTo("90.00");
    assertThat(invoice.path("providerBill").path("totalDifference").asString()).isEqualTo("10.00");
    assertThat(invoice.path("providerBill").path("paymentsTotal").asString()).isEqualTo("0.00");
    assertThat(invoice.path("providerBill").path("payments")).isEmpty();
    assertThat(invoice.path("providerBill").path("reconciled").asBoolean()).isFalse();
    assertThat(invoice.path("minimumPayment").asString()).isEqualTo("9.00");
  }

  @Test
  void sequenciaDeBillDivergenteParcelaTardiaECreditoPreservaHistoria() throws Exception {
    String sequenceCard = "acc-providerbill-sequence";
    PLUGGY.addAccount(
        ITEM,
        new AccountFixture(
            sequenceCard,
            "CREDIT",
            "CREDIT_CARD",
            "Cartão sequência",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-10-05",
                "balanceDueDate", "2026-10-15",
                "creditLimit", "5000.00")));
    // Sem Bill no primeiro sync: o pagamento manual só é aceito enquanto a fatura é local.
    PLUGGY.setBills(sequenceCard, List.of());
    PLUGGY.addTransaction(
        sequenceCard,
        new TransactionFixture(
            "tx-sequence-purchase",
            sequenceCard,
            "Compra sequência",
            "300.00",
            "2026-09-03",
            "POSTED",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-sequence-purchase", Map.of("billForecastDate", "2026-09"));
    sync("providerbill-sequence-import");

    String sequenceCardId = accountIdByAlias("Cartão sequência");
    String invoiceId = invoiceForCycle(sequenceCardId, "2026-08-06").path("id").asString();
    String paymentAccount = createManualAccount("Conta sequência", "1000.00");

    // A liquidação de 340 quita a obrigação local de 300 e deixa 40 de crédito apurado.
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payments",
            Map.of("paymentAccountId", paymentAccount, "amount", "340.00", "paidOn", "2026-09-10"))
        .andExpect(status().isCreated());
    JsonNode paid = invoiceDetail(invoiceId);
    assertThat(paid.path("status").asString()).isEqualTo("PAID");
    assertThat(paid.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(paid.path("appliedCredit").asString()).isEqualTo("0.00");
    assertThat(cardCreditBalance(sequenceCardId)).isEqualTo("40.00");

    // A Bill posterior informa 320 e o pagamento oficial do mesmo evento. A maior obrigação
    // conhecida consome 20 do excedente, que deixa de ser crédito disponível.
    PLUGGY.setBills(
        sequenceCard,
        List.of(
            new BillFixture("sequence-2026-09", "2026-09-05", "2026-09-15", "320.00", "32.00"),
            new BillFixture("sequence-2026-10", "2026-10-05", "2026-10-15", "0.00", "0.00")));
    PLUGGY.setBillPayments(
        sequenceCard,
        "sequence-2026-10",
        List.of(
            new BillPaymentFixture(
                "sequence-payment", "2026-09-10", "340.00", "PIX", "FULL_PAYMENT")));
    sync("providerbill-sequence-bill");

    JsonNode divergent = invoiceDetail(invoiceId);
    assertThat(divergent.path("status").asString()).isEqualTo("PAID");
    assertThat(divergent.path("outstanding").asString()).isEqualTo("0.00");
    // O total exibido é o do banco; a divergência com as compras conhecidas segue em providerBill.
    assertThat(divergent.path("total").asString()).isEqualTo("320.00");
    assertThat(divergent.path("totalSource").asString()).isEqualTo("PROVIDER_BILL");
    assertThat(divergent.path("providerBill").path("total").asString()).isEqualTo("320.00");
    assertThat(divergent.path("providerBill").path("totalDifference").asString())
        .isEqualTo("-20.00");
    assertThat(divergent.path("providerBill").path("localPayments").asString()).isEqualTo("340.00");
    // O valor oficial aplicável é limitado ao total da Bill (320), embora o pagamento local
    // registre 340; a diferença positiva de 20 é exatamente o crédito apurado.
    assertThat(divergent.path("providerBill").path("paymentsTotal").asString()).isEqualTo("320.00");
    assertThat(divergent.path("providerBill").path("paymentsDifference").asString())
        .isEqualTo("20.00");
    assertThat(cardCreditBalance(sequenceCardId)).isEqualTo("20.00");
    // A divergência não cria ajuste silencioso: a fatura local continua em 300.
    assertThat(divergent.path("items")).hasSize(1);

    // A parcela tardia em 2x de 20 chega pelo provedor: a fatura com Bill não aceita item manual.
    // O crédito de 20 é aplicado no ciclo devido e o item aparece no detalhamento da Bill.
    PLUGGY.addTransaction(
        sequenceCard,
        new TransactionFixture(
            "tx-sequence-late",
            sequenceCard,
            "Compra tardia",
            "40.00",
            "2026-09-20",
            "POSTED",
            null));
    PLUGGY.setCreditCardMetadata("tx-sequence-late", Map.of("billForecastDate", "2026-10"));
    PLUGGY.setInstallments("tx-sequence-late", 2, 2);
    sync("providerbill-sequence-late");

    JsonNode dueCycle = invoiceForCycle(sequenceCardId, "2026-09-06");
    String dueCycleId = dueCycle.path("id").asString();
    // O total exibido é o da Bill (0.00); a parcela aparece no detalhamento e na divergência.
    assertThat(dueCycle.path("total").asString()).isEqualTo("0.00");
    assertThat(dueCycle.path("appliedCredit").asString()).isEqualTo("20.00");
    JsonNode dueItems = invoiceDetail(dueCycleId).path("items");
    assertThat(dueItems).hasSize(1);
    assertThat(dueItems.get(0).path("kind").asString()).isEqualTo("INSTALLMENT");
    assertThat(dueItems.get(0).path("totalInstallments").asInt()).isEqualTo(2);

    // Replay da janela preserva IDs, valores e o crédito aplicado uma única vez.
    sync("providerbill-sequence-replay");
    JsonNode replayedDue = invoiceForCycle(sequenceCardId, "2026-09-06");
    assertThat(replayedDue.path("id").asString()).isEqualTo(dueCycleId);
    assertThat(replayedDue.path("appliedCredit").asString()).isEqualTo("20.00");
    assertThat(replayedDue.path("total").asString()).isEqualTo("0.00");
    assertThat(invoiceDetail(dueCycleId).path("items")).hasSize(1);

    // Falha da próxima consulta de Bills: o histórico e a última Bill conhecida continuam legíveis.
    PLUGGY.failPath("/bills", 503, 10);
    alice
        .post("/api/v1/connections/" + firstConnectionId() + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "providerbill-sequence-failure");

    JsonNode fallback = invoiceDetail(invoiceId);
    assertThat(fallback.path("status").asString()).isEqualTo("PAID");
    assertThat(fallback.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(fallback.path("providerBill").path("total").asString()).isEqualTo("320.00");
    assertThat(fallback.path("providerBill").path("reconciled").asBoolean()).isFalse();
    assertThat(invoiceForCycle(sequenceCardId, "2026-09-06").path("appliedCredit").asString())
        .isEqualTo("20.00");
    assertThat(invoiceForCycle(sequenceCardId, "2026-09-06").path("total").asString())
        .isEqualTo("0.00");

    // A conexão segue saudável: o produto de cartões é que registra a leitura parcial das Bills.
    JsonNode failedCard = accountView(sequenceCardId);
    assertThat(failedCard.path("connectionStatus").asString()).isEqualTo("SYNCED");
    assertThat(failedCard.path("cardBillImportStatus").asString()).isEqualTo("PARTIAL");
    assertThat(failedCard.path("cardBillImportError").asString()).isEqualTo("BILL_READ_FAILED");
  }

  @Test
  void falhaDeLeituraDeBillDistingueErroVazioERecuperacaoComConexaoSaudavel() throws Exception {
    String failedBillsCard = "acc-providerbill-bills-failure";
    PLUGGY.addAccount(
        ITEM,
        new AccountFixture(
            failedBillsCard,
            "CREDIT",
            "CREDIT_CARD",
            "Cartão sem Bill lida",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-09-05",
                "balanceDueDate", "2026-09-15",
                "creditLimit", "1000.00")));
    PLUGGY.addTransaction(
        failedBillsCard,
        new TransactionFixture(
            "tx-bills-failure",
            failedBillsCard,
            "Compra local",
            "80.00",
            "2026-09-03",
            "POSTED",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-bills-failure", Map.of("billForecastDate", "2026-09"));

    // Primeira consulta oficial falha: não há Bill anterior, mas o detalhe não pode tratar o
    // silêncio como ausência legítima nem perder os valores locais.
    PLUGGY.failPath("/bills", 503, 10);
    sync("providerbill-bills-failure-first");

    String failedCardId = accountIdByAlias("Cartão sem Bill lida");
    JsonNode failedAccount = accountView(failedCardId);
    assertThat(failedAccount.path("connectionStatus").asString()).isEqualTo("SYNCED");
    assertThat(failedAccount.path("cardBillImportStatus").asString()).isEqualTo("PARTIAL");
    assertThat(failedAccount.path("cardBillImportError").asString()).isEqualTo("BILL_READ_FAILED");

    JsonNode failedInvoice = invoiceForCycle(failedCardId, "2026-08-06");
    assertThat(
            failedInvoice.path("providerBill").isMissingNode()
                || failedInvoice.path("providerBill").isNull())
        .isTrue();
    String failedInvoiceId = failedInvoice.path("id").asString();
    JsonNode failedDetail = invoiceDetail(failedInvoiceId);
    assertThat(failedDetail.path("total").asString()).isEqualTo("80.00");
    assertThat(failedDetail.path("outstanding").asString()).isEqualTo("80.00");
    assertThat(failedDetail.path("items")).hasSize(1);

    // Leitura vazia bem-sucedida: mesma ausência de Bill, mas o estado do produto é sucesso.
    PLUGGY.failPath("/bills", 200, 0);
    rateLimiter.reset();
    PLUGGY.setBills(failedBillsCard, List.of());
    sync("providerbill-bills-empty");

    JsonNode emptyAccount = accountView(failedCardId);
    assertThat(emptyAccount.path("cardBillImportStatus").asString()).isEqualTo("IMPORTED");
    assertThat(emptyAccount.path("cardBillImportError").isNull()).isTrue();
    JsonNode emptyDetail = invoiceDetail(failedInvoiceId);
    assertThat(emptyDetail.path("total").asString()).isEqualTo("80.00");
    assertThat(emptyDetail.path("outstanding").asString()).isEqualTo("80.00");
    assertThat(emptyDetail.path("items")).hasSize(1);

    // Recuperação: a Bill passa a existir e o estado do produto volta ao sucesso.
    rateLimiter.reset();
    PLUGGY.setBills(
        failedBillsCard,
        List.of(new BillFixture("failure-2026-09", "2026-09-05", "2026-09-15", "80.00", "8.00")));
    sync("providerbill-bills-recovered");

    JsonNode recoveredAccount = accountView(failedCardId);
    assertThat(recoveredAccount.path("cardBillImportStatus").asString()).isEqualTo("IMPORTED");
    assertThat(recoveredAccount.path("cardBillImportError").isNull()).isTrue();
    JsonNode recoveredDetail = invoiceDetail(failedInvoiceId);
    assertThat(recoveredDetail.path("providerBill").path("total").asString()).isEqualTo("80.00");
    assertThat(recoveredDetail.path("outstanding").asString()).isEqualTo("80.00");
  }

  @Test
  void parcelaTardiaDoProvedorEmCicloQuitadoPreservaFaturaEHistorico() throws Exception {
    String lateCard = "acc-providerbill-late";
    PLUGGY.addAccount(
        ITEM,
        new AccountFixture(
            lateCard,
            "CREDIT",
            "CREDIT_CARD",
            "Cartão parcela tardia",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-10-05",
                "balanceDueDate", "2026-10-15",
                "creditLimit", "5000.00")));
    // Sem Bill no primeiro sync: o pagamento manual só é aceito enquanto a fatura é local.
    PLUGGY.setBills(lateCard, List.of());
    PLUGGY.addTransaction(
        lateCard,
        new TransactionFixture(
            "tx-late-initial-purchase",
            lateCard,
            "Compra inicial",
            "300.00",
            "2026-09-03",
            "POSTED",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-late-initial-purchase", Map.of("billForecastDate", "2026-09"));
    sync("providerbill-late-import");

    String lateCardId = accountIdByAlias("Cartão parcela tardia");
    String invoiceId = invoiceForCycle(lateCardId, "2026-08-06").path("id").asString();
    String paymentAccount = createManualAccount("Conta parcela tardia", "1000.00");
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payments",
            Map.of("paymentAccountId", paymentAccount, "amount", "340.00", "paidOn", "2026-09-10"))
        .andExpect(status().isCreated());
    assertThat(invoiceDetail(invoiceId).path("status").asString()).isEqualTo("PAID");
    assertThat(cardCreditBalance(lateCardId)).isEqualTo("40.00");

    // A Bill posterior de 320 consome 20 do excedente; restam 20 de crédito.
    PLUGGY.setBills(
        lateCard,
        List.of(
            new BillFixture("late-2026-09", "2026-09-05", "2026-09-15", "320.00", "32.00"),
            new BillFixture("late-2026-10", "2026-10-05", "2026-10-15", "0.00", "0.00")));
    PLUGGY.setBillPayments(
        lateCard,
        "late-2026-10",
        List.of(
            new BillPaymentFixture("late-payment", "2026-09-10", "340.00", "PIX", "FULL_PAYMENT")));
    sync("providerbill-late-bill");
    assertThat(cardCreditBalance(lateCardId)).isEqualTo("20.00");

    // A parcela tardia chega pelo provedor referindo o ciclo já quitado. A compra precisa
    // permanecer fora da fatura paga e ser alocada no próximo ciclo aberto, com crédito uma vez.
    PLUGGY.addTransaction(
        lateCard,
        new TransactionFixture(
            "tx-late-installment",
            lateCard,
            "Compra tardia",
            "40.00",
            "2026-08-20",
            "POSTED",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-late-installment", Map.of("billForecastDate", "2026-09"));
    PLUGGY.setInstallments("tx-late-installment", 2, 2);
    sync("providerbill-late-installment");

    JsonNode paid = invoiceDetail(invoiceId);
    assertThat(paid.path("status").asString()).isEqualTo("PAID");
    assertThat(paid.path("total").asString()).isEqualTo("320.00");
    assertThat(paid.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(paid.path("items")).hasSize(1);
    assertThat(paid.path("items").get(0).path("description").asString())
        .isEqualTo("Compra inicial");
    String paidItemId = paid.path("items").get(0).path("id").asString();

    JsonNode dueCycle = invoiceForCycle(lateCardId, "2026-09-06");
    String dueCycleId = dueCycle.path("id").asString();
    JsonNode dueDetail = invoiceDetail(dueCycleId);
    // A Bill do ciclo informa 0.00: o total exibido é o do banco e a divergência fica explícita.
    assertThat(dueDetail.path("total").asString()).isEqualTo("0.00");
    assertThat(dueDetail.path("providerBill").path("totalDifference").asString())
        .isEqualTo("40.00");
    assertThat(dueDetail.path("appliedCredit").asString()).isEqualTo("20.00");
    assertThat(dueDetail.path("outstanding").asString()).isEqualTo("20.00");
    assertThat(dueDetail.path("items")).hasSize(1);
    JsonNode lateItem = dueDetail.path("items").get(0);
    assertThat(lateItem.path("description").asString()).isEqualTo("Compra tardia");
    assertThat(lateItem.path("kind").asString()).isEqualTo("INSTALLMENT");
    assertThat(lateItem.path("installmentNumber").asInt()).isEqualTo(2);
    assertThat(lateItem.path("totalInstallments").asInt()).isEqualTo(2);
    assertThat(lateItem.path("transactionId").asString()).isNotBlank();
    String lateItemId = lateItem.path("id").asString();

    // Replay com a mesma evidência externa preserva identidades e não reaplica o crédito.
    sync("providerbill-late-replay");
    JsonNode replayPaid = invoiceDetail(invoiceId);
    assertThat(replayPaid.path("status").asString()).isEqualTo("PAID");
    assertThat(replayPaid.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(replayPaid.path("items")).hasSize(1);
    assertThat(replayPaid.path("items").get(0).path("id").asString()).isEqualTo(paidItemId);
    JsonNode replayDue = invoiceDetail(dueCycleId);
    assertThat(replayDue.path("items")).hasSize(1);
    assertThat(replayDue.path("items").get(0).path("id").asString()).isEqualTo(lateItemId);
    assertThat(replayDue.path("appliedCredit").asString()).isEqualTo("20.00");
    assertThat(replayDue.path("outstanding").asString()).isEqualTo("20.00");
    assertThat(cardCreditBalance(lateCardId)).isEqualTo("0.00");

    // Com informação do banco, o total exibido é o da Bill; a soma dos itens aparece na
    // divergência de cada fatura, nunca como total paralelo.
    assertThat(replayPaid.path("total").asString())
        .isEqualTo(replayPaid.path("providerBill").path("total").asString());
    assertThat(replayDue.path("total").asString())
        .isEqualTo(replayDue.path("providerBill").path("total").asString());
  }

  @Test
  void pagamentoIntegralNaPropriaBillNaoQuitaOCicloAnteriorEBillOrfaEntraNoHistorico()
      throws Exception {
    String sicoobCard = "acc-providerbill-sicoob";
    PLUGGY.addAccount(
        ITEM,
        new AccountFixture(
            sicoobCard,
            "CREDIT",
            "CREDIT_CARD",
            "Cartão Sicoob sintético",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-11-03",
                "balanceDueDate", "2026-11-11",
                "creditLimit", "5000.00")));
    PLUGGY.addBill(
        sicoobCard,
        new BillFixture("sicoob-2026-10", "2026-10-01", "2026-10-11", "166.10", "16.61"));
    PLUGGY.addBill(
        sicoobCard, new BillFixture("sicoob-2026-11", "2026-11-03", "2026-11-11", "57.42", "5.74"));
    PLUGGY.addBillPayment(
        sicoobCard,
        "sicoob-2026-10",
        new BillPaymentFixture("sicoob-payment-10", "2026-10-05", "166.10", "PIX", "FULL_PAYMENT"));
    PLUGGY.addBillPayment(
        sicoobCard,
        "sicoob-2026-11",
        new BillPaymentFixture("sicoob-payment-11", "2026-11-11", "57.42", "PIX", "FULL_PAYMENT"));
    PLUGGY.addTransaction(
        sicoobCard,
        new TransactionFixture(
            "tx-sicoob-october",
            sicoobCard,
            "Compra de outubro",
            "166.10",
            "2026-09-10",
            "POSTED",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-sicoob-october", Map.of("billForecastDate", "2026-10"));
    sync("providerbill-sicoob-first");

    String cardId = accountIdByAlias("Cartão Sicoob sintético");
    // A fatura segue a Bill (fechamento 01/10): sem Bill anterior, o início é um mês antes.
    JsonNode october = invoiceForCycle(cardId, "2026-09-02");
    assertThat(october.path("total").asString()).isEqualTo("166.10");
    assertThat(october.path("paymentsTotal").asString()).isEqualTo("166.10");
    assertThat(october.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(october.path("status").asString()).isEqualTo("PAID");
    assertThat(october.path("providerBill").path("attributionState").asString())
        .isEqualTo("SAME_CYCLE");
    assertThat(october.path("providerBill").path("settled").asBoolean()).isTrue();

    // Novembro não tem fatura local, mas entra no histórico com total oficial e detalhamento
    // incompleto. Nenhuma compra é inventada.
    JsonNode invoices =
        json(
            alice
                .get("/api/v1/cards/" + cardId + "/invoices")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    JsonNode november = null;
    for (JsonNode invoice : invoices.path("items")) {
      if ("2026-11-03".equals(invoice.path("closingDate").asString())) {
        november =
            json(
                alice
                    .get("/api/v1/invoices/" + invoice.path("id").asString())
                    .andExpect(status().isOk())
                    .andReturn()
                    .getResponse()
                    .getContentAsString());
      }
    }
    assertThat(november).isNotNull();
    assertThat(november.path("officialOnly").asBoolean()).isTrue();
    assertThat(november.path("total").asString()).isEqualTo("57.42");
    assertThat(november.path("source").asString()).isEqualTo("PROVIDER_BILL");
    assertThat(november.path("providerBill").path("localDetailComplete").asBoolean()).isFalse();
    assertThat(november.path("providerBill").path("attributionState").asString())
        .isEqualTo("SAME_CYCLE");
    assertThat(november.path("outstanding").asString()).isEqualTo("0.00");

    JsonNode novemberDetail = invoiceDetail(november.path("id").asString());
    assertThat(novemberDetail.path("items")).isEmpty();
    assertThat(novemberDetail.path("officialOnly").asBoolean()).isTrue();

    // Reimportar em qualquer ordem completa o recálculo idempotente.
    sync("providerbill-sicoob-replay");
    assertThat(invoiceForCycle(cardId, "2026-09-02").path("paymentsTotal").asString())
        .isEqualTo("166.10");
    assertThat(invoiceForCycle(cardId, "2026-09-02").path("outstanding").asString())
        .isEqualTo("0.00");
  }

  private JsonNode invoiceDetail(String invoiceId) throws Exception {
    return json(
        alice
            .get("/api/v1/invoices/" + invoiceId)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private String accountIdByAlias(String alias) throws Exception {
    for (JsonNode account : accounts().path("items")) {
      if (alias.equals(account.path("alias").asString())) {
        return account.path("id").asString();
      }
    }
    throw new AssertionError("Conta não encontrada: " + alias);
  }

  private String createManualAccount(String alias, String referenceBalance) throws Exception {
    return json(alice
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", "CASH",
                    "alias", alias,
                    "referenceBalance", referenceBalance,
                    "referenceDate", "2026-09-01T12:00:00Z",
                    "currency", "BRL"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private String createCardTransaction(
      String cardAccountId, String amount, String postedOn, String description) throws Exception {
    Map<String, Object> request = new java.util.LinkedHashMap<>();
    request.put("accountId", cardAccountId);
    request.put("type", "DEBIT");
    request.put("postedOn", postedOn);
    request.put("amount", amount);
    request.put("description", description);
    return json(alice
            .post("/api/v1/transactions", request)
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private void createInstallmentPlan(
      String invoiceId, String transactionId, String description, String amount, String occurredOn)
      throws Exception {
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/items",
            Map.of(
                "kind",
                "INSTALLMENT",
                "reportingEffect",
                "NONE",
                "description",
                description,
                "amount",
                amount,
                "occurredOn",
                occurredOn,
                "transactionId",
                transactionId,
                "installmentNumber",
                1,
                "totalInstallments",
                2))
        .andExpect(status().isCreated());
  }

  private String invoiceIdForTransaction(String cardAccountId, String transactionId)
      throws Exception {
    JsonNode transactions =
        json(
            alice
                .get("/api/v1/transactions?limit=100&accountId=" + cardAccountId)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    for (JsonNode transaction : transactions.path("items")) {
      if (transactionId.equals(transaction.path("id").asString())) {
        return transaction.path("invoiceId").asString();
      }
    }
    throw new AssertionError("Transação não encontrada: " + transactionId);
  }

  private String cardCreditBalance(String cardAccountId) throws Exception {
    for (JsonNode account : accounts().path("items")) {
      if (cardAccountId.equals(account.path("id").asString())) {
        return account.path("cardProfile").path("creditBalance").asString();
      }
    }
    throw new AssertionError("Cartão não encontrado: " + cardAccountId);
  }

  @Test
  void falhaDeLeituraDeBillFicaRestritaAoCartaAfetado() throws Exception {
    // O último cartão falha; os anteriores já concluíram a leitura sem herdar o resultado.
    PLUGGY.failBillRead("acc-providerbill-partial", 500, 1);
    sync("bills-one-card");

    JsonNode affected = accountView(partialCardId);
    assertThat(affected.path("cardBillImportStatus").asString()).isEqualTo("PARTIAL");
    assertThat(affected.path("cardBillImportError").asString()).isEqualTo("BILL_READ_FAILED");

    JsonNode healthy = accountView(cardId);
    assertThat(healthy.path("cardBillImportStatus").asString()).isEqualTo("IMPORTED");
    assertThat(healthy.path("cardBillImportError").isNull()).isTrue();

    JsonNode clean = accountView(officialCardId);
    assertThat(clean.path("cardBillImportStatus").asString()).isEqualTo("IMPORTED");
    assertThat(clean.path("cardBillImportError").isNull()).isTrue();
  }

  @Test
  void billEmOutraMoedaNaoComparaNemQuitaAFatura() throws Exception {
    String usdCard = "acc-providerbill-usd";
    PLUGGY.addAccount(
        ITEM,
        new AccountFixture(
            usdCard,
            "CREDIT",
            "CREDIT_CARD",
            "Cartão Bill dólar",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-10-05",
                "balanceDueDate", "2026-10-15",
                "creditLimit", "2000.00")));
    PLUGGY.addTransaction(
        usdCard,
        new TransactionFixture(
            "tx-usd-bill-purchase",
            usdCard,
            "Compra Bill dólar",
            "300.00",
            "2026-09-03",
            "POSTED",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-usd-bill-purchase", Map.of("billForecastDate", "2026-09"));
    PLUGGY.addBill(
        usdCard, new BillFixture("usd-bill", "2026-09-05", "2026-09-15", "300.00", "30.00", "USD"));
    sync("bill-usd");

    String usdCardId = findAccountIdByAlias(accounts(), "Cartão Bill dólar");
    assertThat(usdCardId).isNotBlank();

    JsonNode invoice = invoiceForCycle(usdCardId, "2026-08-06");
    assertThat(invoice.path("paymentsTotal").asString()).isEqualTo("0.00");
    assertThat(invoice.path("status").asString()).isNotEqualTo("PAID");
    JsonNode bill = invoice.path("providerBill");
    assertThat(bill.path("currency").asString()).isEqualTo("USD");
    assertThat(bill.path("comparable").asBoolean()).isFalse();
    assertThat(bill.path("settled").asBoolean()).isFalse();
    assertThat(bill.path("totalDifference").isNull()).isTrue();
    assertThat(bill.path("paymentsDifference").isNull()).isTrue();
  }

  @Test
  void billSemMoedaUsaAMoedaDoCartaoEPagamentoSemMoedaSegueABill() throws Exception {
    String usdCard = "acc-providerbill-usd-no-currency";
    PLUGGY.addAccount(
        ITEM,
        new AccountFixture(
            usdCard,
            "CREDIT",
            "CREDIT_CARD",
            "Cartão Bill sem moeda",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-10-05",
                "balanceDueDate", "2026-10-15",
                "creditLimit", "2000.00"),
            "USD"));
    PLUGGY.addBill(
        usdCard,
        new BillFixture(
            "usd-no-currency-2026-09", "2026-09-05", "2026-09-15", "300.00", "30.00", null));
    PLUGGY.addBill(
        usdCard,
        new BillFixture(
            "usd-no-currency-2026-10", "2026-10-05", "2026-10-15", "0.00", "0.00", null));
    PLUGGY.addBillPayment(
        usdCard,
        "usd-no-currency-2026-10",
        new BillPaymentFixture(
            "usd-no-currency-payment", "2026-09-10", "300.00", "PIX", "FULL_PAYMENT", null));
    PLUGGY.addTransaction(
        usdCard,
        new TransactionFixture(
            "tx-usd-no-currency",
            usdCard,
            "Compra sem moeda na Bill",
            "300.00",
            "2026-09-03",
            "POSTED",
            "Groceries",
            "USD",
            null));
    PLUGGY.setCreditCardMetadata("tx-usd-no-currency", Map.of("billForecastDate", "2026-09"));
    sync("bill-usd-no-currency");

    String cardId = findAccountIdByAlias(accounts(), "Cartão Bill sem moeda");
    JsonNode invoice = invoiceForCycle(cardId, "2026-08-06");
    JsonNode bill = invoice.path("providerBill");
    assertThat(bill.path("currency").asString()).isEqualTo("USD");
    assertThat(bill.path("comparable").asBoolean()).isTrue();
    assertThat(bill.path("total").asString()).isEqualTo("300.00");
    assertThat(bill.path("settled").asBoolean()).isTrue();
    assertThat(bill.path("paymentsTotal").asString()).isEqualTo("300.00");
    assertThat(bill.path("totalDifference").asString()).isEqualTo("0.00");
    assertThat(bill.path("ignoredPayments").asInt()).isZero();
    assertThat(bill.path("payments")).hasSize(1);
    assertThat(bill.path("payments").get(0).path("currency").asString()).isEqualTo("USD");
    assertThat(invoice.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(invoice.path("status").asString()).isEqualTo("PAID");
  }

  @Test
  void pagamentoOficialEmOutraMoedaNaoSomaNemQuitaAFatura() throws Exception {
    String mixedCard = "acc-providerbill-mixed-currency";
    PLUGGY.addAccount(
        ITEM,
        new AccountFixture(
            mixedCard,
            "CREDIT",
            "CREDIT_CARD",
            "Cartão Bill moeda mista",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-10-05",
                "balanceDueDate", "2026-10-15",
                "creditLimit", "2000.00")));
    PLUGGY.addBill(
        mixedCard,
        new BillFixture("mixed-2026-09", "2026-09-05", "2026-09-15", "300.00", "30.00", "BRL"));
    PLUGGY.addBill(
        mixedCard,
        new BillFixture("mixed-2026-10", "2026-10-05", "2026-10-15", "0.00", "0.00", "BRL"));
    PLUGGY.addBillPayment(
        mixedCard,
        "mixed-2026-10",
        new BillPaymentFixture(
            "mixed-payment", "2026-09-10", "300.00", "PIX", "FULL_PAYMENT", "USD"));
    PLUGGY.addTransaction(
        mixedCard,
        new TransactionFixture(
            "tx-mixed-bill-purchase",
            mixedCard,
            "Compra Bill moeda mista",
            "300.00",
            "2026-09-03",
            "POSTED",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-mixed-bill-purchase", Map.of("billForecastDate", "2026-09"));
    sync("bill-mixed-currency");

    String cardId = findAccountIdByAlias(accounts(), "Cartão Bill moeda mista");
    JsonNode invoice = invoiceForCycle(cardId, "2026-08-06");
    JsonNode bill = invoice.path("providerBill");
    assertThat(bill.path("currency").asString()).isEqualTo("BRL");
    assertThat(bill.path("comparable").asBoolean()).isTrue();
    assertThat(bill.path("settled").asBoolean()).isFalse();
    assertThat(bill.path("paymentsTotal").asString()).isEqualTo("0.00");
    assertThat(bill.path("totalDifference").asString()).isEqualTo("0.00");
    assertThat(bill.path("paymentsDifference").asString()).isEqualTo("0.00");
    assertThat(bill.path("ignoredPayments").asInt()).isEqualTo(1);
    assertThat(bill.path("payments")).hasSize(1);
    assertThat(bill.path("payments").get(0).path("currency").asString()).isEqualTo("USD");
    assertThat(invoice.path("total").asString()).isEqualTo("300.00");
    assertThat(invoice.path("outstanding").asString()).isEqualTo("300.00");
    assertThat(invoice.path("status").asString()).isNotEqualTo("PAID");
  }

  private String findAccountIdByAlias(JsonNode accounts, String alias) {
    for (JsonNode account : accounts.path("items")) {
      if (alias.equals(account.path("alias").asString())) {
        return account.path("id").asString();
      }
    }
    throw new AssertionError("Conta não encontrada: " + alias);
  }

  private void sync(String correlationId) throws Exception {
    alice
        .post("/api/v1/connections/" + firstConnectionId() + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", correlationId);
  }

  private JsonNode invoiceForCycle(String cycleStart) throws Exception {
    return invoiceForCycle(cardId, cycleStart);
  }

  private JsonNode invoiceForCycle(String cardAccountId, String cycleStart) throws Exception {
    JsonNode invoices =
        json(
            alice
                .get("/api/v1/cards/" + cardAccountId + "/invoices")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    for (JsonNode invoice : invoices.path("items")) {
      if (cycleStart.equals(invoice.path("cycleStart").asString())) {
        // A lista não carrega providerBill (ADR-0027); o detalhe sim.
        return json(
            alice
                .get("/api/v1/invoices/" + invoice.path("id").asString())
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
      }
    }
    throw new AssertionError("Fatura não encontrada para o ciclo " + cycleStart + ": " + invoices);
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

  private JsonNode accountView(String accountId) throws Exception {
    for (JsonNode account : accounts().path("items")) {
      if (accountId.equals(account.path("id").asString())) {
        return account;
      }
    }
    throw new AssertionError("Conta não encontrada: " + accountId);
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
