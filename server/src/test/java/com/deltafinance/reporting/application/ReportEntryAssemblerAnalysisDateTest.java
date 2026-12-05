package com.deltafinance.reporting.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.investments.application.InvestmentContributionService;
import com.deltafinance.invoices.application.CardCycleService;
import com.deltafinance.invoices.application.InvoiceReportingService;
import com.deltafinance.invoices.application.InvoiceReportingService.DueInvoice;
import com.deltafinance.invoices.application.InvoiceReportingService.InvoiceReportItem;
import com.deltafinance.transactions.application.TransactionQueryService;
import com.deltafinance.transactions.application.TransactionView;
import com.deltafinance.transactions.domain.TransactionStatus;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.UnaryOperator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Compras de cartão contam no mês de vencimento da fatura (ADR-0016). */
class ReportEntryAssemblerAnalysisDateTest {

  private static final UUID USER = UUID.randomUUID();
  private static final UUID BANK = UUID.randomUUID();
  private static final UUID CARD = UUID.randomUUID();
  private static final UUID CARD_WITHOUT_CYCLE = UUID.randomUUID();
  private static final UUID FOOD = UUID.randomUUID();
  private static final UUID LEISURE = UUID.randomUUID();
  private static final UUID NOVEMBER_INVOICE = UUID.randomUUID();
  private static final UUID DECEMBER_INVOICE = UUID.randomUUID();
  private static final LocalDate NOV_DUE = LocalDate.of(2026, 11, 5);
  private static final LocalDate DEC_DUE = LocalDate.of(2026, 12, 5);

  private TransactionQueryService transactions;
  private InvoiceReportingService invoices;
  private ReportEntryAssembler assembler;
  private final List<TransactionView> rows = new ArrayList<>();

