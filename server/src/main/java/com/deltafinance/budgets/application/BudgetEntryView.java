package com.deltafinance.budgets.application;

import com.deltafinance.reporting.application.AnalysisDateSource;
import com.deltafinance.reporting.application.SpendingExclusionGroup;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Item de composição ou exclusão do orçamento.
 *
 * <p>{@code occurredOn} é a data da compra ou do lançamento; {@code analysisDate} coloca o item no
 * mês (ADR-0016). Exclusões usam a própria data.
 */
public record BudgetEntryView(
    String lineId,
    String sourceType,
    UUID sourceId,
    UUID transactionId,
    UUID invoiceId,
    UUID itemId,
    UUID paymentId,
    LocalDate occurredOn,
    String description,
    String origin,
    UUID sourceCategoryId,
    UUID allocatedCategoryId,
    String originalAmount,
    String originalCurrency,
    String contribution,
    UUID purchaseId,
    String received,
    String acceptedAgainstPurchase,
    String appliedToMonth,
    String unappliedAmount,
    String reasonCode,
    SpendingExclusionGroup reasonGroup,
    LocalDate analysisDate,
    AnalysisDateSource analysisDateSource) {}
