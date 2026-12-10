package com.deltafinance.budgets.application;

import java.util.UUID;

/** Linha de orçamento de uma categoria ou do mês inteiro. */
public record BudgetGroupView(
    String scope,
    UUID categoryId,
    String categoryName,
    boolean canSetLimit,
    Long limitVersion,
    String limitWriteToken,
    String spent,
    String limit,
    String remaining,
    String percentage,
    String band,
    Integer excludedCount,
    String limitEffectiveFrom,
    boolean limitDerived) {}
