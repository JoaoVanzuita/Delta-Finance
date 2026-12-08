package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.connections.application.SyncJobService;
import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PluggyStub.BillFixture;
import com.deltafinance.support.PluggyStub.BillPaymentFixture;
import com.deltafinance.support.PluggyStub.TransactionFixture;
import com.deltafinance.support.PostgresTestBase;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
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

/** Ciclos, itens, pagamentos, crédito e faturas sem duplicação de compras (T122). */
@AutoConfigureMockMvc
@org.springframework.context.annotation.Import(InvoiceIT.FixedClock.class)
class InvoiceIT extends PostgresTestBase {

  /**
   * Congela o calendário em 25/10/2026.
   *
   * <p>As datas das fixtures são fixas em outubro/2026; com o relógio real a fatura do ciclo já
   * estaria vencida e a janela diária deixaria de cobrir as compras, quebrando os cenários de
   * suspensão/reativação e de estorno. O fuso acompanha o padrão da aplicação.
   */
  @org.springframework.boot.test.context.TestConfiguration
  static class FixedClock {
    @org.springframework.context.annotation.Bean
    @org.springframework.context.annotation.Primary
    com.deltafinance.shared.time.Clock fixedClock() {
      return com.deltafinance.shared.time.Clock.fixed(
          java.time.Instant.parse("2026-10-25T12:00:00Z"),
          java.time.ZoneId.of("America/Sao_Paulo"));
    }
  }

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.faturas";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-faturas";

  @DynamicPropertySource
  static void pluggyProperties(DynamicPropertyRegistry registry) {
    registry.add("delta.pluggy.base-url", PLUGGY::baseUrl);
    // A remoção na origem usa a janela diária; mantenha as datas fixas do teste cobertas.
    registry.add("delta.sync.daily-window-days", () -> "30");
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
  private String cardId;
  private String bankId;
  private String usdBankId;
  private String connectionId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret-alice");
    PLUGGY.addItem("item-alice", "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        "item-alice",
        new AccountFixture("acc-bank", "BANK", "CHECKING_ACCOUNT", "Conta Alfa", "1000.00", null));
    PLUGGY.addAccount(
        "item-alice",
        new AccountFixture(
            "acc-bank-usd", "BANK", "CHECKING_ACCOUNT", "Conta Dólar", "100.00", null, "USD"));
    PLUGGY.addAccount(
        "item-alice",
        new AccountFixture("acc-card", "CREDIT", "CREDIT_CARD", "Cartão Alfa", "0.00", null));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
    alice
        .post("/api/v1/connections", Map.of("itemId", "item-alice"))
        .andExpect(status().isCreated());
    connectionId =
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

    for (JsonNode account : accounts().path("items")) {
      if ("CREDIT".equals(account.path("type").asString())) {
        cardId = account.path("id").asString();
      }
      if ("BANK".equals(account.path("type").asString())) {
        if ("Conta Dólar".equals(account.path("alias").asString())) {
          usdBankId = account.path("id").asString();
        } else {
          bankId = account.path("id").asString();
        }
      }
    }
    assertThat(usdBankId).isNotBlank();
    configureCycle(5, 15, "5000.00");
  }

  @Test
  void configuraCicloELimiteComValidacao() throws Exception {
    JsonNode profile = updateProfile(5, 15, "5000.00");
    assertThat(profile.path("closingDay").asInt()).isEqualTo(5);
    assertThat(profile.path("dueDay").asInt()).isEqualTo(15);
    assertThat(profile.path("creditLimit").asString()).isEqualTo("5000.00");
    assertThat(profile.path("creditBalance").asString()).isEqualTo("0.00");

    alice
        .put("/api/v1/cards/" + cardId + "/profile", Map.of("closingDay", 0, "dueDay", 15))
        .andExpect(status().isUnprocessableEntity());
    alice
        .put("/api/v1/cards/" + cardId + "/profile", Map.of("closingDay", 5, "dueDay", 32))
        .andExpect(status().isUnprocessableEntity());
    alice
        .put(
            "/api/v1/cards/" + cardId + "/profile",
            Map.of("closingDay", 5, "dueDay", 15, "creditLimit", "-1.00"))
        .andExpect(status().isUnprocessableEntity());
    alice
        .put("/api/v1/cards/" + bankId + "/profile", Map.of("closingDay", 5, "dueDay", 15))
        .andExpect(status().isUnprocessableEntity());
  }

  @Test
  void compraEPagamentoNaoDuplicamDespesas() throws Exception {
    createCardTransaction("DEBIT", "-100.00", "2026-10-03");
    JsonNode list = invoices();
    assertThat(list.path("items")).hasSize(1);
    JsonNode invoice = list.path("items").get(0);
    assertThat(invoice.path("total").asString()).isEqualTo("100.00");
    assertThat(invoice.path("status").asString()).isEqualTo("OVERDUE");
    assertThat(invoice.path("outstanding").asString()).isEqualTo("100.00");

    JsonNode detail = invoiceDetail(invoice.path("id").asString());
    assertThat(detail.path("items")).hasSize(1);
    JsonNode item = detail.path("items").get(0);
    assertThat(item.path("kind").asString()).isEqualTo("PURCHASE");
    assertThat(item.path("reportingEffect").asString()).isEqualTo("NONE");
    assertThat(item.path("transactionId").asString()).isNotBlank();
    assertThat(item.path("amount").asString()).isEqualTo("100.00");

    int transactionsBefore = transactions().path("items").size();
    alice
        .post(
            "/api/v1/invoices/" + invoice.path("id").asString() + "/payments",
            Map.of("paymentAccountId", bankId, "amount", "40.00", "paidOn", "2026-10-20"))
        .andExpect(status().isCreated());

    detail = invoiceDetail(invoice.path("id").asString());
    assertThat(detail.path("status").asString()).isEqualTo("OVERDUE");
    assertThat(detail.path("paymentsTotal").asString()).isEqualTo("40.00");
    assertThat(detail.path("outstanding").asString()).isEqualTo("60.00");

    alice
        .post(
            "/api/v1/invoices/" + invoice.path("id").asString() + "/payments",
            Map.of("paymentAccountId", bankId, "amount", "60.00", "paidOn", "2026-10-21"))
        .andExpect(status().isCreated());
    detail = invoiceDetail(invoice.path("id").asString());
    assertThat(detail.path("status").asString()).isEqualTo("PAID");
    assertThat(detail.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(transactions().path("items").size()).isEqualTo(transactionsBefore);
  }

  @Test
  void rejeitaPagamentoComCartaoOuMoedaIncompativel() throws Exception {
    createCardTransaction("DEBIT", "-100.00", "2026-10-20");
    JsonNode invoice = invoiceForCycle("2026-10-06");
    String invoiceId = invoice.path("id").asString();

    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payments",
            Map.of("paymentAccountId", cardId, "amount", "10.00", "paidOn", "2026-10-21"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("PAYMENT_ACCOUNT_INCOMPATIBLE"));

    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payments",
            Map.of("paymentAccountId", usdBankId, "amount", "10.00", "paidOn", "2026-10-21"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("PAYMENT_CURRENCY_MISMATCH"));

    JsonNode detail = invoiceDetail(invoiceId);
    assertThat(detail.path("paymentsTotal").asString()).isEqualTo("0.00");
  }

  @Test
  void estornoAutomaticoViraEspelhoSemEfeitoDeRelatorio() throws Exception {
    createCardTransaction("DEBIT", "-100.00", "2026-10-20");
    createCardTransaction("REFUND", "20.00", "2026-10-21");

    JsonNode invoice = invoices().path("items").get(0);
    JsonNode detail = invoiceDetail(invoice.path("id").asString());
    JsonNode refund = findItem(detail.path("items"), "REFUND");
    assertThat(refund.path("transactionId").asString()).isNotBlank();
    assertThat(refund.path("reportingEffect").asString()).isEqualTo("NONE");
    assertThat(detail.path("total").asString()).isEqualTo("80.00");
  }

  @Test
  void itensManuaisAplicamEfeitoHistoricoERemocao() throws Exception {
    createCardTransaction("DEBIT", "-200.00", "2026-10-03");
    String invoiceId = invoices().path("items").get(0).path("id").asString();

    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/items",
            Map.of(
                "kind", "INTEREST",
                "reportingEffect", "EXPENSE_INCREASE",
                "description", "Juros",
                "amount", "20.00",
                "occurredOn", "2026-10-04"))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.source").value("MANUAL"));

    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/items",
            Map.of(
                "kind", "MANUAL_ADJUSTMENT",
                "reportingEffect", "EXPENSE_DECREASE",
                "description", "Ajuste",
                "amount", "50.00",
                "occurredOn", "2026-10-04"))
        .andExpect(status().isCreated());

