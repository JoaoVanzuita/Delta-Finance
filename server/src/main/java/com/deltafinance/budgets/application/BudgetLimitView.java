package com.deltafinance.budgets.application;

import java.util.UUID;

/** Limite confirmado exposto ao cliente. */
public record BudgetLimitView(
    String scope,
    UUID categoryId,
    String month,
    String currency,
    String limit,
    long version,
    String writeToken) {}
