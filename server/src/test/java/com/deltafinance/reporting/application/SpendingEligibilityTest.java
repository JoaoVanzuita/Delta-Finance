package com.deltafinance.reporting.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.investments.application.InvestmentContributionService;
import com.deltafinance.investments.application.InvestmentContributionView;
import com.deltafinance.invoices.application.InvoiceReportingService;
import com.deltafinance.invoices.application.InvoiceReportingService.InvoicePaymentReport;
import com.deltafinance.reporting.application.ReportEntry.Direction;
import com.deltafinance.transactions.application.TransactionQueryService;
import com.deltafinance.transactions.application.TransactionView;
import com.deltafinance.transactions.domain.TransactionStatus;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Tabela de elegibilidade do gasto, exercitando o mesmo montador do Dashboard. */
class SpendingEligibilityTest {

  private static final UUID USER = UUID.randomUUID();
  private static final UUID BANK = UUID.randomUUID();
  private static final UUID CARD = UUID.randomUUID();
  private static final UUID INVEST = UUID.randomUUID();
  private static final UUID FOOD = UUID.randomUUID();
  private static final UUID REFUND = UUID.randomUUID();
  private static final LocalDate DAY = LocalDate.of(2026, 11, 10);

  private TransactionQueryService transactions;
  private InvoiceReportingService invoices;
  private InvestmentContributionService investments;
  private ReportEntryAssembler assembler;
  private ResolvedReportQuery resolved;
  private final List<TransactionView> rows = new ArrayList<>();

