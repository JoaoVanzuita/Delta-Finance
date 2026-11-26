package com.deltafinance.transactions.api;

import java.time.Instant;
import java.util.UUID;

/** Visão decifrada de uma regra local; nunca expõe ciphertext. */
public record CategorizationRuleView(
    UUID id,
    String name,
    String matcherKind,
    String matcherValue,
    UUID categoryId,
    String categoryName,
    UUID accountId,
    String transactionType,
    int priority,
    int definitionVersion,
    boolean active,
    Instant createdAt,
    Instant updatedAt) {}