  @BeforeEach
  void setUp() {
    transactions = mock(TransactionQueryService.class);
    invoices = mock(InvoiceReportingService.class);
    InvestmentContributionService investments = mock(InvestmentContributionService.class);
    CardCycleService cycles = mock(CardCycleService.class);
    assembler = new ReportEntryAssembler(transactions, invoices, investments, cycles);

    when(transactions.listForAnalysis(
            any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), anyCollection()))
        .thenAnswer(
            invocation -> {
              Collection<TransactionStatus> statuses = invocation.getArgument(10);
              return rows.stream()
                  .filter(row -> statuses.contains(TransactionStatus.valueOf(row.status())))
                  .toList();
            });
    when(invoices.invoiceDueDates(USER))
        .thenReturn(
            Map.of(
                NOVEMBER_INVOICE, new DueInvoice(NOVEMBER_INVOICE, CARD, NOV_DUE),
                DECEMBER_INVOICE, new DueInvoice(DECEMBER_INVOICE, CARD, DEC_DUE)));
    // Fechamento no dia 25 e vencimento no dia 5 do mês seguinte.
    UnaryOperator<LocalDate> predictor =
        date -> {
          YearMonth closingMonth =
              date.getDayOfMonth() <= 25
                  ? YearMonth.from(date)
                  : YearMonth.from(date).plusMonths(1);
          return closingMonth.plusMonths(1).atDay(5);
        };
    when(cycles.dueDatePredictors(eq(USER), eq(List.of(CARD)))).thenReturn(Map.of(CARD, predictor));
    when(cycles.dueDatePredictors(eq(USER), eq(List.of(CARD_WITHOUT_CYCLE)))).thenReturn(Map.of());
    when(invoices.installmentTransactionIds(any())).thenReturn(Set.of());
    when(invoices.paymentsForReporting(any(), any(), any(), any())).thenReturn(List.of());
  }

  @Test
  void compraContaNoMesDoVencimentoEMantemDataDaCompra() {
    rows.add(card("out-10", CARD, LocalDate.of(2026, 10, 10), "-100.00", NOVEMBER_INVOICE));
    rows.add(card("nov-20", CARD, LocalDate.of(2026, 11, 20), "-50.00", DECEMBER_INVOICE));
    rows.add(bank("debito", LocalDate.of(2026, 11, 12), "-40.00"));

    List<ReportEntry> november = assembler.entries(USER, month(2026, 11));

    assertThat(november)
        .extracting(ReportEntry::description)
        .containsExactlyInAnyOrder("Lançamento out-10", "Lançamento debito");
    ReportEntry purchase = only(november, "Lançamento out-10");
    assertThat(purchase.occurredOn()).isEqualTo(LocalDate.of(2026, 10, 10));
    assertThat(purchase.analysisDate()).isEqualTo(NOV_DUE);
    assertThat(purchase.analysisDateSource()).isEqualTo(AnalysisDateSource.INVOICE_DUE);
    ReportEntry debit = only(november, "Lançamento debito");
    assertThat(debit.analysisDateSource()).isEqualTo(AnalysisDateSource.POSTED);

    List<ReportEntry> december = assembler.entries(USER, month(2026, 12));
    assertThat(december).extracting(ReportEntry::description).containsExactly("Lançamento nov-20");
  }

  @Test
  void compraSemFaturaUsaVencimentoPrevistoOuDataEstimada() {
    rows.add(card("sem-fatura", CARD, LocalDate.of(2026, 10, 28), "-80.00", null));
    rows.add(card("sem-ciclo", CARD_WITHOUT_CYCLE, LocalDate.of(2026, 11, 15), "-30.00", null));

    List<ReportEntry> november = assembler.entries(USER, month(2026, 11));
    assertThat(november)
        .extracting(ReportEntry::description)
        .containsExactly("Lançamento sem-ciclo");
    assertThat(november.getFirst().analysisDateSource())
        .isEqualTo(AnalysisDateSource.ESTIMATED_PURCHASE);
    assertThat(november.getFirst().analysisDate()).isEqualTo(LocalDate.of(2026, 11, 15));

    List<ReportEntry> december = assembler.entries(USER, month(2026, 12));
    assertThat(december)
        .singleElement()
        .satisfies(
            entry -> {
              assertThat(entry.description()).isEqualTo("Lançamento sem-fatura");
              assertThat(entry.analysisDate()).isEqualTo(DEC_DUE);
              assertThat(entry.analysisDateSource()).isEqualTo(AnalysisDateSource.PREDICTED_DUE);
            });
  }

  @Test
  void parcelaContaNoVencimentoDaFaturaDoItem() {
    TransactionView parent = card("parcelado", CARD, LocalDate.of(2026, 10, 15), "-300.00", null);
    rows.add(parent);
    when(invoices.installmentTransactionIds(any())).thenReturn(Set.of(parent.id()));
    when(transactions.get(USER, parent.id())).thenReturn(parent);
    when(invoices.installmentItemsForInvoices(eq(USER), any()))
        .thenAnswer(
            invocation -> {
              Collection<UUID> ids = invocation.getArgument(1);
              return ids.contains(NOVEMBER_INVOICE)
                  ? List.of(installment(parent.id(), NOVEMBER_INVOICE, 1))
                  : List.of(installment(parent.id(), DECEMBER_INVOICE, 2));
            });

    List<ReportEntry> november = assembler.entries(USER, month(2026, 11));

    assertThat(november)
        .singleElement()
        .satisfies(
            entry -> {
              assertThat(entry.source()).isEqualTo("INVOICE_ITEM");
              assertThat(entry.categoryId()).isEqualTo(LEISURE);
              assertThat(entry.amount()).isEqualByComparingTo("-100.00");
              assertThat(entry.analysisDate()).isEqualTo(NOV_DUE);
              assertThat(entry.analysisDateSource()).isEqualTo(AnalysisDateSource.INVOICE_DUE);
            });
  }

  private static ReportEntry only(List<ReportEntry> entries, String description) {
    return entries.stream()
        .filter(entry -> entry.description().equals(description))
        .findFirst()
        .orElseThrow();
  }

  private static InvoiceReportItem installment(UUID transactionId, UUID invoiceId, int number) {
    return new InvoiceReportItem(
        UUID.nameUUIDFromBytes(("parcela-" + number).getBytes(StandardCharsets.UTF_8)),
        transactionId,
        invoiceId,
        CARD,
        "INSTALLMENT",
        "EXPENSE_INCREASE",
        "IMPORTED",
        "Parcela " + number + "/3",
        new BigDecimal("100.00"),
        LocalDate.of(2026, 10, 15).plusMonths(number - 1L),
        BigDecimal.ZERO);
  }

  private static ResolvedReportQuery month(int year, int month) {
    YearMonth value = YearMonth.of(year, month);
    return new ResolvedReportQuery(
        value.atDay(1),
        value.atEndOfMonth(),
        value.plusMonths(1).atDay(1),
        ReportPeriod.MONTH,
        Set.of(),
        null,
        null,
        null,
        null,
        null,
        null,
        List.of(
            account(BANK, "BANK"), account(CARD, "CREDIT"), account(CARD_WITHOUT_CYCLE, "CREDIT")),
        Map.of(FOOD, "Alimentação", LEISURE, "Lazer"),
        Map.of(FOOD, com.deltafinance.categories.domain.CategoryKind.EXPENSE),
        Set.of(),
        null,
        Map.of());
  }

  private static TransactionView card(
      String id, UUID account, LocalDate postedOn, String amount, UUID invoiceId) {
    return transaction(
        id, account, postedOn, amount, invoiceId, id.equals("parcelado") ? LEISURE : FOOD);
  }

  private static TransactionView bank(String id, LocalDate postedOn, String amount) {
    return transaction(id, BANK, postedOn, amount, null, FOOD);
  }

  private static TransactionView transaction(
      String id, UUID account, LocalDate postedOn, String amount, UUID invoiceId, UUID category) {
    return new TransactionView(
        UUID.nameUUIDFromBytes(id.getBytes(StandardCharsets.UTF_8)),
        account,
        category,
        "Categoria",
        "MANUAL",
        "DEBIT",
        "POSTED",
        postedOn,
        amount,
        "BRL",
        "Lançamento " + id,
        List.of(),
        "NONE",
        null,
        null,
        null,
        null,
        invoiceId,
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
        null);
  }

  private static AccountView account(UUID id, String type) {
    return new AccountView(
        id, type, null, "MANUAL", null, type, null, false, false, false, null, null, null, "BRL",
        "0.00", "0.00", null, "ACTIVE", null, null, null, null, null, null, null, null, null);
  }
}
