package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.connections.application.SyncJobService;
import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.invoices.application.InvoiceBillMergeService;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PluggyStub.BillFixture;
import com.deltafinance.support.PluggyStub.BillPaymentFixture;
import com.deltafinance.support.PluggyStub.TransactionFixture;
import com.deltafinance.support.PostgresTestBase;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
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
 * F30 (ADR-0027): no cartão importado a fatura do vencimento é a Bill do banco.
 *
 * <p>O perfil do cartão fecha no dia 20, mas as Bills fecham no dia 5: um ciclo inferido pelo
 * perfil nunca coincidiria com o do banco. Cobre o invariante "total da Bill = total exibido", os
 * cenários da spec 016 (vários ciclos locais no mesmo mês, parcela, estorno e pagamento parcial) e
 * a fusão das faturas inferidas (idempotência, simulação sem escrita).
 */
@AutoConfigureMockMvc
class BillInvoiceIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.billinvoice";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-billinvoice";
  private static final String ITEM = "item-billinvoice";
  private static final String CARD = "acc-billinvoice-card";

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
  @Autowired private InvoiceBillMergeService mergeService;

  private AuthTestClient alice;
  private String cardId;
  private UUID userId;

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
            "Cartão fatura do banco",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-10-20",
                "balanceDueDate", "2026-10-30",
                "creditLimit", "5000.00")));
    PLUGGY.addBill(
        CARD, new BillFixture("bill-2026-09", "2026-09-05", "2026-09-15", "100.00", "10.00"));
    PLUGGY.addBill(
        CARD, new BillFixture("bill-2026-10", "2026-10-05", "2026-10-15", "110.00", "11.00"));
    PLUGGY.addBill(
        CARD, new BillFixture("bill-2026-11", "2026-11-05", "2026-11-15", "0.00", "0.00"));
    // Pagamento parcial de 50 da Bill de outubro, lançado na Bill seguinte.
    PLUGGY.addBillPayment(
        CARD,
        "bill-2026-11",
        new BillPaymentFixture("bill-payment-1", "2026-10-10", "50.00", "PIX", "PARTIAL_PAYMENT"));

    // Sem billForecastDate: a janela de fechamento da Bill decide, não o ciclo do perfil.
    purchase("tx-sep", "Compra de setembro", "100.00", "2026-09-03", null);
    purchase("tx-oct-a", "Compra de outubro A", "60.00", "2026-09-10", null);
    purchase("tx-oct-b", "Compra de outubro B", "40.00", "2026-09-25", null);
    // Parcela e estorno com o mês da Bill informado pelo provedor.
    purchase("tx-oct-installment", "Compra parcelada", "30.00", "2026-09-28", "2026-10");
    PLUGGY.setInstallments("tx-oct-installment", 2, 3);
    purchase("tx-oct-refund", "Estorno de loja", "-20.00", "2026-09-29", "2026-10");
    // Muito antes da primeira Bill: não pertence a nenhuma janela, segue o ciclo local.
    purchase("tx-old", "Compra antiga", "15.00", "2026-01-10", null);

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
    alice.post("/api/v1/connections", Map.of("itemId", ITEM)).andExpect(status().isCreated());
    for (JsonNode account : json("/api/v1/accounts").path("items")) {
      if ("Cartão fatura do banco".equals(account.path("alias").asString())) {
        cardId = account.path("id").asString();
      }
    }
    assertThat(cardId).isNotBlank();
    userId =
        jdbcTemplate.queryForObject(
            "select user_id from financial_account where id = ?::uuid", UUID.class, cardId);
  }

  private void purchase(String id, String description, String amount, String date, String month) {
    PLUGGY.addTransaction(
        CARD, new TransactionFixture(id, CARD, description, amount, date, "POSTED", "Groceries"));
    if (month != null) {
      PLUGGY.setCreditCardMetadata(id, Map.of("billForecastDate", month));
    }
  }

  @Test
  void umaFaturaPorVencimentoEOTotalExibidoEOTotalDaBill() throws Exception {
    JsonNode invoices = invoices();
    Set<String> dueDates = new HashSet<>();
    for (JsonNode invoice : invoices) {
      assertThat(dueDates.add(invoice.path("dueDate").asString()))
          .as("uma fatura por vencimento: %s", invoice.path("dueDate").asString())
          .isTrue();
      JsonNode bill = detail(invoice).path("providerBill");
      if (!bill.isMissingNode() && !bill.isNull()) {
        // Invariante: o total exibido é o da Bill, sem total paralelo nem diferença.
        assertThat(invoice.path("total").asString()).isEqualTo(bill.path("total").asString());
        assertThat(invoice.path("totalSource").asString()).isEqualTo("PROVIDER_BILL");
        if (!invoice.path("officialOnly").asBoolean()) {
          assertThat(bill.path("totalDifference").asString()).isEqualTo("0.00");
        }
      }
    }
    JsonNode september = byDue(invoices, "2026-09-15");
    JsonNode october = byDue(invoices, "2026-10-15");
    assertThat(september.path("closingDate").asString()).isEqualTo("2026-09-05");
    assertThat(october.path("closingDate").asString()).isEqualTo("2026-10-05");
    assertThat(september.path("total").asString()).isEqualTo("100.00");
    assertThat(october.path("total").asString()).isEqualTo("110.00");
    // A partir da primeira Bill só existem os vencimentos das Bills (nada do perfil, dia 30).
    assertThat(dueDates)
        .filteredOn(due -> due.compareTo("2026-09-01") >= 0)
        .containsExactlyInAnyOrder("2026-09-15", "2026-10-15", "2026-11-15");
    // Compra antiga fora de qualquer janela: ciclo local, sem Bill.
    boolean localOnly = false;
    for (JsonNode invoice : invoices) {
      localOnly |=
          "LOCAL".equals(invoice.path("source").asString())
              && detail(invoice).path("providerBill").isNull();
    }
    assertThat(localOnly).isTrue();
  }

  @Test
  void compraVinculadaPelaJanelaDaBillParcelaEstornoEPagamentoParcial() throws Exception {
    JsonNode october = detail(byDue(invoices(), "2026-10-15"));
    JsonNode detail = october;
    Set<String> descriptions = new HashSet<>();
    for (JsonNode item : detail.path("items")) {
      descriptions.add(item.path("description").asString());
    }
    assertThat(descriptions)
        .containsExactlyInAnyOrder(
            "Compra de outubro A", "Compra de outubro B", "Compra parcelada", "Estorno de loja");
    assertThat(october.path("providerBill").path("totalDifference").asString()).isEqualTo("0.00");
    // Pagamento parcial oficial de 50: pago 50, restante 60.
    assertThat(october.path("paymentsTotal").asString()).isEqualTo("50.00");
    assertThat(october.path("outstanding").asString()).isEqualTo("60.00");
    JsonNode september = byDue(invoices(), "2026-09-15");
    JsonNode septemberItems = json("/api/v1/invoices/" + september.path("id").asString());
    assertThat(septemberItems.path("items")).hasSize(1);
  }

  @Test
  void visaoGeralExpoeFaturaDoMesLimiteDisponivelEAtrasoSemProviderBill() throws Exception {
    JsonNode card = null;
    for (JsonNode item : json("/api/v1/cards/overview").path("items")) {
      if (cardId.equals(item.path("accountId").asString())) {
        card = item;
      }
    }
    assertThat(card).isNotNull();
    JsonNode summary = card.path("invoiceSummary");
    assertThat(summary.isObject()).isTrue();
    // Invariante: o valor da fatura do mês é o total exibido da própria fatura (o da Bill).
    JsonNode same = byDue(invoices(), summary.path("dueDate").asString());
    assertThat(summary.path("amount").asString()).isEqualTo(same.path("total").asString());
    assertThat(summary.path("status").asString()).isEqualTo(same.path("status").asString());
    assertThat(card.path("availableLimit").asString()).isNotBlank();
    // Setembro e outubro venceram sem quitação integral: o alerta de atraso aparece.
    assertThat(new java.math.BigDecimal(card.path("overdueAmount").asString()).signum())
        .isPositive();
    for (String key : new String[] {"currentInvoice", "latestInvoice", "nextDueInvoice"}) {
      if (card.path(key).isObject()) {
        assertThat(card.path(key).path("providerBill").isNull()).isTrue();
      }
    }
  }

  @Test
  void fusaoReVinculaIdempotenteESimulacaoNaoEscreve() throws Exception {
    JsonNode october = byDue(invoices(), "2026-10-15");
    String survivor = october.path("id").asString();
    UUID itemId =
        jdbcTemplate.queryForObject(
            "select id from invoice_item where invoice_id = ?::uuid and removed_at is null"
                + " order by id limit 1",
            UUID.class,
            survivor);
    // Fatura inferida duplicada: mesmo vencimento, outro ciclo e fechamento.
    UUID clone = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into invoice (id, user_id, card_account_id, cycle_start, cycle_end, closing_date,"
            + " due_date, status, has_adjustments, adjustment_count, total_enc, payments_total_enc,"
            + " outstanding_enc, applied_credit_enc, source, created_at, updated_at, version)"
            + " select ?, user_id, card_account_id, cycle_start - 10, cycle_end - 10,"
            + " closing_date - 10, due_date, status, false, 0, total_enc, payments_total_enc,"
            + " outstanding_enc, applied_credit_enc, source, now(), now(), 0"
            + " from invoice where id = ?::uuid",
        clone,
        survivor);
    jdbcTemplate.update("update invoice_item set invoice_id = ? where id = ?", clone, itemId);
    int invoicesBefore = count("invoice");

    InvoiceBillMergeService.Report dry = mergeService.mergeUser(userId, true);
    assertThat(dry.dryRun()).isTrue();
    assertThat(dry.groups()).isEqualTo(1);
    assertThat(dry.invoicesRemoved()).isEqualTo(1);
    assertThat(dry.itemsRelinked()).isEqualTo(1);
    // Simulação não escreve.
    assertThat(count("invoice")).isEqualTo(invoicesBefore);
    assertThat(
            jdbcTemplate.queryForObject(
                "select invoice_id from invoice_item where id = ?", UUID.class, itemId))
        .isEqualTo(clone);

    InvoiceBillMergeService.Report real = mergeService.mergeUser(userId, false);
    assertThat(real.invoicesRemoved()).isEqualTo(dry.invoicesRemoved());
    assertThat(real.itemsRelinked()).isEqualTo(dry.itemsRelinked());
    assertThat(count("invoice")).isEqualTo(invoicesBefore - 1);
    assertThat(
            jdbcTemplate.queryForObject(
                "select invoice_id from invoice_item where id = ?", UUID.class, itemId))
        .isEqualTo(UUID.fromString(survivor));
    // A fatura local sem Bill permanece.
    assertThat(invoices())
        .anyMatch(invoice -> "2026-01-30".equals(invoice.path("dueDate").asString()));

    // Idempotência: nada mais a fundir ou alinhar.
    InvoiceBillMergeService.Report again = mergeService.mergeUser(userId, false);
    assertThat(again.invoicesRemoved()).isZero();
    assertThat(again.groups()).isZero();
    assertThat(again.itemsRelinked()).isZero();
    assertThat(again.closingsAligned()).isZero();
    assertThat(count("invoice")).isEqualTo(invoicesBefore - 1);

    JsonNode afterOctober = byDue(invoices(), "2026-10-15");
    assertThat(afterOctober.path("total").asString()).isEqualTo("110.00");
    assertThat(json("/api/v1/invoices/" + afterOctober.path("id").asString()).path("items"))
        .hasSize(4);
  }

  private int count(String table) {
    Integer total = jdbcTemplate.queryForObject("select count(*) from " + table, Integer.class);
    return total == null ? 0 : total;
  }

  private JsonNode detail(JsonNode invoice) throws Exception {
    return json("/api/v1/invoices/" + invoice.path("id").asString());
  }

  private JsonNode invoices() throws Exception {
    return json("/api/v1/cards/" + cardId + "/invoices").path("items");
  }

  private static JsonNode byDue(JsonNode invoices, String dueDate) {
    for (JsonNode invoice : invoices) {
      if (dueDate.equals(invoice.path("dueDate").asString())) {
        return invoice;
      }
    }
    throw new AssertionError("Fatura não encontrada para o vencimento " + dueDate);
  }

  private JsonNode json(String path) throws Exception {
    return jsonMapper.readTree(
        alice.get(path).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
  }
}
