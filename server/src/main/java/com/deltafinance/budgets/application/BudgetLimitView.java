package com.deltafinance.budgets.application;

import java.util.UUID;

/**
 * Limite vigente no mês exposto ao cliente.
 *
 * <p>{@code effectiveFrom} é o mês (AAAA-MM) em que a vigência começou; menor que {@code month}
 * significa limite herdado. {@code derived} marca o limite geral calculado pela soma das categorias
 * (sem token de escrita).
 */
public record BudgetLimitView(
    String scope,
    UUID categoryId,
    String month,
    String currency,
    String limit,
    long version,
    String writeToken,
    String effectiveFrom,
    boolean derived) {}
