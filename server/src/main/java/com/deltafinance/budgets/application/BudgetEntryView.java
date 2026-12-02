package com.deltafinance.budgets.application;

import java.time.LocalDate;
import java.util.UUID;

/** Item de composição ou exclusão do orçamento. */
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
    String reasonCode) {}