    assertThat(invoiceDetail(invoiceId).path("total").asString()).isEqualTo("170.00");

    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/items",
            Map.of(
                "kind", "INTEREST",
                "description", "Sem efeito",
                "amount", "1.00",
                "occurredOn", "2026-10-04"))
        .andExpect(status().isUnprocessableEntity());
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/items",
            Map.of(
                "kind", "PURCHASE",
                "reportingEffect", "NONE",
                "description", "Sem transação",
                "amount", "10.00",
                "occurredOn", "2026-10-04"))
        .andExpect(status().isUnprocessableEntity());

    JsonNode detail = invoiceDetail(invoiceId);
    JsonNode interest = findItem(detail.path("items"), "INTEREST");
    alice
        .patch(
            "/api/v1/invoice-items/" + interest.path("id").asString(),
            Map.of(
                "kind", "INTEREST",
                "reportingEffect", "EXPENSE_INCREASE",
                "description", "Juros revisado",
                "amount", "25.00",
                "occurredOn", "2026-10-04"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.correctionCount").value(2));
    assertThat(invoiceDetail(invoiceId).path("total").asString()).isEqualTo("175.00");

    JsonNode corrections =
        json(
            alice
                .get("/api/v1/invoice-items/" + interest.path("id").asString() + "/corrections")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(corrections).hasSize(2);
    assertThat(corrections.toString()).contains("Juros revisado", "20.00", "25.00");

    JsonNode adjustment = findItem(invoiceDetail(invoiceId).path("items"), "MANUAL_ADJUSTMENT");
    alice
        .delete("/api/v1/invoice-items/" + adjustment.path("id").asString())
        .andExpect(status().isNoContent());
    detail = invoiceDetail(invoiceId);
    assertThat(detail.path("total").asString()).isEqualTo("225.00");
    assertThat(detail.path("hasAdjustments").asBoolean()).isTrue();
    assertThat(detail.path("adjustmentCount").asInt()).isGreaterThanOrEqualTo(1);
  }

  @Test
  void creditoExcedenteECarryForward() throws Exception {
    createCardTransaction("DEBIT", "-100.00", "2026-10-03");
    String firstInvoice = invoices().path("items").get(0).path("id").asString();
    alice
        .post(
            "/api/v1/invoices/" + firstInvoice + "/items",
            Map.of(
                "kind", "CREDIT",
                "reportingEffect", "EXPENSE_DECREASE",
                "description", "Crédito",
                "amount", "150.00",
                "occurredOn", "2026-10-04"))
        .andExpect(status().isCreated());

    JsonNode first = invoiceDetail(firstInvoice);
    assertThat(first.path("total").asString()).isEqualTo("0.00");
    assertThat(first.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(cardCreditBalance()).isEqualTo("50.00");

    createCardTransaction("DEBIT", "-30.00", "2026-10-10");
    JsonNode list = invoices();
    JsonNode second = null;
    for (JsonNode invoice : list.path("items")) {
      if (!invoice.path("id").asString().equals(firstInvoice)) {
        second = invoice;
      }
    }
    assertThat(second).isNotNull();
    JsonNode secondDetail = invoiceDetail(second.path("id").asString());
    assertThat(secondDetail.path("total").asString()).isEqualTo("30.00");
    assertThat(secondDetail.path("appliedCredit").asString()).isEqualTo("30.00");
    assertThat(secondDetail.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(cardCreditBalance()).isEqualTo("20.00");
  }

  @Test
  void pagamentoComBillForecastQuitaAFaturaAnteriorENaoAProxima() throws Exception {
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-bill-purchase",
            "acc-card",
            "Compra da fatura",
            "100.00",
            "2026-09-03",
            "POSTED",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-bill-purchase", Map.of("billForecastDate", "2026-09"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-bill-payment",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-09-10",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-bill-payment", Map.of("billForecastDate", "2026-10"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-next-purchase",
            "acc-card",
            "Compra do próximo ciclo",
            "50.00",
            "2026-09-11",
            "POSTED",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-next-purchase", Map.of("billForecastDate", "2026-10"));
    sync();

    JsonNode invoices = invoices();
    assertThat(invoices.path("items")).hasSize(2);

    JsonNode paidBill = null;
    JsonNode nextBill = null;
    for (JsonNode invoice : invoices.path("items")) {
      if ("2026-09-05".equals(invoice.path("closingDate").asString())) {
        paidBill = invoice;
      }
      if ("2026-10-05".equals(invoice.path("closingDate").asString())) {
        nextBill = invoice;
      }
    }
    assertThat(paidBill).isNotNull();
    assertThat(paidBill.path("total").asString()).isEqualTo("100.00");
    assertThat(paidBill.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(paidBill.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(paidBill.path("dueDate").asString()).isEqualTo("2026-09-15");

    JsonNode paidDetail = invoiceDetail(paidBill.path("id").asString());
    assertThat(paidDetail.path("items")).hasSize(1);
    assertThat(paidDetail.path("payments")).hasSize(1);

    assertThat(nextBill).isNotNull();
    assertThat(nextBill.path("total").asString()).isEqualTo("50.00");
    assertThat(nextBill.path("outstanding").asString()).isEqualTo("50.00");
    assertThat(nextBill.path("dueDate").asString()).isEqualTo("2026-10-15");

    JsonNode overview =
        json(
            alice
                .get("/api/v1/cards/overview")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(overview.path("totalOutstanding").asString()).isEqualTo("50.00");
  }

  @Test
  void pagamentoSemBillForecastUsaAFaturaAnterior() throws Exception {
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-no-forecast-purchase",
            "acc-card",
            "Compra da fatura",
            "80.00",
            "2026-09-03",
            "POSTED",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-no-forecast-purchase", Map.of("billForecastDate", "2026-09"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-no-forecast-payment",
            "acc-card",
            "Pagamento recebido",
            "-80.00",
            "2026-09-10",
            "POSTED",
            "Credit card payment"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-no-forecast-next",
            "acc-card",
            "Compra do próximo ciclo",
            "20.00",
            "2026-09-11",
            "POSTED",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-no-forecast-next", Map.of("billForecastDate", "2026-10"));
    sync();

    JsonNode invoices = invoices();
    JsonNode paidBill = null;
    JsonNode nextBill = null;
    for (JsonNode invoice : invoices.path("items")) {
      if ("2026-09-05".equals(invoice.path("closingDate").asString())) {
        paidBill = invoice;
      }
      if ("2026-10-05".equals(invoice.path("closingDate").asString())) {
        nextBill = invoice;
      }
    }
    assertThat(paidBill).isNotNull();
    assertThat(paidBill.path("total").asString()).isEqualTo("80.00");
    assertThat(paidBill.path("paymentsTotal").asString()).isEqualTo("80.00");
    assertThat(paidBill.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(nextBill).isNotNull();
    assertThat(nextBill.path("outstanding").asString()).isEqualTo("20.00");
  }

  @Test
  void posFechamentoVaiParaCicloSeguinteEMudancaDeCicloNaoReescreve() throws Exception {
    createCardTransaction("DEBIT", "-100.00", "2026-10-03");
    JsonNode first = invoices().path("items").get(0);
    String firstId = first.path("id").asString();
    assertThat(first.path("closingDate").asString()).isEqualTo("2026-10-05");

    // Chega depois do fechamento, mas com data dentro do ciclo já fechado.
    createCardTransaction("DEBIT", "-20.00", "2026-10-04");
    JsonNode list = invoices();
    assertThat(list.path("items")).hasSize(2);
    JsonNode second = null;
    for (JsonNode invoice : list.path("items")) {
      if (!invoice.path("id").asString().equals(firstId)) {
        second = invoice;
      }
    }
    assertThat(second).isNotNull();
    assertThat(second.path("cycleStart").asString()).isEqualTo("2026-10-06");

    configureCycle(10, 20, "5000.00");
    createCardTransaction("DEBIT", "-30.00", "2026-10-08");
    invoices();
    JsonNode firstAfter = invoiceDetail(firstId);
    assertThat(firstAfter.path("closingDate").asString()).isEqualTo("2026-10-05");
    assertThat(firstAfter.path("total").asString()).isEqualTo("100.00");
    assertThat(firstAfter.path("items")).hasSize(1);

    JsonNode future = null;
    for (JsonNode invoice : invoices().path("items")) {
      if ("2026-10-10".equals(invoice.path("closingDate").asString())) {
        future = invoice;
      }
    }
    assertThat(future).isNotNull();
  }

  @Test
  void compraParceladaEmTresCiclosSubstituiEspelhoEProjetaParcelas() throws Exception {
    createCardTransaction("DEBIT", "-300.00", "2026-10-03");
    invoices();
    JsonNode transaction = transactions().path("items").get(0);
    String transactionId = transaction.path("id").asString();
    String firstInvoiceId = transaction.path("invoiceId").asString();

    JsonNode firstInstallment =
        json(
            alice
                .post(
                    "/api/v1/invoices/" + firstInvoiceId + "/items",
                    Map.of(
                        "kind", "INSTALLMENT",
                        "reportingEffect", "NONE",
                        "description", "Compra parcelada",
                        "amount", "100.00",
                        "occurredOn", "2026-10-03",
                        "transactionId", transactionId,
                        "installmentNumber", 1,
                        "totalInstallments", 3))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(firstInstallment.path("installmentNumber").asInt()).isEqualTo(1);
    assertThat(firstInstallment.path("totalInstallments").asInt()).isEqualTo(3);

    JsonNode list = invoices();
    assertThat(list.path("items")).hasSize(3);
    for (JsonNode invoice : list.path("items")) {
      JsonNode detail = invoiceDetail(invoice.path("id").asString());
      assertThat(detail.path("total").asString()).isEqualTo("100.00");
      assertThat(detail.path("items")).hasSize(1);
      assertThat(detail.path("items").get(0).path("kind").asString()).isEqualTo("INSTALLMENT");
      assertThat(detail.path("items").get(0).path("installmentNumber").asInt()).isBetween(1, 3);
    }
  }

  @Test
  void correcaoDeCompraParceladaMantemValorDasParcelas() throws Exception {
    String transactionId = createCardTransaction("DEBIT", "-300.00", "2026-10-03");
    invoices();
    createInstallmentPlan(
        invoiceIdForTransaction(transactionId),
        transactionId,
        "Compra parcelada",
        "100.00",
        "2026-10-03");

    assertInstallmentTotals(transactionId, "100.00");

    alice
        .patch(
            "/api/v1/transactions/" + transactionId,
            Map.of("description", "Compra parcelada corrigida"))
        .andExpect(status().isOk());

    // Um evento posterior (correção/reimportação) não pode multiplicar o total da fatura.
    assertInstallmentTotals(transactionId, "100.00");
  }

  @Test
  void exclusaoDeCompraParceladaNaoRemoveItensDeOutraCompraComMesmoPlano() throws Exception {
    // Mesma descrição e mesmo número de parcelas: antes a chave do plano era compartilhada.
    String first = createCardTransaction("DEBIT", "-300.00", "2026-10-03");
    String second = createCardTransaction("DEBIT", "-300.00", "2027-01-03");
    invoices();

    createInstallmentPlan(
        invoiceIdForTransaction(first), first, "Compra parcelada", "100.00", "2026-10-03");
    createInstallmentPlan(
        invoiceIdForTransaction(second), second, "Compra parcelada", "100.00", "2027-01-03");

    assertThat(countItemsForTransaction(first)).isEqualTo(3);
    assertThat(countItemsForTransaction(second)).isEqualTo(3);

    alice.delete("/api/v1/transactions/" + first).andExpect(status().isNoContent());

    assertThat(countItemsForTransaction(first)).isZero();
    assertThat(countItemsForTransaction(second)).isEqualTo(3);
  }

  @Test
  void cartaoSemCicloNaoGeraFaturas() throws Exception {
    jdbcTemplate.update(
        "delete from card_profile where account_id = ?", java.util.UUID.fromString(cardId));
    createCardTransaction("DEBIT", "-40.00", "2026-10-03");

    assertThat(invoices().path("items")).isEmpty();
    JsonNode transaction = transactions().path("items").get(0);
    assertThat(transaction.path("invoiceId").isNull()).isTrue();
  }

  @Test
  void transacaoPendenteSuspendeEEspelhoEReativaAoTornarEfetiva() throws Exception {
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-pendente", "acc-card", "Compra pendente", "100.00", "2026-10-20", "PENDING", null));
    sync();

    assertThat(summary("from=2026-10-01&to=2026-10-31").path("expenses").asString())
        .isEqualTo("0.00");
    JsonNode pendingInvoice = invoices().path("items");
    assertThat(pendingInvoice).hasSize(1);
    assertThat(pendingInvoice.get(0).path("status").asString()).isEqualTo("OPEN");
    assertThat(pendingInvoice.get(0).path("total").asString()).isEqualTo("0.00");

    PLUGGY.setTransactions(
        "acc-card",
        List.of(
            new TransactionFixture(
                "tx-pendente",
                "acc-card",
                "Compra pendente",
                "100.00",
                "2026-10-20",
                "POSTED",
                null)));
    sync();

    JsonNode first = invoices().path("items").get(0);
    assertThat(first.path("total").asString()).isEqualTo("100.00");
    String invoiceId = first.path("id").asString();
    assertThat(invoiceDetail(invoiceId).path("items")).hasSize(1);

    PLUGGY.setTransactions(
        "acc-card",
        List.of(
            new TransactionFixture(
                "tx-pendente",
                "acc-card",
                "Compra pendente",
                "100.00",
                "2026-10-20",
                "PENDING",
                null)));
    sync();

    JsonNode suspended = invoiceDetail(invoiceId);
    assertThat(suspended.path("total").asString()).isEqualTo("0.00");
    assertThat(suspended.path("items")).isEmpty();

    PLUGGY.setTransactions(
        "acc-card",
        List.of(
            new TransactionFixture(
                "tx-pendente",
                "acc-card",
                "Compra pendente",
                "100.00",
                "2026-10-20",
                "POSTED",
                null)));
    sync();

    JsonNode restored = invoiceDetail(invoiceId);
    assertThat(restored.path("total").asString()).isEqualTo("100.00");
    assertThat(restored.path("items")).hasSize(1);
  }

  @Test
  void remocaoNaOrigemSuspendeEspelhoAteReativacao() throws Exception {
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-removida", "acc-card", "Compra removida", "100.00", "2026-10-20", "POSTED", null));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-viva", "acc-card", "Compra viva", "40.00", "2026-10-21", "POSTED", null));
    sync();

    JsonNode invoice = invoices().path("items").get(0);
    String invoiceId = invoice.path("id").asString();
    assertThat(invoice.path("total").asString()).isEqualTo("140.00");

    // Mantém uma transação viva para que a lista vazia não seja tratada como inconclusiva.
    PLUGGY.setTransactions(
        "acc-card",
        List.of(
            new TransactionFixture(
                "tx-viva", "acc-card", "Compra viva", "40.00", "2026-10-21", "POSTED", null)));
    sync();

    JsonNode removed = findTransactionByDescription(transactions(), "Compra removida");
    assertThat(removed.path("status").asString()).isEqualTo("SOURCE_REMOVED");
    assertThat(removed.path("reconciliationState").asString()).isEqualTo("SOURCE_REMOVED");
    JsonNode suspended = invoiceDetail(invoiceId);
    assertThat(suspended.path("total").asString()).isEqualTo("40.00");
    assertThat(suspended.path("items")).hasSize(1);

    PLUGGY.setTransactions(
        "acc-card",
        List.of(
            new TransactionFixture(
                "tx-removida",
                "acc-card",
                "Compra removida",
                "100.00",
                "2026-10-20",
                "POSTED",
                null),
            new TransactionFixture(
                "tx-viva", "acc-card", "Compra viva", "40.00", "2026-10-21", "POSTED", null)));
    sync();

    JsonNode restored = findTransactionByDescription(transactions(), "Compra removida");
    assertThat(restored.path("reconciliationState").asString()).isEqualTo("NONE");
    assertThat(invoiceDetail(invoiceId).path("total").asString()).isEqualTo("140.00");
    assertThat(invoiceDetail(invoiceId).path("items")).hasSize(2);
  }

  @Test
  void faturaPagaNaoAceitaItensNemCorrecaoDeCompra() throws Exception {
    String transactionId = createCardTransaction("DEBIT", "-100.00", "2026-10-20");
    JsonNode invoice = invoices().path("items").get(0);
    String invoiceId = invoice.path("id").asString();
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payments",
            Map.of("paymentAccountId", bankId, "amount", "100.00", "paidOn", "2026-10-21"))
        .andExpect(status().isCreated());
    assertThat(invoiceDetail(invoiceId).path("status").asString()).isEqualTo("PAID");

    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/items",
            Map.of(
                "kind", "INTEREST",
                "reportingEffect", "EXPENSE_INCREASE",
                "description", "Juros após pagamento",
                "amount", "10.00",
                "occurredOn", "2026-10-22"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("INVOICE_PAID_IMMUTABLE"));
    alice
        .patch("/api/v1/transactions/" + transactionId, Map.of("amount", "120.00"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("TRANSACTION_PAID_INVOICE"));
    alice
        .patch("/api/v1/transactions/" + transactionId, Map.of("description", "Compra corrigida"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("TRANSACTION_PAID_INVOICE"));
    alice
        .delete("/api/v1/transactions/" + transactionId)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("TRANSACTION_PAID_INVOICE"));

    assertThat(invoiceDetail(invoiceId).path("total").asString()).isEqualTo("100.00");
    assertThat(invoiceDetail(invoiceId).path("items")).hasSize(1);
  }

  @Test
  void faturaVencidaComPagamentoParcialFicaOverdue() throws Exception {
    createCardTransaction("DEBIT", "-100.00", "2026-09-03");
    JsonNode invoice = invoices().path("items").get(0);
    String invoiceId = invoice.path("id").asString();
    assertThat(invoice.path("dueDate").asString()).isEqualTo("2026-09-15");
    assertThat(invoice.path("status").asString()).isEqualTo("OVERDUE");

    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payments",
            Map.of("paymentAccountId", bankId, "amount", "40.00", "paidOn", "2026-10-20"))
        .andExpect(status().isCreated());

    JsonNode partial = invoiceDetail(invoiceId);
    assertThat(partial.path("status").asString()).isEqualTo("OVERDUE");
    assertThat(partial.path("outstanding").asString()).isEqualTo("60.00");

    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payments",
            Map.of("paymentAccountId", bankId, "amount", "60.00", "paidOn", "2026-10-21"))
        .andExpect(status().isCreated());
    assertThat(invoiceDetail(invoiceId).path("status").asString()).isEqualTo("PAID");
  }

  @Test
  void exclusaoDeLancamentoManualDeCartaoRemoveEspelhoERecalcula() throws Exception {
    String transactionId = createCardTransaction("DEBIT", "-100.00", "2026-10-20");
    JsonNode invoice = invoices().path("items").get(0);
    String invoiceId = invoice.path("id").asString();
    assertThat(invoiceDetail(invoiceId).path("total").asString()).isEqualTo("100.00");

    alice.delete("/api/v1/transactions/" + transactionId).andExpect(status().isNoContent());

    JsonNode detail = invoiceDetail(invoiceId);
    assertThat(detail.path("total").asString()).isEqualTo("0.00");
    assertThat(detail.path("items")).isEmpty();
  }

  @Test
  void correcaoDeCompraAtualizaEspelhoEMudaDeCiclo() throws Exception {
    String transactionId = createCardTransaction("DEBIT", "-100.00", "2026-10-20");
    JsonNode first = invoices().path("items").get(0);
    String firstId = first.path("id").asString();

    alice
        .patch(
            "/api/v1/transactions/" + transactionId,
            Map.of("amount", "120.00", "description", "Compra corrigida"))
        .andExpect(status().isOk());

    JsonNode detail = invoiceDetail(firstId);
    assertThat(detail.path("total").asString()).isEqualTo("120.00");
    assertThat(detail.path("items").get(0).path("amount").asString()).isEqualTo("120.00");
    assertThat(detail.path("items").get(0).path("description").asString())
        .isEqualTo("Compra corrigida");

    alice
        .patch("/api/v1/transactions/" + transactionId, Map.of("postedOn", "2026-11-06"))
        .andExpect(status().isOk());

    JsonNode transaction = findTransactionByDescription(transactions(), "Compra corrigida");
    assertThat(transaction.path("postedOn").asString()).isEqualTo("2026-11-06");
    assertThat(invoiceDetail(firstId).path("total").asString()).isEqualTo("0.00");

    JsonNode moved = null;
    for (JsonNode invoice : invoices().path("items")) {
      if ("2026-12-05".equals(invoice.path("closingDate").asString())) {
        moved = invoice;
      }
    }
    assertThat(moved).isNotNull();
    assertThat(moved.path("id").asString()).isEqualTo(transaction.path("invoiceId").asString());
    assertThat(invoiceDetail(moved.path("id").asString()).path("total").asString())
        .isEqualTo("120.00");
  }

  @Test
  void dashboardMostraSaldoDevedorLogoAposCompraNoCartaoSemAbrirFaturas() throws Exception {
    createCardTransaction("DEBIT", "-100.00", "2026-10-20");

    // F19 (FR-001, FR-004): a compra de 20/10 vence em 15/11 e conta em novembro.
    assertThat(summary("from=2026-10-01&to=2026-10-31").path("expenses").asString())
        .isEqualTo("0.00");
    JsonNode summary = summary("from=2026-11-01&to=2026-11-30");
    assertThat(summary.path("expenses").asString()).isEqualTo("100.00");
    assertThat(summary.path("cardOutstandingBalance").asString()).isEqualTo("100.00");
  }

  @Test
  void syncDeCompraDeCartaoAtualizaDashboardSemAbrirFaturas() throws Exception {
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-dashboard",
            "acc-card",
            "Compra sincronizada",
            "80.00",
            "2026-10-20",
            "POSTED",
            null));
    sync();

    // F19 (FR-001, FR-004): a compra de 20/10 vence em 15/11 e conta em novembro.
    JsonNode summary = summary("from=2026-11-01&to=2026-11-30");
    assertThat(summary.path("expenses").asString()).isEqualTo("80.00");
    assertThat(summary.path("cardOutstandingBalance").asString()).isEqualTo("80.00");

    sync();
    assertThat(invoices().path("items")).hasSize(1);
  }

  @Test
  void pagamentoExcedenteViraCreditoParaFaturaSeguinte() throws Exception {
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-over-purchase",
            "acc-card",
            "Compra ciclo um",
            "100.00",
            "2026-10-03",
            "POSTED",
            null));
    PLUGGY.setCreditCardMetadata("tx-over-purchase", Map.of("billForecastDate", "2026-10"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-over-payment",
            "acc-card",
            "Pagamento recebido",
            "-120.00",
            "2026-10-04",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-over-payment", Map.of("billForecastDate", "2026-11"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-over-next",
            "acc-card",
            "Compra ciclo dois",
            "50.00",
            "2026-10-08",
            "POSTED",
            null));
    PLUGGY.setCreditCardMetadata("tx-over-next", Map.of("billForecastDate", "2026-11"));
    sync();

    JsonNode first = invoiceForCycle("2026-09-06");
    // Sem informação do banco: o total continua sendo a soma dos itens locais.
    assertThat(first.path("total").asString()).isEqualTo("100.00");
    assertThat(first.path("totalSource").asString()).isEqualTo("LOCAL_ITEMS");
    assertThat(first.path("paymentsTotal").asString()).isEqualTo("120.00");
    assertThat(first.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(first.path("status").asString()).isEqualTo("PAID");

    JsonNode next = invoiceForCycle("2026-10-06");
    assertThat(next.path("total").asString()).isEqualTo("50.00");
    assertThat(next.path("appliedCredit").asString()).isEqualTo("20.00");
    assertThat(next.path("outstanding").asString()).isEqualTo("30.00");
    assertThat(cardCreditBalance()).isEqualTo("0.00");
  }

  @Test
  void billOficialMaiorQueTotalLocalNaoGeraCreditoIndevido() throws Exception {
    PLUGGY.addBill(
        "acc-card",
        new BillFixture("bill-over-official", "2026-10-05", "2026-10-15", "120.00", "12.00"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-over-official-purchase",
            "acc-card",
            "Compra com total oficial",
            "100.00",
            "2026-10-03",
            "POSTED",
            null));
    PLUGGY.setCreditCardMetadata(
        "tx-over-official-purchase", Map.of("billForecastDate", "2026-10"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-over-official-payment",
            "acc-card",
            "Pagamento recebido",
            "-120.00",
            "2026-10-04",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-over-official-payment", Map.of("billForecastDate", "2026-11"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-over-official-next",
            "acc-card",
            "Compra sem crédito",
            "50.00",
            "2026-10-08",
            "POSTED",
            null));
    PLUGGY.setCreditCardMetadata("tx-over-official-next", Map.of("billForecastDate", "2026-11"));
    sync();

    JsonNode first = invoiceForCycle("2026-09-06");
    assertThat(first.path("total").asString()).isEqualTo("120.00");
    assertThat(first.path("totalSource").asString()).isEqualTo("PROVIDER_BILL");
    assertThat(first.path("paymentsTotal").asString()).isEqualTo("120.00");
    assertThat(first.path("providerBill").path("total").asString()).isEqualTo("120.00");
    assertThat(first.path("providerBill").path("totalDifference").asString()).isEqualTo("-20.00");

    JsonNode next = invoiceForCycle("2026-10-06");
    assertThat(next.path("appliedCredit").asString()).isEqualTo("0.00");
    assertThat(next.path("outstanding").asString()).isEqualTo("50.00");
    assertThat(cardCreditBalance()).isEqualTo("0.00");
  }

  @Test
  void duplicataPendingPostedNaoDuplicaPagamento() throws Exception {
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-dup-purchase", "acc-card", "Compra dup", "100.00", "2026-10-24", "POSTED", null));
    PLUGGY.setCreditCardMetadata("tx-dup-purchase", Map.of("billForecastDate", "2026-11"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-dup-posted",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-25",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-dup-posted", Map.of("billForecastDate", "2026-12"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-dup-pending",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-25",
            "PENDING",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-dup-pending", Map.of("billForecastDate", "2026-12"));
    sync();

    JsonNode invoice = invoiceForCycle("2026-10-06");
    assertThat(invoice.path("paymentsTotal").asString()).isEqualTo("100.00");

    PLUGGY.setTransactions(
        "acc-card",
        List.of(
            new TransactionFixture(
                "tx-dup-purchase",
                "acc-card",
                "Compra dup",
                "100.00",
                "2026-10-03",
                "POSTED",
                null),
            new TransactionFixture(
                "tx-dup-posted",
                "acc-card",
                "Pagamento recebido",
                "-100.00",
                "2026-10-25",
                "POSTED",
                "Credit card payment"),
            new TransactionFixture(
                "tx-dup-pending",
                "acc-card",
                "Pagamento recebido",
                "-100.00",
                "2026-10-25",
                "POSTED",
                "Credit card payment")));
    sync();

    JsonNode after = invoiceForCycle("2026-10-06");
    assertThat(after.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(invoiceDetail(after.path("id").asString()).path("payments")).hasSize(1);
    assertThat(cardCreditBalance()).isEqualTo("0.00");
  }

  @Test
  void duplicataAssumeOPagamentoQuandoAOrigemDeixaDeValer() throws Exception {
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-dup2-purchase", "acc-card", "Compra dup2", "100.00", "2026-10-24", "POSTED", null));
    PLUGGY.setCreditCardMetadata("tx-dup2-purchase", Map.of("billForecastDate", "2026-11"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-dup2-a",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-25",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-dup2-a", Map.of("billForecastDate", "2026-12"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-dup2-b",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-25",
            "PENDING",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-dup2-b", Map.of("billForecastDate", "2026-12"));
    sync();
    assertThat(invoiceForCycle("2026-10-06").path("paymentsTotal").asString()).isEqualTo("100.00");

    // A origem canônica some e a duplicata ainda está pendente: o pagamento é revertido.
    PLUGGY.setTransactions(
        "acc-card",
        List.of(
            new TransactionFixture(
                "tx-dup2-purchase",
                "acc-card",
                "Compra dup2",
                "100.00",
                "2026-10-24",
                "POSTED",
                null),
            new TransactionFixture(
                "tx-dup2-b",
                "acc-card",
                "Pagamento recebido",
                "-100.00",
                "2026-10-25",
                "PENDING",
                "Credit card payment")));
    sync();
    assertThat(invoiceForCycle("2026-10-06").path("paymentsTotal").asString()).isEqualTo("0.00");

    // Quando a duplicata efetiva, ela revive o mesmo pagamento em vez de criar outro.
    PLUGGY.setTransactions(
        "acc-card",
        List.of(
            new TransactionFixture(
                "tx-dup2-purchase",
                "acc-card",
                "Compra dup2",
                "100.00",
                "2026-10-24",
                "POSTED",
                null),
            new TransactionFixture(
                "tx-dup2-b",
                "acc-card",
                "Pagamento recebido",
                "-100.00",
                "2026-10-25",
                "POSTED",
                "Credit card payment")));
    sync();

    JsonNode restored = invoiceForCycle("2026-10-06");
    assertThat(restored.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(invoiceDetail(restored.path("id").asString()).path("payments")).hasSize(1);
    assertThat(cardCreditBalance()).isEqualTo("0.00");
  }

  @Test
  void conciliacaoComBillOficialAjustaFaturaAbertaComItemAuditado() throws Exception {
    PLUGGY.addBill(
        "acc-card",
        new BillFixture("bill-reconcile-open", "2026-10-05", "2026-10-15", "120.00", "12.00"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-reconcile-purchase",
            "acc-card",
            "Compra conciliação",
            "100.00",
            "2026-10-03",
            "POSTED",
            null));
    PLUGGY.setCreditCardMetadata("tx-reconcile-purchase", Map.of("billForecastDate", "2026-10"));
    sync();

    JsonNode invoice = invoiceForCycle("2026-09-06");
    // O total exibido é o do banco; a soma das compras conhecidas aparece só na divergência.
    assertThat(invoice.path("total").asString()).isEqualTo("120.00");
    assertThat(invoice.path("totalSource").asString()).isEqualTo("PROVIDER_BILL");
    assertThat(invoice.path("providerBill").path("total").asString()).isEqualTo("120.00");
    assertThat(invoice.path("providerBill").path("totalDifference").asString()).isEqualTo("-20.00");

    JsonNode reconciled =
        json(
            alice
                .post(
                    "/api/v1/invoices/" + invoice.path("id").asString() + "/reconcile-provider",
                    Map.of("reason", "Compra ausente no histórico do conector"))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(reconciled.path("total").asString()).isEqualTo("120.00");
    assertThat(reconciled.path("providerBill").path("total").asString()).isEqualTo("120.00");
    assertThat(reconciled.path("providerBill").path("totalDifference").asString())
        .isEqualTo("0.00");
    assertThat(reconciled.path("providerBill").path("reconciled").asBoolean()).isTrue();
    assertThat(reconciled.path("items")).hasSize(2);
    JsonNode adjustment = reconciled.path("items").get(1);
    assertThat(adjustment.path("kind").asString()).isEqualTo("MANUAL_ADJUSTMENT");
    assertThat(adjustment.path("reportingEffect").asString()).isEqualTo("EXPENSE_INCREASE");
    assertThat(adjustment.path("amount").asString()).isEqualTo("20.00");
    assertThat(adjustment.path("description").asString())
        .contains("Compra ausente no histórico do conector");

    alice
        .post(
            "/api/v1/invoices/" + invoice.path("id").asString() + "/reconcile-provider",
            Map.of("reason", "Tentativa repetida"))
        .andExpect(status().isConflict());
  }

  @Test
  void conciliacaoEmFaturaPagaPreservaStatusENormalizaCreditoAplicado() throws Exception {
    PLUGGY.addBill(
        "acc-card",
        new BillFixture("bill-reconcile-paid", "2026-10-05", "2026-10-15", "120.00", "12.00"));
    PLUGGY.addBill(
        "acc-card",
        new BillFixture("bill-reconcile-next", "2026-11-05", "2026-11-15", "0.00", "0.00"));
    // A Bill seguinte é a evidência de pagamento da Bill anterior.
    PLUGGY.addBillPayment(
        "acc-card",
        "bill-reconcile-next",
        new BillPaymentFixture(
            "pay-reconcile-next", "2026-10-04", "100.00", "PIX", "PARTIAL_PAYMENT"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-reconcile-paid-purchase",
            "acc-card",
            "Compra paga",
            "100.00",
            "2026-10-03",
            "POSTED",
            null));
    PLUGGY.setCreditCardMetadata(
        "tx-reconcile-paid-purchase", Map.of("billForecastDate", "2026-10"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-reconcile-paid-payment",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-04",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata(
        "tx-reconcile-paid-payment", Map.of("billForecastDate", "2026-11"));
    sync();

    JsonNode invoice = invoiceForCycle("2026-09-06");
    assertThat(invoice.path("status").asString()).isEqualTo("PAID");
    assertThat(invoice.path("total").asString()).isEqualTo("120.00");
    assertThat(invoice.path("totalSource").asString()).isEqualTo("PROVIDER_BILL");
    assertThat(invoice.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(invoice.path("appliedCredit").asString()).isEqualTo("0.00");

    JsonNode reconciled =
        json(
            alice
                .post(
                    "/api/v1/invoices/" + invoice.path("id").asString() + "/reconcile-provider",
                    Map.of("reason", "Compra ausente já faturada"))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());

    assertThat(reconciled.path("status").asString()).isEqualTo("PAID");
    assertThat(reconciled.path("total").asString()).isEqualTo("120.00");
    assertThat(reconciled.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(reconciled.path("appliedCredit").asString()).isEqualTo("20.00");
    assertThat(reconciled.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(reconciled.path("providerBill").path("totalDifference").asString())
        .isEqualTo("0.00");
    assertThat(reconciled.path("providerBill").path("paymentsDifference").asString())
        .isEqualTo("0.00");
    assertThat(reconciled.path("providerBill").path("reconciled").asBoolean()).isTrue();
    assertThat(cardCreditBalance()).isEqualTo("0.00");
  }

  @Test
  void pagamentoSemComprasLocaisSinalizaHistoricoIncompleto() throws Exception {
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-missing-purchase",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-24",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-missing-purchase", Map.of("billForecastDate", "2026-12"));
    sync();

    JsonNode invoice = invoiceForCycle("2026-10-06");
    assertThat(invoice.path("total").asString()).isEqualTo("0.00");
    assertThat(invoice.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(invoice.path("missingPurchases").asBoolean()).isTrue();
    assertThat(invoice.path("providerBill").isNull()).isTrue();
  }

  @Test
  void correcaoDePagamentoImportadoAtualizaValorDataECredito() throws Exception {
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-correction-purchase",
            "acc-card",
            "Compra para correção",
            "100.00",
            "2026-10-24",
            "POSTED",
            null));
    PLUGGY.setCreditCardMetadata("tx-correction-purchase", Map.of("billForecastDate", "2026-11"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-correction-payment",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-25",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-correction-payment", Map.of("billForecastDate", "2026-12"));
    sync();

    JsonNode invoice = invoiceForCycle("2026-10-06");
    String invoiceId = invoice.path("id").asString();
    String paymentTransactionId =
        findTransactionByDescription(transactions(), "Pagamento recebido").path("id").asString();

    alice
        .patch(
            "/api/v1/transactions/" + paymentTransactionId,
            Map.of(
                "amount", "120.00",
                "description", "Pagamento recebido",
                "postedOn", "2026-10-26"))
        .andExpect(status().isOk());

    JsonNode corrected = invoiceDetail(invoiceId);
    assertThat(corrected.path("paymentsTotal").asString()).isEqualTo("120.00");
    assertThat(corrected.path("payments").get(0).path("amount").asString()).isEqualTo("120.00");
    assertThat(corrected.path("payments").get(0).path("paidOn").asString()).isEqualTo("2026-10-26");
    assertThat(cardCreditBalance()).isEqualTo("20.00");
  }

  @Test
  void moedaDiferenteNaoCompoeOCicloNemLiquidaAFatura() throws Exception {
    createCardTransaction("DEBIT", "-30.00", "2026-11-20");
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-usd-purchase",
            "acc-card",
            "Compra exterior",
            "50.00",
            "2026-11-21",
            "POSTED",
            null,
            "USD",
            null));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-usd-payment",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-11-22",
            "POSTED",
            "Credit card payment",
            "USD",
            null));
    sync();

    String invoiceId = invoiceForCycle("2026-11-06").path("id").asString();
    JsonNode withoutConversion = invoiceDetail(invoiceId);
    assertThat(withoutConversion.path("total").asString()).isEqualTo("30.00");
    assertThat(withoutConversion.path("items")).hasSize(1);
    assertThat(withoutConversion.path("payments")).isEmpty();
    assertThat(withoutConversion.path("outstanding").asString()).isEqualTo("30.00");
    JsonNode usdPurchase = findTransactionByDescription(transactions(), "Compra exterior");
    assertThat(usdPurchase.path("currency").asString()).isEqualTo("USD");

    // Conversão explícita para a moeda do cartão: o valor convertido entra uma única vez.
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-usd-converted",
            "acc-card",
            "Compra convertida",
            "5.00",
            "2026-11-21",
            "POSTED",
            null,
            "USD",
            "27.00"));
    sync();

    JsonNode convertedTransaction =
        findTransactionByDescription(transactions(), "Compra convertida");
    assertThat(convertedTransaction.path("currency").asString()).isEqualTo("BRL");
    assertThat(convertedTransaction.path("invoiceId").asString()).isEqualTo(invoiceId);
    JsonNode withConversion = invoiceDetail(invoiceId);
    assertThat(withConversion.path("items")).hasSize(2);
    assertThat(withConversion.path("items").get(0).path("amount").asString()).isEqualTo("30.00");
    assertThat(withConversion.path("items").get(1).path("amount").asString()).isEqualTo("27.00");
    assertThat(withConversion.path("total").asString()).isEqualTo("57.00");
    assertThat(withConversion.path("items")).hasSize(2);
    assertThat(withConversion.path("payments")).isEmpty();
    assertThat(withConversion.path("outstanding").asString()).isEqualTo("57.00");
  }

  @Test
  void pernaBancariaEmDiaSeguinteNaoDuplicaODebito() throws Exception {
    String manual = createManualAccount("Conta perna seguinte", "500.00");
    createCardTransaction("DEBIT", "-300.00", "2026-10-03");
    String invoiceId = invoiceForCycle("2026-09-06").path("id").asString();

    // A perna bancária efetiva cai no dia seguinte ao registro manual/importado.
    String bankLeg =
        json(alice
                .post(
                    "/api/v1/transactions",
                    Map.of(
                        "accountId",
                        manual,
                        "type",
                        "DEBIT",
                        "postedOn",
                        "2026-10-21",
                        "amount",
                        "-100.00",
                        "description",
                        "Pagamento fatura cartão"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payments",
            Map.of("paymentAccountId", manual, "amount", "100.00", "paidOn", "2026-10-20"))
        .andExpect(status().isCreated());
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-bank-leg-next-day",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-20",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-bank-leg-next-day", Map.of("billForecastDate", "2026-11"));
    sync();

    JsonNode matches =
        json(
            alice
                .get("/api/v1/internal-matches?status=PENDING")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    JsonNode paymentMatch = null;
    for (JsonNode candidate : matches.path("items")) {
      if ("CARD_PAYMENT".equals(candidate.path("kind").asString())) {
        paymentMatch = candidate;
      }
    }
    assertThat(paymentMatch).isNotNull();
    assertThat(paymentMatch.path("debit").path("id").asString()).isEqualTo(bankLeg);
    alice
        .post("/api/v1/internal-matches/" + paymentMatch.path("id").asString() + "/confirm", null)
        .andExpect(status().isOk());

    JsonNode pair = invoiceDetail(invoiceId).path("paymentPairs").get(0);
    Map<String, Object> same = new LinkedHashMap<>();
    same.put("manualPaymentId", pair.path("manualPaymentId").asString());
    same.put("importedPaymentId", pair.path("importedPaymentId").asString());
    same.put("decision", "SAME_PAYMENT");
    alice
        .post("/api/v1/invoices/" + invoiceId + "/payment-pairs/decision", same)
        .andExpect(status().isOk());

    JsonNode account =
        json(
            alice
                .get("/api/v1/accounts/" + manual)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(account.path("currentBalance").asString()).isEqualTo("400.00");
    JsonNode cash =
        json(
            alice
                .get("/api/v1/accounts/" + manual + "/cash-summary?from=2026-10-01&to=2026-10-31")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(cash.path("outflows").asString()).isEqualTo("100.00");
    JsonNode decided = invoiceDetail(invoiceId);
    assertThat(decided.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(decided.path("outstanding").asString()).isEqualTo("200.00");
  }

  @Test
  void ignorarCompraMantemFaturaExtratoESaldoENaoCriaDespesaSubstituta() throws Exception {
    String purchase = createCardTransaction("DEBIT", "80.00", "2026-10-10");
    createCardTransaction("DEBIT", "20.00", "2026-10-11");
    String invoiceId = invoiceIdForTransaction(purchase);
    JsonNode before = invoiceDetail(invoiceId);
    String totalBefore = before.path("total").asString();
    int itemCountBefore = before.path("items").size();

    alice
        .patch("/api/v1/transactions/" + purchase, Map.of("excludedFromAnalysis", true))
        .andExpect(status().isOk());

    JsonNode after = invoiceDetail(invoiceId);
    assertThat(after.path("total").asString()).isEqualTo(totalBefore);
    assertThat(after.path("items")).hasSize(itemCountBefore);
    JsonNode detail = findTransactionByDescription(transactions(), "Compra 80.00");
    assertThat(detail.path("excludedFromAnalysis").asBoolean()).isTrue();
    assertThat(totalBefore).isEqualTo("100.00");

    alice
        .patch("/api/v1/transactions/" + purchase, Map.of("excludedFromAnalysis", false))
        .andExpect(status().isOk());
    assertThat(invoiceDetail(invoiceId).path("total").asString()).isEqualTo(totalBefore);
  }

  @Test
  void totalExibidoVemDoBancoComDivergenciaDerivada() throws Exception {
    PLUGGY.addBill(
        "acc-card",
        new BillFixture("bill-total-bank", "2026-10-05", "2026-10-15", "830.00", "83.00"));
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-total-bank",
            "acc-card",
            "Compras conhecidas",
            "811.60",
            "2026-10-03",
            "POSTED",
            null));
    PLUGGY.setCreditCardMetadata("tx-total-bank", Map.of("billForecastDate", "2026-10"));
    sync();

    JsonNode invoice = invoiceForCycle("2026-09-06");
    String invoiceId = invoice.path("id").asString();
    // O total exibido é o do banco; a diferença com as compras conhecidas é derivada, não gravada.
    assertThat(invoice.path("total").asString()).isEqualTo("830.00");
    assertThat(invoice.path("totalSource").asString()).isEqualTo("PROVIDER_BILL");
    assertThat(invoice.path("providerBill").path("total").asString()).isEqualTo("830.00");
    assertThat(invoice.path("providerBill").path("totalDifference").asString()).isEqualTo("-18.40");

    // Uma nova leitura do detalhe devolve o mesmo valor do banco, sem total persistido à parte.
    JsonNode detail = invoiceDetail(invoiceId);
    assertThat(detail.path("total").asString()).isEqualTo("830.00");
    assertThat(detail.path("totalSource").asString()).isEqualTo("PROVIDER_BILL");
    assertThat(detail.path("providerBill").path("totalDifference").asString()).isEqualTo("-18.40");

    // O banco corrige o total da mesma Bill no próximo sync: o exibido acompanha sem ajuste manual.
    PLUGGY.setBills(
        "acc-card",
        List.of(new BillFixture("bill-total-bank", "2026-10-05", "2026-10-15", "840.00", "84.00")));
    sync();
    JsonNode updated = invoiceDetail(invoiceId);
    assertThat(updated.path("total").asString()).isEqualTo("840.00");
    assertThat(updated.path("providerBill").path("totalDifference").asString()).isEqualTo("-28.40");
  }

  @Test
  void totalLocalQuandoOBancoNaoInformaAFatura() throws Exception {
    createCardTransaction("DEBIT", "-100.00", "2026-10-20");

    JsonNode invoice = invoiceForCycle("2026-10-06");
    assertThat(invoice.path("total").asString()).isEqualTo("100.00");
    assertThat(invoice.path("totalSource").asString()).isEqualTo("LOCAL_ITEMS");
    assertThat(
            invoice.path("providerBill").isMissingNode() || invoice.path("providerBill").isNull())
        .isTrue();
  }

  @Test
  void faturaDoProvedorRecusaItemEPagamentoManualELocalAceita() throws Exception {
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-managed-purchase",
            "acc-card",
            "Compra do banco",
            "100.00",
            "2026-10-03",
            "POSTED",
            null));
    PLUGGY.setCreditCardMetadata("tx-managed-purchase", Map.of("billForecastDate", "2026-10"));
    sync();

    // Antes da Bill, a fatura é local e aceita o item manual.
    JsonNode local = invoiceForCycle("2026-09-06");
    String localId = local.path("id").asString();
    assertThat(local.path("totalSource").asString()).isEqualTo("LOCAL_ITEMS");
    String manualItemId =
        json(alice
                .post(
                    "/api/v1/invoices/" + localId + "/items",
                    Map.of(
                        "kind",
                        "INTEREST",
                        "reportingEffect",
                        "EXPENSE_INCREASE",
                        "description",
                        "Juros manual",
                        "amount",
                        "10.00",
                        "occurredOn",
                        "2026-10-04"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();

    // A Bill chega: o total passa a ser o do banco e as ações de item e pagamento manual fecham.
    PLUGGY.addBill(
        "acc-card", new BillFixture("bill-managed", "2026-10-05", "2026-10-15", "120.00", "12.00"));
    sync();

    JsonNode managed = invoiceForCycle("2026-09-06");
    String managedId = managed.path("id").asString();
    assertThat(managed.path("totalSource").asString()).isEqualTo("PROVIDER_BILL");
    assertThat(managed.path("total").asString()).isEqualTo("120.00");

    alice
        .post(
            "/api/v1/invoices/" + managedId + "/items",
            Map.of(
                "kind",
                "INTEREST",
                "reportingEffect",
                "EXPENSE_INCREASE",
                "description",
                "Juros manual",
                "amount",
                "10.00",
                "occurredOn",
                "2026-10-04"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("INVOICE_MANAGED_BY_PROVIDER"));

    alice
        .patch(
            "/api/v1/invoice-items/" + manualItemId,
            Map.of(
                "kind",
                "INTEREST",
                "reportingEffect",
                "EXPENSE_INCREASE",
                "description",
                "Juros revisado",
                "amount",
                "12.00",
                "occurredOn",
                "2026-10-04"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("INVOICE_MANAGED_BY_PROVIDER"));

    alice
        .delete("/api/v1/invoice-items/" + manualItemId)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("INVOICE_MANAGED_BY_PROVIDER"));

    alice
        .post(
            "/api/v1/invoices/" + managedId + "/payments",
            Map.of("paymentAccountId", bankId, "amount", "10.00", "paidOn", "2026-10-20"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("INVOICE_MANAGED_BY_PROVIDER"));

    JsonNode untouched = invoiceDetail(managedId);
    assertThat(untouched.path("paymentsTotal").asString()).isEqualTo("0.00");

    // Um cartão sem Bill continua com o ciclo atual: item e pagamento manuais funcionam.
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-local-purchase",
            "acc-card",
            "Compra do ciclo seguinte",
            "50.00",
            "2026-10-08",
            "POSTED",
            null));
    PLUGGY.setCreditCardMetadata("tx-local-purchase", Map.of("billForecastDate", "2026-11"));
    sync();

    JsonNode nextCycle = invoiceForCycle("2026-10-06");
    String nextId = nextCycle.path("id").asString();
    assertThat(nextCycle.path("totalSource").asString()).isEqualTo("LOCAL_ITEMS");

    alice
        .post(
            "/api/v1/invoices/" + nextId + "/items",
            Map.of(
                "kind",
                "INTEREST",
                "reportingEffect",
                "EXPENSE_INCREASE",
                "description",
                "Juros manual",
                "amount",
                "10.00",
                "occurredOn",
                "2026-10-09"))
        .andExpect(status().isCreated());
    alice
        .post(
            "/api/v1/invoices/" + nextId + "/payments",
            Map.of("paymentAccountId", bankId, "amount", "10.00", "paidOn", "2026-10-20"))
        .andExpect(status().isCreated());
    JsonNode updated = invoiceDetail(nextId);
    assertThat(updated.path("total").asString()).isEqualTo("60.00");
    assertThat(updated.path("paymentsTotal").asString()).isEqualTo("10.00");
  }

  /**
   * Itens e pagamentos de fatura alheia respondem 404 indistinguível do inexistente, nos dois
   * sentidos tocados pela F21 (leitura da fatura e ações de item e de pagamento).
   */
  @Test
  void itensEPagamentosDeFaturaAlheiaRespondem404Indistinguivel() throws Exception {
    createCardTransaction("DEBIT", "-100.00", "2026-10-03");
    JsonNode invoice = invoiceForCycle("2026-09-06");
    String invoiceId = invoice.path("id").asString();
    String itemId = invoiceDetail(invoiceId).path("items").get(0).path("id").asString();

    AuthTestClient bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob.register("bob.faturas.itens", "janela azul montanha serena")
        .login("bob.faturas.itens", "janela azul montanha serena");

    bob.get("/api/v1/invoices/" + invoiceId).andExpect(status().isNotFound());
    bob.post(
            "/api/v1/invoices/" + invoiceId + "/items",
            Map.of(
                "kind",
                "INTEREST",
                "reportingEffect",
                "EXPENSE_INCREASE",
                "description",
                "Juros",
                "amount",
                "10.00",
                "occurredOn",
                "2026-10-04"))
        .andExpect(status().isNotFound());
    bob.patch(
            "/api/v1/invoice-items/" + itemId,
            Map.of(
                "kind",
                "INTEREST",
                "reportingEffect",
                "EXPENSE_INCREASE",
                "description",
                "Juros",
                "amount",
                "10.00",
                "occurredOn",
                "2026-10-04"))
        .andExpect(status().isNotFound());
    bob.delete("/api/v1/invoice-items/" + itemId).andExpect(status().isNotFound());

    // O mesmo 404 de um identificador inexistente: nada revela a existência da fatura alheia.
    String inexistente = UUID.randomUUID().toString();
    bob.get("/api/v1/invoices/" + inexistente).andExpect(status().isNotFound());
    bob.delete("/api/v1/invoice-items/" + inexistente).andExpect(status().isNotFound());
  }

  private JsonNode invoiceForCycle(String cycleStart) throws Exception {
    for (JsonNode invoice : invoices().path("items")) {
      if (cycleStart.equals(invoice.path("cycleStart").asString())) {
        return invoice;
      }
    }
    throw new AssertionError("Fatura não encontrada: " + cycleStart + " em " + invoices());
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
                3))
        .andExpect(status().isCreated());
  }

  private String invoiceIdForTransaction(String transactionId) throws Exception {
    for (JsonNode transaction : transactions().path("items")) {
      if (transactionId.equals(transaction.path("id").asString())) {
        return transaction.path("invoiceId").asString();
      }
    }
    throw new AssertionError("Transação não encontrada: " + transactionId);
  }

  private int countItemsForTransaction(String transactionId) throws Exception {
    int count = 0;
    for (JsonNode invoice : invoices().path("items")) {
      for (JsonNode item : invoiceDetail(invoice.path("id").asString()).path("items")) {
        if (transactionId.equals(item.path("transactionId").asString())) {
          count++;
        }
      }
    }
    return count;
  }

  private void assertInstallmentTotals(String transactionId, String expectedAmount)
      throws Exception {
    int invoicesWithItem = 0;
    for (JsonNode invoice : invoices().path("items")) {
      JsonNode detail = invoiceDetail(invoice.path("id").asString());
      BigDecimal total = BigDecimal.ZERO;
      for (JsonNode item : detail.path("items")) {
        if (transactionId.equals(item.path("transactionId").asString())) {
          assertThat(item.path("amount").asString()).isEqualTo(expectedAmount);
          total = total.add(new BigDecimal(item.path("amount").asString()));
        }
      }
      if (total.signum() > 0) {
        assertThat(detail.path("total").asString()).isEqualTo(expectedAmount);
        invoicesWithItem++;
      }
    }
    assertThat(invoicesWithItem).isEqualTo(3);
  }

  @Test
  void cashSummaryDaContaManualSomaTransferenciaEPagamentoSemDuplaContagem() throws Exception {
    createCardTransaction("DEBIT", "-300.00", "2026-10-03");
    JsonNode invoice = invoiceForCycle("2026-09-06");
    String invoiceId = invoice.path("id").asString();
    String manual = createManualAccount("Carteira caixa", "500.00");
    String destination = createManualAccount("Reserva destino", "0.00");

    Map<String, Object> transfer = new LinkedHashMap<>();
    transfer.put("accountId", manual);
    transfer.put("type", "TRANSFER");
    transfer.put("postedOn", "2026-10-20");
    transfer.put("amount", "80.00");
    transfer.put("description", "Transferência interna");
    transfer.put("transferAccountId", destination);
    alice.post("/api/v1/transactions", transfer).andExpect(status().isCreated());

    JsonNode beforePayment = summary("from=2026-10-01&to=2026-10-31");
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payments",
            Map.of("paymentAccountId", manual, "amount", "20.00", "paidOn", "2026-10-20"))
        .andExpect(status().isCreated());

    JsonNode account =
        json(
            alice
                .get("/api/v1/accounts/" + manual)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(account.path("currentBalance").asString()).isEqualTo("400.00");
    assertThat(account.path("referenceBalance").asString()).isEqualTo("500.00");

    JsonNode cash =
        json(
            alice
                .get("/api/v1/accounts/" + manual + "/cash-summary?from=2026-10-01&to=2026-10-31")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(cash.path("currency").asString()).isEqualTo("BRL");
    assertThat(cash.path("inflows").asString()).isEqualTo("0.00");
    assertThat(cash.path("outflows").asString()).isEqualTo("100.00");
    assertThat(cash.path("net").asString()).isEqualTo("-100.00");
    assertThat(cash.path("coverage").asString()).isEqualTo("COMPLETE");

    JsonNode afterPayment = summary("from=2026-10-01&to=2026-10-31");
    assertThat(afterPayment.path("expenses").asString())
        .isEqualTo(beforePayment.path("expenses").asString());
    assertThat(afterPayment.path("periodResult").asString())
        .isEqualTo(beforePayment.path("periodResult").asString());
  }

  @Test
  void decisaoDeParManualImportadoPreservaEvidenciasEAlteraReconhecimento() throws Exception {
    createCardTransaction("DEBIT", "-300.00", "2026-10-03");
    JsonNode invoice = invoiceForCycle("2026-09-06");
    String invoiceId = invoice.path("id").asString();
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payments",
            Map.of("paymentAccountId", bankId, "amount", "100.00", "paidOn", "2026-10-20"))
        .andExpect(status().isCreated());
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-pair-imported",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-20",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-pair-imported", Map.of("billForecastDate", "2026-11"));
    sync();

    JsonNode initial = invoiceDetail(invoiceId);
    assertThat(initial.path("paymentsTotal").asString()).isEqualTo("200.00");
    assertThat(initial.path("outstanding").asString()).isEqualTo("100.00");
    assertThat(initial.path("payments")).hasSize(2);
    assertThat(initial.path("paymentPairs")).hasSize(1);
    JsonNode pair = initial.path("paymentPairs").get(0);
    assertThat(pair.path("status").asString()).isEqualTo("POSSIBLE");
    String manualPaymentId = pair.path("manualPaymentId").asString();
    String importedPaymentId = pair.path("importedPaymentId").asString();

    Map<String, Object> same = new LinkedHashMap<>();
    same.put("manualPaymentId", manualPaymentId);
    same.put("importedPaymentId", importedPaymentId);
    same.put("decision", "SAME_PAYMENT");
    same.put("reason", "Mesma liquidação confirmada pelo titular");
    JsonNode reconsidered =
        json(
            alice
                .post("/api/v1/invoices/" + invoiceId + "/payment-pairs/decision", same)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(reconsidered.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(reconsidered.path("outstanding").asString()).isEqualTo("200.00");
    assertThat(reconsidered.path("payments")).hasSize(2);
    assertThat(reconsidered.path("paymentPairs").get(0).path("status").asString())
        .isEqualTo("SAME_PAYMENT");

    // Reenvio da mesma decisão é idempotente e não cria crédito adicional.
    JsonNode replay =
        json(
            alice
                .post("/api/v1/invoices/" + invoiceId + "/payment-pairs/decision", same)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(replay.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(replay.path("paymentPairs").size()).isEqualTo(1);

    // Uma decisão diferente no mesmo par é conflito e não altera valores.
    Map<String, Object> distinct = new LinkedHashMap<>(same);
    distinct.put("decision", "DISTINCT_PAYMENTS");
    alice
        .post("/api/v1/invoices/" + invoiceId + "/payment-pairs/decision", distinct)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("PAYMENT_PAIR_ALREADY_DECIDED"));
    assertThat(invoiceDetail(invoiceId).path("paymentsTotal").asString()).isEqualTo("100.00");

    // Reimportação com valor diferente invalida a decisão sem apagar o histórico.
    PLUGGY.setTransactions(
        "acc-card",
        List.of(
            new TransactionFixture(
                "tx-pair-imported",
                "acc-card",
                "Pagamento recebido",
                "-90.00",
                "2026-10-20",
                "POSTED",
                "Credit card payment")));
    PLUGGY.setCreditCardMetadata("tx-pair-imported", Map.of("billForecastDate", "2026-11"));
    sync();
    JsonNode invalidated = invoiceDetail(invoiceId);
    assertThat(invalidated.path("paymentsTotal").asString()).isEqualTo("190.00");
    assertThat(invalidated.path("paymentPairs")).hasSize(1);
    assertThat(invalidated.path("paymentPairs").get(0).path("status").asString())
        .isEqualTo("SAME_PAYMENT");
    assertThat(invalidated.path("paymentPairs").get(0).path("invalidatedAt").isNull()).isFalse();

    // Outro titular não lê a fatura nem tenta decidir o par por ID.
    AuthTestClient bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob.register("bob.faturas", "janela azul montanha serena")
        .login("bob.faturas", "janela azul montanha serena");
    bob.get("/api/v1/invoices/" + invoiceId).andExpect(status().isNotFound());
    bob.post(
            "/api/v1/invoices/" + invoiceId + "/payment-pairs/decision",
            Map.of(
                "manualPaymentId", manualPaymentId,
                "importedPaymentId", importedPaymentId,
                "decision", "DISTINCT_PAYMENTS"))
        .andExpect(status().isNotFound());
  }

  @Test
  void confirmarMesmoPagamentoEmFaturaPagaSemCoberturaEhRejeitado() throws Exception {
    createCardTransaction("DEBIT", "-200.00", "2026-10-03");
    JsonNode invoice = invoiceForCycle("2026-09-06");
    String invoiceId = invoice.path("id").asString();
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payments",
            Map.of("paymentAccountId", bankId, "amount", "100.00", "paidOn", "2026-10-20"))
        .andExpect(status().isCreated());
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-pair-paid-imported",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-20",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-pair-paid-imported", Map.of("billForecastDate", "2026-11"));
    sync();
    JsonNode paid = invoiceDetail(invoiceId);
    assertThat(paid.path("status").asString()).isEqualTo("PAID");
    assertThat(paid.path("paymentsTotal").asString()).isEqualTo("200.00");
    JsonNode pair = paid.path("paymentPairs").get(0);

    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payment-pairs/decision",
            Map.of(
                "manualPaymentId",
                pair.path("manualPaymentId").asString(),
                "importedPaymentId",
                pair.path("importedPaymentId").asString(),
                "decision",
                "SAME_PAYMENT"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("PAYMENT_PAIR_COVERAGE_INSUFFICIENT"));

    JsonNode preserved = invoiceDetail(invoiceId);
    assertThat(preserved.path("status").asString()).isEqualTo("PAID");
    assertThat(preserved.path("paymentsTotal").asString()).isEqualTo("200.00");
    assertThat(preserved.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(preserved.path("paymentPairs").get(0).path("status").asString())
        .isEqualTo("POSSIBLE");
  }

  @Test
  void fechamentoVinteDeNovembroAlocaComprasNoCicloCorretoEVencimentoRelativo() throws Exception {
    updateProfile(20, 5, "5000.00");
    createCardTransaction("DEBIT", "-10.00", "2026-11-20");
    createCardTransaction("DEBIT", "-20.00", "2026-11-21");

    JsonNode invoices = invoices();
    JsonNode closingNovember = null;
    JsonNode closingDecember = null;
    for (JsonNode invoice : invoices.path("items")) {
      if ("2026-11-20".equals(invoice.path("closingDate").asString())) {
        closingNovember = invoice;
      }
      if ("2026-12-20".equals(invoice.path("closingDate").asString())) {
        closingDecember = invoice;
      }
    }
    assertThat(closingNovember).isNotNull();
    assertThat(closingNovember.path("cycleStart").asString()).isEqualTo("2026-10-21");
    assertThat(closingNovember.path("cycleEnd").asString()).isEqualTo("2026-11-20");
    assertThat(closingNovember.path("dueDate").asString()).isEqualTo("2026-12-05");
    assertThat(closingNovember.path("total").asString()).isEqualTo("10.00");

    assertThat(closingDecember).isNotNull();
    assertThat(closingDecember.path("cycleStart").asString()).isEqualTo("2026-11-21");
    assertThat(closingDecember.path("cycleEnd").asString()).isEqualTo("2026-12-20");
    assertThat(closingDecember.path("dueDate").asString()).isEqualTo("2027-01-05");
    assertThat(closingDecember.path("total").asString()).isEqualTo("20.00");

    // Vencimento no mesmo dia do fechamento permanece no mês; anterior cai no seguinte. O perfil
    // novo só se aplica a ciclos futuros, preservando as faturas já existentes.
    updateProfile(20, 20, "5000.00");
    createCardTransaction("DEBIT", "-40.00", "2026-12-21");
    JsonNode sameDayInvoice = invoiceForCycle("2026-12-21");
    assertThat(sameDayInvoice.path("closingDate").asString()).isEqualTo("2027-01-20");
    assertThat(sameDayInvoice.path("dueDate").asString()).isEqualTo("2027-01-20");

    updateProfile(20, 5, "5000.00");
    createCardTransaction("DEBIT", "-50.00", "2027-01-21");
    JsonNode beforeClosing = invoiceForCycle("2027-01-21");
    assertThat(beforeClosing.path("closingDate").asString()).isEqualTo("2027-02-20");
    assertThat(beforeClosing.path("dueDate").asString()).isEqualTo("2027-03-05");

    // Dia 31 ajusta para o último dia válido de fevereiro sem criar data inexistente.
    updateProfile(31, 31, "5000.00");
    createCardTransaction("DEBIT", "-30.00", "2027-02-28");
    JsonNode february = invoiceForCycle("2027-02-01");
    assertThat(february.path("closingDate").asString()).isEqualTo("2027-02-28");
    assertThat(february.path("dueDate").asString()).isEqualTo("2027-02-28");
  }

  @Test
  void pernaBancariaEfetivadaNaoDuplicaODebitoDoPagamentoImportado() throws Exception {
    String manual = createManualAccount("Conta perna bancária", "500.00");
    createCardTransaction("DEBIT", "-300.00", "2026-10-03");
    JsonNode invoice = invoiceForCycle("2026-09-06");
    String invoiceId = invoice.path("id").asString();

    // Três registros distintos da mesma jornada: o débito efetivado na conta, o pagamento manual
    // na mesma conta e o registro importado no cartão. O vínculo comprovado entre a perna bancária
    // e a liquidação é a correspondência interna confirmada com o crédito do cartão, combinada à
    // decisão SAME do par manual/importado.
    String bankLeg =
        json(alice
                .post(
                    "/api/v1/transactions",
                    Map.of(
                        "accountId",
                        manual,
                        "type",
                        "DEBIT",
                        "postedOn",
                        "2026-10-20",
                        "amount",
                        "-100.00",
                        "description",
                        "Pagamento fatura cartão"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payments",
            Map.of("paymentAccountId", manual, "amount", "100.00", "paidOn", "2026-10-20"))
        .andExpect(status().isCreated());
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-bank-leg-payment",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-20",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-bank-leg-payment", Map.of("billForecastDate", "2026-11"));
    sync();

    JsonNode matches =
        json(
            alice
                .get("/api/v1/internal-matches?status=PENDING")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    JsonNode paymentMatch = null;
    for (JsonNode candidate : matches.path("items")) {
      if ("CARD_PAYMENT".equals(candidate.path("kind").asString())) {
        paymentMatch = candidate;
      }
    }
    assertThat(paymentMatch).isNotNull();
    assertThat(paymentMatch.path("debit").path("id").asString()).isEqualTo(bankLeg);
    alice
        .post("/api/v1/internal-matches/" + paymentMatch.path("id").asString() + "/confirm", null)
        .andExpect(status().isOk());

    JsonNode paired = invoiceDetail(invoiceId);
    assertThat(paired.path("payments")).hasSize(2);
    assertThat(paired.path("paymentsTotal").asString()).isEqualTo("200.00");
    assertThat(paired.path("outstanding").asString()).isEqualTo("100.00");
    assertThat(summary("from=2026-10-01&to=2026-10-31").path("expenses").asString())
        .isEqualTo("300.00");
    JsonNode pair = paired.path("paymentPairs").get(0);
    assertThat(pair.path("status").asString()).isEqualTo("POSSIBLE");

    Map<String, Object> same = new LinkedHashMap<>();
    same.put("manualPaymentId", pair.path("manualPaymentId").asString());
    same.put("importedPaymentId", pair.path("importedPaymentId").asString());
    same.put("decision", "SAME_PAYMENT");
    alice
        .post("/api/v1/invoices/" + invoiceId + "/payment-pairs/decision", same)
        .andExpect(status().isOk());

    JsonNode account =
        json(
            alice
                .get("/api/v1/accounts/" + manual)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(account.path("referenceBalance").asString()).isEqualTo("500.00");
    assertThat(account.path("currentBalance").asString()).isEqualTo("400.00");
    JsonNode cash =
        json(
            alice
                .get("/api/v1/accounts/" + manual + "/cash-summary?from=2026-10-01&to=2026-10-31")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(cash.path("outflows").asString()).isEqualTo("100.00");
    assertThat(cash.path("net").asString()).isEqualTo("-100.00");

    JsonNode decided = invoiceDetail(invoiceId);
    assertThat(decided.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(decided.path("outstanding").asString()).isEqualTo("200.00");
    assertThat(decided.path("paymentPairs").get(0).path("status").asString())
        .isEqualTo("SAME_PAYMENT");
    assertThat(summary("from=2026-10-01&to=2026-10-31").path("expenses").asString())
        .isEqualTo("300.00");

    // Replay da decisão e da janela importada não cria débito, baixa ou despesa adicional.
    alice
        .post("/api/v1/invoices/" + invoiceId + "/payment-pairs/decision", same)
        .andExpect(status().isOk());
    sync();
    JsonNode replay = invoiceDetail(invoiceId);
    assertThat(replay.path("payments")).hasSize(2);
    assertThat(replay.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(replay.path("outstanding").asString()).isEqualTo("200.00");
    assertThat(summary("from=2026-10-01&to=2026-10-31").path("expenses").asString())
        .isEqualTo("300.00");
    assertThat(
            json(alice
                    .get("/api/v1/accounts/" + manual)
                    .andExpect(status().isOk())
                    .andReturn()
                    .getResponse()
                    .getContentAsString())
                .path("currentBalance")
                .asString())
        .isEqualTo("400.00");

    // Controle: um débito independente de mesmo valor e data não é o vínculo comprovado e deve
    // continuar contando uma única vez na conta e no caixa.
    alice
        .post(
            "/api/v1/transactions",
            Map.of(
                "accountId",
                manual,
                "type",
                "DEBIT",
                "postedOn",
                "2026-10-20",
                "amount",
                "-100.00",
                "description",
                "Débito independente"))
        .andExpect(status().isCreated());
    JsonNode withControl =
        json(
            alice
                .get("/api/v1/accounts/" + manual)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(withControl.path("referenceBalance").asString()).isEqualTo("500.00");
    assertThat(withControl.path("currentBalance").asString()).isEqualTo("300.00");
    JsonNode controlCash =
        json(
            alice
                .get("/api/v1/accounts/" + manual + "/cash-summary?from=2026-10-01&to=2026-10-31")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(controlCash.path("outflows").asString()).isEqualTo("200.00");
    assertThat(controlCash.path("net").asString()).isEqualTo("-200.00");
  }

  @Test
  void duasLiquidacoesDistintasPreservamOsDoisDebitosReconhecidos() throws Exception {
    String manual = createManualAccount("Conta duas liquidações", "500.00");
    createCardTransaction("DEBIT", "-300.00", "2026-10-03");
    JsonNode invoice = invoiceForCycle("2026-09-06");
    String invoiceId = invoice.path("id").asString();

    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payments",
            Map.of("paymentAccountId", manual, "amount", "100.00", "paidOn", "2026-10-20"))
        .andExpect(status().isCreated());
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-distinct-payment",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-20",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-distinct-payment", Map.of("billForecastDate", "2026-11"));
    sync();
    JsonNode pair = invoiceDetail(invoiceId).path("paymentPairs").get(0);

    Map<String, Object> distinct = new LinkedHashMap<>();
    distinct.put("manualPaymentId", pair.path("manualPaymentId").asString());
    distinct.put("importedPaymentId", pair.path("importedPaymentId").asString());
    distinct.put("decision", "DISTINCT_PAYMENTS");
    JsonNode decided =
        json(
            alice
                .post("/api/v1/invoices/" + invoiceId + "/payment-pairs/decision", distinct)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(decided.path("paymentsTotal").asString()).isEqualTo("200.00");
    assertThat(decided.path("outstanding").asString()).isEqualTo("100.00");
    assertThat(cardCreditBalance()).isEqualTo("0.00");
    assertThat(
            json(alice
                    .get("/api/v1/accounts/" + manual)
                    .andExpect(status().isOk())
                    .andReturn()
                    .getResponse()
                    .getContentAsString())
                .path("currentBalance")
                .asString())
        .isEqualTo("400.00");
    assertThat(summary("from=2026-10-01&to=2026-10-31").path("expenses").asString())
        .isEqualTo("300.00");
  }

  @Test
  void duasConfirmacoesConcorrentesDoMesmoParProduzemUmaDecisao() throws Exception {
    createCardTransaction("DEBIT", "-300.00", "2026-10-03");
    JsonNode invoice = invoiceForCycle("2026-09-06");
    String invoiceId = invoice.path("id").asString();
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payments",
            Map.of("paymentAccountId", bankId, "amount", "100.00", "paidOn", "2026-10-20"))
        .andExpect(status().isCreated());
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-pair-concurrent",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-20",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-pair-concurrent", Map.of("billForecastDate", "2026-11"));
    sync();
    JsonNode pair = invoiceDetail(invoiceId).path("paymentPairs").get(0);
    Map<String, Object> body =
        Map.of(
            "manualPaymentId", pair.path("manualPaymentId").asString(),
            "importedPaymentId", pair.path("importedPaymentId").asString(),
            "decision", "DISTINCT_PAYMENTS");
    AuthTestClient concurrent =
        new AuthTestClient(mockMvc, jsonMapper).csrf().login(ALICE, PASSWORD);
    CountDownLatch start = new CountDownLatch(1);
    ExecutorService executor = Executors.newFixedThreadPool(2);
    try {
      Future<Integer> first =
          executor.submit(
              () -> {
                start.await();
                return alice
                    .postWithHeader(
                        "/api/v1/invoices/" + invoiceId + "/payment-pairs/decision",
                        body,
                        "Idempotency-Key",
                        "pair-concurrent-a")
                    .andReturn()
                    .getResponse()
                    .getStatus();
              });
      Future<Integer> second =
          executor.submit(
              () -> {
                start.await();
                return concurrent
                    .postWithHeader(
                        "/api/v1/invoices/" + invoiceId + "/payment-pairs/decision",
                        body,
                        "Idempotency-Key",
                        "pair-concurrent-b")
                    .andReturn()
                    .getResponse()
                    .getStatus();
              });
      start.countDown();
      List<Integer> statuses = List.of(first.get(), second.get());
      assertThat(statuses).allMatch(status -> status == 200 || status == 409);
      assertThat(statuses).contains(200);
    } finally {
      executor.shutdownNow();
    }
    JsonNode decided = invoiceDetail(invoiceId);
    assertThat(decided.path("paymentsTotal").asString()).isEqualTo("200.00");
    assertThat(decided.path("paymentPairs")).hasSize(1);
  }

  @Test
  void parSobrepostoNaoReutilizaOPagamentoJaDecidido() throws Exception {
    createCardTransaction("DEBIT", "-400.00", "2026-10-03");
    JsonNode invoice = invoiceForCycle("2026-09-06");
    String invoiceId = invoice.path("id").asString();
    for (String amount : List.of("100.00", "100.00")) {
      alice
          .post(
              "/api/v1/invoices/" + invoiceId + "/payments",
              Map.of("paymentAccountId", bankId, "amount", amount, "paidOn", "2026-10-20"))
          .andExpect(status().isCreated());
    }
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-pair-overlap",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-20",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-pair-overlap", Map.of("billForecastDate", "2026-11"));
    sync();

    JsonNode pairs = invoiceDetail(invoiceId).path("paymentPairs");
    assertThat(pairs.size()).isGreaterThanOrEqualTo(2);
    JsonNode first = pairs.get(0);
    JsonNode second = pairs.get(1);
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payment-pairs/decision",
            Map.of(
                "manualPaymentId", first.path("manualPaymentId").asString(),
                "importedPaymentId", second.path("manualPaymentId").asString(),
                "decision", "DISTINCT_PAYMENTS"))
        .andExpect(status().isUnprocessableEntity());
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payment-pairs/decision",
            Map.of(
                "manualPaymentId", first.path("manualPaymentId").asString(),
                "importedPaymentId", first.path("importedPaymentId").asString(),
                "decision", "DISTINCT_PAYMENTS"))
        .andExpect(status().isOk());

    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payment-pairs/decision",
            Map.of(
                "manualPaymentId", second.path("manualPaymentId").asString(),
                "importedPaymentId", second.path("importedPaymentId").asString(),
                "decision", "DISTINCT_PAYMENTS"))
        .andExpect(status().isConflict());

    JsonNode after = invoiceDetail(invoiceId);
    assertThat(after.path("paymentsTotal").asString()).isEqualTo("300.00");
    assertThat(after.path("outstanding").asString()).isEqualTo("100.00");
  }

  @Test
  void reavaliacaoDaOrigemInvalidaDecisaoDoParERestauraPaRevisao() throws Exception {
    createCardTransaction("DEBIT", "-300.00", "2026-10-03");
    JsonNode invoice = invoiceForCycle("2026-09-06");
    String invoiceId = invoice.path("id").asString();
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payments",
            Map.of("paymentAccountId", bankId, "amount", "100.00", "paidOn", "2026-10-20"))
        .andExpect(status().isCreated());
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-pair-lifecycle",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-20",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-pair-lifecycle", Map.of("billForecastDate", "2026-11"));
    sync();

    JsonNode pair = invoiceDetail(invoiceId).path("paymentPairs").get(0);
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payment-pairs/decision",
            Map.of(
                "manualPaymentId", pair.path("manualPaymentId").asString(),
                "importedPaymentId", pair.path("importedPaymentId").asString(),
                "decision", "SAME_PAYMENT"))
        .andExpect(status().isOk());
    assertThat(invoiceDetail(invoiceId).path("paymentsTotal").asString()).isEqualTo("100.00");

    // Origem deixa de valer: pagamento é revertido e a decisão vira histórico invalidado.
    PLUGGY.setTransactions(
        "acc-card",
        List.of(
            new TransactionFixture(
                "tx-pair-lifecycle",
                "acc-card",
                "Pagamento recebido",
                "-100.00",
                "2026-10-20",
                "PENDING",
                "Credit card payment")));
    PLUGGY.setCreditCardMetadata("tx-pair-lifecycle", Map.of("billForecastDate", "2026-11"));
    sync();
    JsonNode suspended = invoiceDetail(invoiceId);
    assertThat(suspended.path("paymentsTotal").asString()).isEqualTo("100.00");
    assertThat(suspended.path("paymentPairs")).hasSize(1);
    assertThat(suspended.path("paymentPairs").get(0).path("invalidatedAt").isNull()).isFalse();

    // Restauração confirma a evidência, mas não reativa a decisão: o par volta a POSSIBLE.
    PLUGGY.setTransactions(
        "acc-card",
        List.of(
            new TransactionFixture(
                "tx-pair-lifecycle",
                "acc-card",
                "Pagamento recebido",
                "-100.00",
                "2026-10-20",
                "POSTED",
                "Credit card payment")));
    PLUGGY.setCreditCardMetadata("tx-pair-lifecycle", Map.of("billForecastDate", "2026-11"));
    sync();
    JsonNode restored = invoiceDetail(invoiceId);
    assertThat(restored.path("paymentsTotal").asString()).isEqualTo("200.00");
    assertThat(restored.path("paymentPairs")).hasSize(2);
    boolean hasInvalidatedDecision = false;
    boolean hasPossibleAgain = false;
    for (JsonNode candidate : restored.path("paymentPairs")) {
      if ("SAME_PAYMENT".equals(candidate.path("status").asString())
          && !candidate.path("invalidatedAt").isNull()) {
        hasInvalidatedDecision = true;
      }
      if ("POSSIBLE".equals(candidate.path("status").asString())) {
        hasPossibleAgain = true;
      }
    }
    assertThat(hasInvalidatedDecision).isTrue();
    assertThat(hasPossibleAgain).isTrue();
  }

  @Test
  void coberturaDeFaturaPagaConsomeCreditoPorVencimentoEAceitaBillParcial() throws Exception {
    String manual = createManualAccount("Conta cobertura", "1000.00");
    createCardTransaction("DEBIT", "-100.00", "2026-07-10");
    createCardTransaction("DEBIT", "-100.00", "2026-08-10");
    createCardTransaction("DEBIT", "-200.00", "2026-09-10");
    String first = invoiceForCycle("2026-07-06").path("id").asString();
    String second = invoiceForCycle("2026-08-06").path("id").asString();
    String third = invoiceForCycle("2026-09-06").path("id").asString();

    // 250 quita 100 e gera 150 de crédito; o ciclo seguinte consome 100 e deixa 50.
    alice
        .post(
            "/api/v1/invoices/" + first + "/payments",
            Map.of("paymentAccountId", manual, "amount", "250.00", "paidOn", "2026-10-01"))
        .andExpect(status().isCreated());
    assertThat(invoiceDetail(second).path("status").asString()).isEqualTo("PAID");
    assertThat(invoiceDetail(second).path("appliedCredit").asString()).isEqualTo("100.00");

    alice
        .post(
            "/api/v1/invoices/" + third + "/payments",
            Map.of("paymentAccountId", bankId, "amount", "100.00", "paidOn", "2026-10-20"))
        .andExpect(status().isCreated());
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-coverage-imported",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-20",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-coverage-imported", Map.of("billForecastDate", "2026-10"));
    sync();

    JsonNode paid = invoiceDetail(third);
    assertThat(paid.path("status").asString()).isEqualTo("PAID");
    assertThat(paid.path("paymentsTotal").asString()).isEqualTo("200.00");
    JsonNode pair = paid.path("paymentPairs").get(0);
    Map<String, Object> same = new LinkedHashMap<>();
    same.put("manualPaymentId", pair.path("manualPaymentId").asString());
    same.put("importedPaymentId", pair.path("importedPaymentId").asString());
    same.put("decision", "SAME_PAYMENT");

    // Crédito remanescente de 50 não cobre os 200: a decisão é rejeitada sem efeitos.
    alice
        .post("/api/v1/invoices/" + third + "/payment-pairs/decision", same)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("PAYMENT_PAIR_COVERAGE_INSUFFICIENT"));
    JsonNode preserved = invoiceDetail(third);
    assertThat(preserved.path("status").asString()).isEqualTo("PAID");
    assertThat(preserved.path("paymentsTotal").asString()).isEqualTo("200.00");
    assertThat(preserved.path("paymentPairs").get(0).path("status").asString())
        .isEqualTo("POSSIBLE");

    // Bill parcial de 150 + crédito de 50 completam a cobertura sem reabrir a fatura.
    PLUGGY.addBill(
        "acc-card",
        new BillFixture("bill-coverage-c", "2026-10-05", "2026-10-15", "200.00", "20.00"));
    PLUGGY.addBill(
        "acc-card",
        new BillFixture("bill-coverage-next", "2026-11-05", "2026-11-15", "0.00", "0.00"));
    PLUGGY.addBillPayment(
        "acc-card",
        "bill-coverage-next",
        new BillPaymentFixture(
            "bill-coverage-payment", "2026-10-20", "150.00", "PIX", "PARTIAL_PAYMENT"));
    sync();

    JsonNode covered = invoiceDetail(third);
    assertThat(covered.path("providerBill").path("paymentsTotal").asString())
        .withFailMessage(covered.path("providerBill").toString())
        .isEqualTo("150.00");
    JsonNode decided =
        json(
            alice
                .post("/api/v1/invoices/" + third + "/payment-pairs/decision", same)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(decided.path("status").asString()).isEqualTo("PAID");
    assertThat(decided.path("paymentsTotal").asString()).isEqualTo("150.00");
    assertThat(decided.path("appliedCredit").asString()).isEqualTo("50.00");
    assertThat(decided.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(decided.path("paymentPairs").get(0).path("status").asString())
        .isEqualTo("SAME_PAYMENT");
  }

  @Test
  void tresIntencoesSucessivasQuitamFaturaSemDuplicarContaOuConsumo() throws Exception {
    String manual = createManualAccount("Conta pagamentos", "1000.00");
    createCardTransaction("DEBIT", "-300.00", "2026-10-03");
    JsonNode invoice = invoiceForCycle("2026-09-06");
    String invoiceId = invoice.path("id").asString();

    for (String amount : List.of("100.00", "60.00", "140.00")) {
      alice
          .post(
              "/api/v1/invoices/" + invoiceId + "/payments",
              Map.of("paymentAccountId", manual, "amount", amount, "paidOn", "2026-10-20"))
          .andExpect(status().isCreated());
    }

    JsonNode detail = invoiceDetail(invoiceId);
    assertThat(detail.path("status").asString()).isEqualTo("PAID");
    assertThat(detail.path("total").asString()).isEqualTo("300.00");
    assertThat(detail.path("paymentsTotal").asString()).isEqualTo("300.00");
    assertThat(detail.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(detail.path("payments")).hasSize(3);

    JsonNode account =
        json(
            alice
                .get("/api/v1/accounts/" + manual)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(account.path("currentBalance").asString()).isEqualTo("700.00");

    JsonNode summary = summary("from=2026-10-01&to=2026-10-31");
    assertThat(summary.path("expenses").asString()).isEqualTo("300.00");

    // Reimportar a janela não cria nova intenção nem altera conta, fatura ou consumo.
    sync();
    JsonNode replay = invoiceDetail(invoiceId);
    assertThat(replay.path("payments")).hasSize(3);
    assertThat(replay.path("paymentsTotal").asString()).isEqualTo("300.00");
    assertThat(summary("from=2026-10-01&to=2026-10-31").path("expenses").asString())
        .isEqualTo("300.00");
    assertThat(
            json(alice
                    .get("/api/v1/accounts/" + manual)
                    .andExpect(status().isOk())
                    .andReturn()
                    .getResponse()
                    .getContentAsString())
                .path("currentBalance")
                .asString())
        .isEqualTo("700.00");
  }

  @Test
  void tresIntencoesComCompraParceladaMantemConsumoEDetalhamentoIguais() throws Exception {
    String manual = createManualAccount("Conta parcelada", "1000.00");
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-900-imported",
            "acc-card",
            "Compra parcelada 900",
            "900.00",
            "2026-10-03",
            "POSTED",
            null));
    PLUGGY.setCreditCardMetadata("tx-900-imported", Map.of("billForecastDate", "2026-09"));
    sync();
    JsonNode imported = findTransactionByDescription(transactions(), "Compra parcelada 900");
    String transactionId = imported.path("id").asString();
    String firstInvoiceId = imported.path("invoiceId").asString();
    createInstallmentPlan(
        firstInvoiceId, transactionId, "Compra parcelada 900", "300.00", "2026-10-03");

    JsonNode first = invoiceForCycle("2026-08-06");
    JsonNode second = invoiceForCycle("2026-09-06");
    JsonNode third = invoiceForCycle("2026-10-06");
    assertThat(first.path("total").asString()).isEqualTo("300.00");
    assertThat(second.path("total").asString()).isEqualTo("300.00");
    assertThat(third.path("total").asString()).isEqualTo("300.00");
    Map<String, String> installmentIds = new LinkedHashMap<>();
    int expectedNumber = 1;
    for (JsonNode invoice : List.of(first, second, third)) {
      JsonNode item = invoiceDetail(invoice.path("id").asString()).path("items").get(0);
      assertThat(item.path("transactionId").asString()).isEqualTo(transactionId);
      assertThat(item.path("amount").asString()).isEqualTo("300.00");
      assertThat(item.path("installmentNumber").asInt()).isEqualTo(expectedNumber++);
      assertThat(item.path("totalInstallments").asInt()).isEqualTo(3);
      installmentIds.put(invoice.path("cycleStart").asString(), item.path("id").asString());
    }

    String firstId = first.path("id").asString();
    for (String amount : List.of("100.00", "60.00", "140.00")) {
      alice
          .post(
              "/api/v1/invoices/" + firstId + "/payments",
              Map.of("paymentAccountId", manual, "amount", amount, "paidOn", "2026-10-20"))
          .andExpect(status().isCreated());
    }

    JsonNode paid = invoiceDetail(firstId);
    assertThat(paid.path("status").asString()).isEqualTo("PAID");
    assertThat(paid.path("total").asString()).isEqualTo("300.00");
    assertThat(paid.path("paymentsTotal").asString()).isEqualTo("300.00");
    assertThat(paid.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(paid.path("payments")).hasSize(3);

    JsonNode account =
        json(
            alice
                .get("/api/v1/accounts/" + manual)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(account.path("currentBalance").asString()).isEqualTo("700.00");

    BigDecimal consumption = BigDecimal.ZERO;
    for (JsonNode invoice : invoices().path("items")) {
      for (JsonNode item : invoiceDetail(invoice.path("id").asString()).path("items")) {
        if (transactionId.equals(item.path("transactionId").asString())) {
          consumption = consumption.add(new BigDecimal(item.path("amount").asString()));
        }
      }
    }
    assertThat(consumption).isEqualByComparingTo("900.00");
    assertThat(summary("from=2026-08-01&to=2026-11-30").path("expenses").asString())
        .isEqualTo("900.00");

    // Reprocessar a mesma janela importada preserva identidades, parcelas e consumo.
    sync();
    for (JsonNode invoice : invoices().path("items")) {
      String cycle = invoice.path("cycleStart").asString();
      if (!installmentIds.containsKey(cycle)) {
        continue;
      }
      JsonNode item = invoiceDetail(invoice.path("id").asString()).path("items").get(0);
      assertThat(item.path("id").asString()).isEqualTo(installmentIds.get(cycle));
      assertThat(item.path("amount").asString()).isEqualTo("300.00");
      assertThat(item.path("transactionId").asString()).isEqualTo(transactionId);
    }
    assertThat(invoiceDetail(firstId).path("payments")).hasSize(3);
    assertThat(invoiceDetail(firstId).path("outstanding").asString()).isEqualTo("0.00");
    assertThat(summary("from=2026-08-01&to=2026-11-30").path("expenses").asString())
        .isEqualTo("900.00");
  }

  @Test
  void pagamentoDeCentavoAcimaDoTotalViraCreditoSemReabrirFatura() throws Exception {
    createCardTransaction("DEBIT", "-100.00", "2026-10-03");
    JsonNode invoice = invoiceForCycle("2026-09-06");
    alice
        .post(
            "/api/v1/invoices/" + invoice.path("id").asString() + "/payments",
            Map.of("paymentAccountId", bankId, "amount", "100.01", "paidOn", "2026-10-20"))
        .andExpect(status().isCreated());

    JsonNode detail = invoiceDetail(invoice.path("id").asString());
    assertThat(detail.path("status").asString()).isEqualTo("PAID");
    assertThat(detail.path("paymentsTotal").asString()).isEqualTo("100.01");
    assertThat(detail.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(cardCreditBalance()).isEqualTo("0.01");
  }

  @Test
  void faturaPagaAceitaMesmoPagamentoQuandoABillComprovaACobertura() throws Exception {
    createCardTransaction("DEBIT", "-200.00", "2026-10-03");
    JsonNode invoice = invoiceForCycle("2026-09-06");
    String invoiceId = invoice.path("id").asString();
    alice
        .post(
            "/api/v1/invoices/" + invoiceId + "/payments",
            Map.of("paymentAccountId", bankId, "amount", "100.00", "paidOn", "2026-10-20"))
        .andExpect(status().isCreated());
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-pair-bill-imported",
            "acc-card",
            "Pagamento recebido",
            "-100.00",
            "2026-10-20",
            "POSTED",
            "Credit card payment"));
    PLUGGY.setCreditCardMetadata("tx-pair-bill-imported", Map.of("billForecastDate", "2026-11"));
    sync();
    assertThat(invoiceDetail(invoiceId).path("payments")).hasSize(2);

    // A Bill posterior comprova os R$ 200 pagos no ciclo, sem criar uma terceira liquidação local.
    PLUGGY.addBill(
        "acc-card",
        new BillFixture("bill-paid-oct", "2026-10-05", "2026-10-15", "200.00", "20.00"));
    PLUGGY.addBill(
        "acc-card", new BillFixture("bill-paid-nov", "2026-11-05", "2026-11-15", "0.00", "0.00"));
    PLUGGY.addBillPayment(
        "acc-card",
        "bill-paid-nov",
        new BillPaymentFixture(
            "bill-paid-coverage", "2026-10-20", "200.00", "PIX", "FULL_PAYMENT"));
    sync();

    JsonNode paid = invoiceDetail(invoiceId);
    assertThat(paid.path("status").asString()).isEqualTo("PAID");
    assertThat(paid.path("paymentsTotal").asString()).isEqualTo("200.00");
    assertThat(paid.path("providerBill").path("localPayments").asString()).isEqualTo("200.00");
    assertThat(paid.path("providerBill").path("paymentsTotal").asString()).isEqualTo("200.00");
    JsonNode pair = paid.path("paymentPairs").get(0);

    JsonNode decided =
        json(
            alice
                .post(
                    "/api/v1/invoices/" + invoiceId + "/payment-pairs/decision",
                    Map.of(
                        "manualPaymentId",
                        pair.path("manualPaymentId").asString(),
                        "importedPaymentId",
                        pair.path("importedPaymentId").asString(),
                        "decision",
                        "SAME_PAYMENT"))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(decided.path("status").asString()).isEqualTo("PAID");
    assertThat(decided.path("paymentsTotal").asString()).isEqualTo("200.00");
    assertThat(decided.path("outstanding").asString()).isEqualTo("0.00");
    assertThat(decided.path("providerBill").path("localPayments").asString()).isEqualTo("100.00");
    assertThat(decided.path("paymentPairs").get(0).path("status").asString())
        .isEqualTo("SAME_PAYMENT");
  }

  private String createManualAccount(String alias, String referenceBalance) throws Exception {
    return json(alice
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", "CASH",
                    "alias", alias,
                    "referenceBalance", referenceBalance,
                    "referenceDate", "2026-10-01T12:00:00Z",
                    "currency", "BRL"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private void sync() throws Exception {
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("invoice-it", "invoice-it");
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

  private static JsonNode findTransactionByDescription(JsonNode transactions, String description) {
    for (JsonNode item : transactions.path("items")) {
      if (description.equals(item.path("description").asString())) {
        return item;
      }
    }
    throw new AssertionError("Transação não encontrada: " + description);
  }

  private JsonNode updateProfile(int closing, int due, String limit) throws Exception {
    return json(
        alice
            .put(
                "/api/v1/cards/" + cardId + "/profile",
                Map.of("closingDay", closing, "dueDay", due, "creditLimit", limit))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private void configureCycle(int closing, int due, String limit) throws Exception {
    updateProfile(closing, due, limit);
  }

  private String createCardTransaction(String type, String amount, String postedOn)
      throws Exception {
    Map<String, Object> request = new LinkedHashMap<>();
    request.put("accountId", cardId);
    request.put("type", type);
    request.put("postedOn", postedOn);
    request.put("amount", amount);
    request.put("description", "Compra " + amount);
    return json(alice
            .post("/api/v1/transactions", request)
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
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

  private JsonNode invoiceDetail(String invoiceId) throws Exception {
    return json(
        alice
            .get("/api/v1/invoices/" + invoiceId)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private String cardCreditBalance() throws Exception {
    return json(alice
            .get("/api/v1/accounts/" + cardId)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("cardProfile")
        .path("creditBalance")
        .asString();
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

  private JsonNode transactions() throws Exception {
    return json(
        alice
            .get("/api/v1/transactions?limit=100")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private static JsonNode findItem(JsonNode items, String kind) {
    for (JsonNode item : items) {
      if (kind.equals(item.path("kind").asString())) {
        return item;
      }
    }
    throw new AssertionError("Item não encontrado: " + kind);
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}
