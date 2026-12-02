package com.deltafinance.budgets.application;

import java.util.List;

/** Lista independente de limites do mês, disponível mesmo se o cálculo de gasto falhar. */
public record BudgetLimitListView(String month, String currency, List<BudgetLimitView> items) {}
