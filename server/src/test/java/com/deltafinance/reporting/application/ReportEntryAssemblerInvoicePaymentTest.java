package com.deltafinance.reporting.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.categories.domain.CategoryKind;
import com.deltafinance.investments.application.InvestmentContributionService;
import com.deltafinance.invoices.application.CardCycleService;
import com.deltafinance.invoices.application.InvoiceReportingService;
import com.deltafinance.invoices.application.InvoiceReportingService.InvoicePaymentReport;
import com.deltafinance.reporting.application.ReportEntry.Direction;
import com.deltafinance.transactions.application.TransactionQueryService;
import com.deltafinance.transactions.application.TransactionView;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** O pagamento de fatura conta como saída só quando o cartão está fora do recorte de contas. */
class ReportEntryAssemblerInvoicePaymentTest {

  private static final UUID USER = UUID.randomUUID();
  private static final UUID BANK = UUID.randomUUID();
  private static final UUID CARD = UUID.randomUUID();
  private static final UUID FOREIGN_CARD = UUID.randomUUID();
  private static final UUID TRANSFERS = UUID.randomUUID();
  private static final UUID INVOICE = UUID.randomUUID();
  private static final UUID PAYMENT = UUID.randomUUID();
  private static final LocalDate PAID_ON = LocalDate.of(2026, 11, 5);

  private ReportEntryAssembler assembler;
  private InvoiceReportingService invoices;
  private final List<TransactionView> rows = new ArrayList<>();

  @BeforeEach
  void setUp() {
    TransactionQueryService transactions = mock(TransactionQueryService.class);
    invoices = mock(InvoiceReportingService.class);
    assembler =
        new ReportEntryAssembler(
            transactions,
            invoices,
            mock(InvestmentContributionService.class),
            mock(CardCycleService.class));
    when(transactions.listForAnalysis(
            any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), anyCollection()))
        .thenAnswer(invocation -> List.copyOf(rows));
    when(transactions.listForReporting(
            any(), any(), any(), any(), any(), any(), any(), anyCollection()))
        .thenAnswer(invocation -> List.copyOf(rows));
    when(invoices.invoiceDueDates(USER)).thenReturn(Map.of());
    when(invoices.installmentTransactionIds(any())).thenReturn(Set.of());
  }

  @Test
  void semFiltroDeContaOPagamentoFicaFora() {
    paidByTransaction(CARD);

    assertExcluded(query(Set.of()));
  }

  @Test
  void filtroPeloCartaoNaoMostraOPagamento() {
    paidByTransaction(CARD);

    ResolvedReportQuery resolved = query(Set.of(CARD));

    assertThat(assembler.entries(USER, resolved)).isEmpty();
    assertThat(assembler.exclusions(USER, resolved)).isEmpty();
  }

  @Test
  void filtroPelaContaPagadoraContaOPagamentoComoDespesa() {
    UUID transaction = paidByTransaction(CARD);

    ResolvedReportQuery resolved = query(Set.of(BANK));

    assertThat(assembler.entries(USER, resolved))
        .singleElement()
        .satisfies(
            entry -> {
              assertThat(entry.source()).isEqualTo("TRANSACTION");
              assertThat(entry.sourceId()).isEqualTo(transaction);
              assertThat(entry.direction()).isEqualTo(Direction.EXPENSE);
              assertThat(entry.amount()).isEqualByComparingTo("-150.00");
              assertThat(entry.categoryId()).isEqualTo(TRANSFERS);
              assertThat(entry.analysisDate()).isEqualTo(PAID_ON);
              assertThat(entry.analysisDateSource()).isEqualTo(AnalysisDateSource.POSTED);
            });
    assertThat(assembler.exclusions(USER, resolved)).isEmpty();
  }

  @Test
  void filtroComContaPagadoraECartaoDeixaOPagamentoFora() {
    paidByTransaction(CARD);

    assertExcluded(query(Set.of(BANK, CARD)));
  }

  @Test
  void pagamentoManualSemTransacaoContaPelaContaPagadora() {
    payments(null, CARD);

    ResolvedReportQuery resolved = query(Set.of(BANK));

    assertThat(assembler.entries(USER, resolved))
        .singleElement()
        .satisfies(
            entry -> {
              assertThat(entry.source()).isEqualTo("INVOICE_PAYMENT");
              assertThat(entry.sourceId()).isEqualTo(PAYMENT);
              assertThat(entry.transactionId()).isNull();
              assertThat(entry.invoiceId()).isEqualTo(INVOICE);
              assertThat(entry.accountId()).isEqualTo(BANK);
              assertThat(entry.amount()).isEqualByComparingTo("-150.00");
            });
    assertThat(assembler.exclusions(USER, resolved)).isEmpty();
    assertThat(assembler.entries(USER, query(Set.of()))).isEmpty();
  }

  @Test
  void pagamentoDeCartaoEmOutraMoedaFicaForaDoTotal() {
    paidByTransaction(FOREIGN_CARD);

    assertExcluded(query(Set.of(BANK)));
  }

  private void assertExcluded(ResolvedReportQuery resolved) {
    assertThat(assembler.entries(USER, resolved)).isEmpty();
    assertThat(assembler.exclusions(USER, resolved))
        .extracting(SpendingExclusion::reasonCode)
        .containsExactly("INVOICE_PAYMENT");
  }

  /** Débito importado: categoria de transferência, como a classificação padrão grava. */
  private UUID paidByTransaction(UUID card) {
    UUID id = UUID.nameUUIDFromBytes("pagamento".getBytes(StandardCharsets.UTF_8));
    rows.add(
        new TransactionView(
            id,
            BANK,
            TRANSFERS,
            "Transferências",
            "IMPORTED",
            "DEBIT",
            "POSTED",
            PAID_ON,
            "-150.00",
            "BRL",
            "Pagamento de fatura",
            List.of(),
            "NONE",
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null));
    payments(id, card);
    return id;
  }

  private void payments(UUID sourceTransaction, UUID card) {
    InvoicePaymentReport payment =
        new InvoicePaymentReport(
            PAYMENT,
            INVOICE,
            BANK,
            card,
            sourceTransaction,
            PAID_ON,
            new BigDecimal("150.00"),
            "BRL",
            "CONFIRMED");
    when(invoices.paymentsForReporting(any(), any(), any(), any())).thenReturn(List.of(payment));
  }

  private static ResolvedReportQuery query(Set<UUID> accountIds) {
    return new ResolvedReportQuery(
        LocalDate.of(2026, 11, 1),
        LocalDate.of(2026, 11, 30),
        LocalDate.of(2026, 12, 1),
        ReportPeriod.MONTH,
        accountIds,
        null,
        null,
        null,
        null,
        null,
        null,
        List.of(
            account(BANK, "BANK", "BRL"),
            account(CARD, "CREDIT", "BRL"),
            account(FOREIGN_CARD, "CREDIT", "USD")),
        Map.of(TRANSFERS, "Transferências"),
        Map.of(TRANSFERS, CategoryKind.TRANSFER),
        Set.of(TRANSFERS),
        null,
        Map.of());
  }

  private static AccountView account(UUID id, String type, String currency) {
    return new AccountView(
        id, type, null, "MANUAL", null, type, null, false, false, false, null, null, null, currency,
        "0.00", "0.00", null, "ACTIVE", null, null, null, null, null, null, null, null, null);
  }
}
