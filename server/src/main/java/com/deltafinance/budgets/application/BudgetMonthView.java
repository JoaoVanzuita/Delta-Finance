package com.deltafinance.budgets.application;

import java.time.LocalDate;
import java.util.List;

/** Resumo mensal de orçamento com o gasto conhecido e a configuração do titular. */
public record BudgetMonthView(
    String month,
    LocalDate periodStart,
    LocalDate periodEnd,
    String timeZone,
    String currency,
    BudgetGroupView general,
    List<BudgetGroupView> categories,
    BudgetQualityView quality) {}
