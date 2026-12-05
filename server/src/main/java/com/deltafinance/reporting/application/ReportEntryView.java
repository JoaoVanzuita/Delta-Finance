package com.deltafinance.reporting.application;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Entrada do drill-down serializada na API, com valor decimal em string.
 *
 * <p>No modo de contribuições, os campos de composição identificam a parcela rateada e o motivo,
 * preservando {@code amount} com o sinal contábil do detalhe legado. {@code occurredOn} é a data da
 * compra ou do lançamento; {@code analysisDate} coloca a linha no período (ADR-0016).
 */
public record ReportEntryView(
    UUID id,
    String source,
    UUID sourceId,
    String origin,
    LocalDate occurredOn,
    String amount,
    String description,
    UUID categoryId,
    UUID accountId,
    UUID invoiceId,
    UUID transactionId,
    String type,
    String lineId,
    String sourceType,
    String contribution,
    String originalAmount,
    String originalCurrency,
    UUID sourceCategoryId,
    UUID allocatedCategoryId,
    UUID itemId,
    UUID paymentId,
    UUID purchaseId,
    String received,
    String acceptedAgainstPurchase,
    String appliedToMonth,
    String unappliedAmount,
    String reasonCode,
    LocalDate analysisDate,
    AnalysisDateSource analysisDateSource) {

  public static ReportEntryView from(ReportEntry entry) {
    return new ReportEntryView(
        entry.id(),
        entry.source(),
        entry.sourceId(),
        entry.origin(),
        entry.occurredOn(),
        MoneyAggregator.format(entry.amount()),
        entry.description(),
        entry.categoryId(),
        entry.accountId(),
        entry.invoiceId(),
        entry.transactionId(),
        entry.type(),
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
        entry.analysisDate(),
        entry.analysisDateSource());
  }

  /** Adapta uma linha materializada preservando o envelope do drill-down. */
  public static ReportEntryView fromLine(SpendingLine line) {
    UUID lineId = UUID.fromString(line.lineId());
    return new ReportEntryView(
        lineId,
        line.sourceType(),
        line.sourceId(),
        line.origin(),
        line.occurredOn(),
        MoneyAggregator.format(line.contribution().negate()),
        line.description(),
        line.allocatedCategoryId(),
        null,
        line.invoiceId(),
        line.transactionId(),
        line.sourceType(),
        line.lineId(),
        line.sourceType(),
        MoneyAggregator.format(line.contribution()),
        MoneyAggregator.format(line.originalAmount()),
        line.originalCurrency(),
        line.sourceCategoryId(),
        line.allocatedCategoryId(),
        line.itemId(),
        line.paymentId(),
        line.purchaseId(),
        line.received() == null ? null : MoneyAggregator.format(line.received()),
        line.acceptedAgainstPurchase() == null
            ? null
            : MoneyAggregator.format(line.acceptedAgainstPurchase()),
        line.appliedToMonth() == null ? null : MoneyAggregator.format(line.appliedToMonth()),
        line.unappliedAmount() == null ? null : MoneyAggregator.format(line.unappliedAmount()),
        line.reasonCode(),
        line.analysisDate(),
        line.analysisDateSource());
  }
}
