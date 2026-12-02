package com.deltafinance.budgets.application;

import java.util.List;

/** Página de composição/exclusões. */
public record BudgetEntryPageView(
    List<BudgetEntryView> items, String nextCursor, boolean hasMore) {}