  @BeforeEach
  void setUp() {
    transactions = mock(TransactionQueryService.class);
    invoices = mock(InvoiceReportingService.class);
    investments = mock(InvestmentContributionService.class);
    assembler =
        new ReportEntryAssembler(
            transactions,
            invoices,
            investments,
            mock(com.deltafinance.invoices.application.CardCycleService.class));
    resolved =
        new ResolvedReportQuery(
            DAY,
            DAY,
            DAY.plusDays(1),
            ReportPeriod.MONTH,
            Set.of(),
            null,
            null,
            null,
            null,
            null,
            null,
            List.of(account(BANK, "BANK"), account(CARD, "CREDIT"), account(INVEST, "BANK", true)),
            Map.of(FOOD, "Alimentação", REFUND, "Estornos"),
            Map.of(FOOD, com.deltafinance.categories.domain.CategoryKind.EXPENSE),
            Set.of(),
            null,
            Map.of());
    when(transactions.listForReporting(
            any(), any(), any(), any(), any(), any(), any(), anyCollection()))
        .thenAnswer(
            invocation -> {
              @SuppressWarnings("unchecked")
              java.util.Collection<TransactionStatus> statuses = invocation.getArgument(7);
              return rows.stream()
                  .filter(row -> statuses.contains(TransactionStatus.valueOf(row.status())))
                  .toList();
            });
    when(transactions.listForAnalysis(
            any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), anyCollection()))
        .thenAnswer(
            invocation -> {
              @SuppressWarnings("unchecked")
              java.util.Collection<TransactionStatus> statuses = invocation.getArgument(10);
              return rows.stream()
                  .filter(row -> statuses.contains(TransactionStatus.valueOf(row.status())))
                  .toList();
            });
    when(invoices.installmentTransactionIds(any())).thenReturn(Set.of());
    when(invoices.unlinkedItems(any(), any(), any(), any())).thenReturn(List.of());
    when(invoices.installmentItems(any(), any(), any(), any())).thenReturn(List.of());
    when(invoices.paymentsForReporting(any(), any(), any(), any())).thenReturn(List.of());
    when(investments.contributions(any(), any(), any(), any()))
        .thenReturn(contributionView(List.of()));
  }

  @Test
  void incluiDebitoPostadoReconciliadoECompraNoCartaoUmaVez() {
    rows.add(transaction("debit", BANK, "DEBIT", "POSTED", "-100.00", "BRL", FOOD, null));
    rows.add(transaction("reconciled", BANK, "DEBIT", "RECONCILED", "-50.00", "BRL", FOOD, null));
    rows.add(transaction("card", CARD, "DEBIT", "POSTED", "-30.00", "BRL", FOOD, null));

    List<ReportEntry> entries = assembler.entries(USER, resolved);

    assertThat(entries).hasSize(3);
    assertThat(entries)
        .allSatisfy(entry -> assertThat(entry.direction()).isEqualTo(Direction.EXPENSE));
    assertThat(entries.stream().map(ReportEntry::sourceId).distinct().count()).isEqualTo(3);
  }

  @Test
  void excluiReceitaPagamentoTransferenciaInvestimentoPendenteRemovidoEMoeda() {
    TransactionView income =
        transaction("income", BANK, "CREDIT", "POSTED", "500.00", "BRL", null, null);
    TransactionView transfer =
        transaction("transfer", BANK, "TRANSFER", "POSTED", "-80.00", "BRL", null, null);
    TransactionView investment =
        transaction("investment", INVEST, "DEBIT", "POSTED", "-300.00", "BRL", null, null);
    TransactionView pending =
        transaction("pending", BANK, "DEBIT", "PENDING", "-15.00", "BRL", FOOD, null);
    TransactionView removed =
        transaction("removed", BANK, "DEBIT", "SOURCE_REMOVED", "-25.00", "BRL", FOOD, null);
    TransactionView foreign =
        transaction("foreign", BANK, "DEBIT", "POSTED", "-10.00", "USD", FOOD, null);
    TransactionView payment =
        transaction("payment", BANK, "DEBIT", "POSTED", "-200.00", "BRL", null, null);
    rows.addAll(List.of(income, transfer, investment, pending, removed, foreign, payment));

    when(invoices.paymentsForReporting(any(), any(), any(), any()))
        .thenReturn(
            List.of(
                new InvoicePaymentReport(
                    UUID.randomUUID(),
                    UUID.randomUUID(),
                    BANK,
                    CARD,
                    payment.id(),
                    DAY,
                    new BigDecimal("200.00"),
                    "BRL",
                    "CONFIRMED")));
    when(investments.contributions(any(), any(), any(), any()))
        .thenReturn(contributionView(List.of(investment.id())));

    List<ReportEntry> entries = assembler.entries(USER, resolved);
    List<SpendingExclusion> exclusions = assembler.exclusions(USER, resolved);

    assertThat(entries)
        .extracting(ReportEntry::sourceId)
        .doesNotContain(
            transfer.id(), investment.id(), pending.id(), removed.id(), foreign.id(), payment.id());
    assertThat(entries)
        .filteredOn(entry -> entry.direction() == Direction.INCOME)
        .singleElement()
        .satisfies(entry -> assertThat(entry.sourceId()).isEqualTo(income.id()));
    assertThat(exclusions)
        .extracting(SpendingExclusion::reasonCode)
        .contains(
            "INCOME",
            "INVOICE_PAYMENT",
            "OWN_TRANSFER",
            "INVESTMENT_MOVEMENT",
            "PENDING_PURCHASE",
            "SOURCE_REMOVED",
            "FOREIGN_CURRENCY");
    assertThat(exclusions).hasSize(7);
  }

  @Test
  void creditoVinculadoReduzSemVincularSugestaoEUnlinkedViraExclusao() {
    UUID purchase = UUID.randomUUID();
    TransactionView purchaseRow =
        transaction("purchase", BANK, "DEBIT", "POSTED", "-100.00", "BRL", FOOD, null);
    rows.add(purchaseRow);
    when(transactions.get(USER, purchaseRow.id())).thenReturn(purchaseRow);
    TransactionView linked =
        transaction("linked", BANK, "REFUND", "POSTED", "30.00", "BRL", FOOD, purchaseRow.id());
    TransactionView unlinked =
        transaction("unlinked", BANK, "REFUND", "POSTED", "20.00", "BRL", FOOD, null);
    TransactionView foreignTransfer =
        transaction("foreign-transfer", BANK, "TRANSFER", "POSTED", "-40.00", "USD", null, null);
    rows.addAll(List.of(linked, unlinked, foreignTransfer));

    List<ReportEntry> entries = assembler.entries(USER, resolved);
    List<SpendingExclusion> exclusions = assembler.exclusions(USER, resolved);

    assertThat(entries)
        .filteredOn(entry -> entry.direction() == Direction.EXPENSE_REDUCTION)
        .singleElement()
        .satisfies(
            entry -> {
              assertThat(entry.sourceId()).isEqualTo(linked.id());
              assertThat(entry.categoryId()).isEqualTo(FOOD);
            });
    assertThat(exclusions)
        .extracting(SpendingExclusion::reasonCode)
        .containsExactlyInAnyOrder("UNLINKED_REFUND", "OWN_TRANSFER");
    assertThat(exclusions).hasSize(2);
  }

  @Test
  void fatoComDoisMotivosGeraUmaUnicaExclusaoComPrecedencia() {
    TransactionView pendingForeign =
        transaction("pending-foreign", BANK, "DEBIT", "PENDING", "-15.00", "USD", FOOD, null);
    rows.add(pendingForeign);

    List<SpendingExclusion> exclusions = assembler.exclusions(USER, resolved);

    assertThat(exclusions)
        .singleElement()
        .satisfies(
            exclusion -> {
              assertThat(exclusion.reasonCode()).isEqualTo("PENDING_PURCHASE");
              assertThat(exclusion.originalCurrency()).isEqualTo("USD");
            });
  }

  @Test
  void tetoDaCompraPreservaExcedenteNaComposicao() {
    UUID purchaseId = UUID.randomUUID();
    TransactionView purchase =
        transaction("compra-teto", BANK, "DEBIT", "POSTED", "-100.00", "BRL", FOOD, null);
    TransactionView first =
        transaction("credito80", BANK, "REFUND", "POSTED", "80.00", "BRL", FOOD, purchaseId);
    TransactionView second =
        transaction("credito50", BANK, "REFUND", "POSTED", "50.00", "BRL", FOOD, purchaseId);
    rows.add(purchase);
    rows.add(first);
    rows.add(second);
    when(transactions.get(USER, purchaseId)).thenReturn(purchase);
    when(transactions.listLinkedReductionsBefore(any(), any(), any(), anyCollection()))
        .thenReturn(List.of());

    List<ReportEntry> entries = assembler.entries(USER, resolved);

    assertThat(entries)
        .filteredOn(entry -> entry.sourceId().equals(second.id()))
        .singleElement()
        .satisfies(
            entry -> {
              assertThat(entry.amount()).isEqualByComparingTo("20.00");
              assertThat(entry.purchaseExcess()).isEqualByComparingTo("30.00");
            });

    SpendingProjection projection = new SpendingAllocator().allocate(DAY, DAY, entries, List.of());

    assertThat(projection.total()).isEqualByComparingTo("0.00");
    assertThat(projection.lines())
        .filteredOn(line -> "PURCHASE_CAP".equals(line.reasonCode()))
        .singleElement()
        .satisfies(
            line -> {
              assertThat(line.contribution()).isEqualByComparingTo("0.00");
              assertThat(line.unappliedAmount()).isEqualByComparingTo("30.00");
            });
  }

  @Test
  void tetoDoPeriodoPreservaLinhaTruncadaNaComposicao() {
    UUID purchaseId = UUID.randomUUID();
    TransactionView purchase =
        transaction("compra-outubro", BANK, "DEBIT", "POSTED", "-100.00", "BRL", FOOD, null);
    TransactionView refund =
        transaction("estorno100", BANK, "REFUND", "POSTED", "100.00", "BRL", FOOD, purchaseId);
    TransactionView other =
        transaction("despesa50", BANK, "DEBIT", "POSTED", "-50.00", "BRL", REFUND, null);
    rows.add(refund);
    rows.add(other);
    when(transactions.get(USER, purchaseId)).thenReturn(purchase);
    when(transactions.listLinkedReductionsBefore(any(), any(), any(), anyCollection()))
        .thenReturn(List.of());

    List<ReportEntry> entries = assembler.entries(USER, resolved);

    assertThat(entries)
        .filteredOn(entry -> entry.sourceId().equals(refund.id()))
        .singleElement()
        .satisfies(
            entry -> {
              assertThat(entry.amount()).isEqualByComparingTo("50.00");
              assertThat(entry.periodExcess()).isEqualByComparingTo("50.00");
            });

    SpendingProjection projection = new SpendingAllocator().allocate(DAY, DAY, entries, List.of());

    assertThat(projection.total()).isEqualByComparingTo("0.00");
    assertThat(projection.lines())
        .filteredOn(line -> "PERIOD_CAP".equals(line.reasonCode()))
        .anySatisfy(line -> assertThat(line.unappliedAmount()).isEqualByComparingTo("50.00"));
  }

  private TransactionView transaction(
      String id,
      UUID account,
      String type,
      String status,
      String amount,
      String currency,
      UUID category,
      UUID related) {
    UUID transactionId =
        UUID.nameUUIDFromBytes(id.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    return new TransactionView(
        transactionId,
        account,
        category,
        category == null ? null : "Categoria",
        "MANUAL",
        type,
        status,
        DAY,
        amount,
        currency,
        "Lançamento " + id,
        List.of(),
        "NONE",
        null,
        null,
        related,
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
        null);
  }

  private static AccountView account(UUID id, String type) {
    return account(id, type, false);
  }

  private static AccountView account(UUID id, String type, boolean investment) {
    return new AccountView(
        id,
        type,
        null,
        "MANUAL",
        null,
        type,
        null,
        false,
        investment,
        false,
        null,
        null,
        null,
        "BRL",
        "0.00",
        "0.00",
        null,
        "ACTIVE",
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

  private static InvestmentContributionView contributionView(List<UUID> flowTransactionIds) {
    List<InvestmentContributionView.Flow> flows =
        flowTransactionIds.stream()
            .map(
                id ->
                    new InvestmentContributionView.Flow(
                        DAY,
                        "CONTRIBUTION",
                        "300.00",
                        "Aporte",
                        BANK,
                        null,
                        id,
                        null,
                        null,
                        null,
                        "MANUAL",
                        "CONFIRMED"))
            .toList();
    return new InvestmentContributionView(
        DAY, DAY, "BRL", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00",
        "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", null, false, "0.00", 0, 0, 0, 0, List.of(),
        flows, List.of());
  }
}
