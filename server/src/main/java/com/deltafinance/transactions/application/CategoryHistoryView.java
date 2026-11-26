package com.deltafinance.transactions.application;

import java.time.Instant;
import java.util.UUID;

/** Entrada do histórico de categoria; nunca expõe descrição, valor ou token. */
public record CategoryHistoryView(
    UUID id,
    Instant changedAt,
    String origin,
    UUID oldCategoryId,
    String oldCategoryName,
    UUID newCategoryId,
    String newCategoryName,
    String categorySourceBefore,
    String categorySourceAfter,
    UUID categoryRuleId,
    String categoryRuleName,
    UUID categorizationBatchId,
    String reason) {}
