package com.deltafinance.transactions.api;

import java.util.UUID;

/** Criação/edição de regra local determinística. */
public record CategorizationRuleRequest(
    String name,
    String matcherKind,
    String matcherValue,
    UUID categoryId,
    UUID accountId,
    String transactionType,
    Integer priority,
    Boolean active) {}
