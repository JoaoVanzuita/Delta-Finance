package com.deltafinance.transactions.api;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Requisição de preview de lote.
 *
 * <p>Modos: {@code SIMILAR} (referência), {@code SELECTION} (IDs), {@code ALL_FILTER} (filtros) e
 * {@code RULE} (regra). Nenhum campo altera transações por si só. {@code includeProtected} exige
 * ação explícita para incluir overrides manuais; o padrão é excluí-los.
 */
public record CategoryBatchPreviewRequest(
    String mode,
    UUID categoryId,
    UUID referenceTransactionId,
    List<UUID> transactionIds,
    UUID ruleId,
    UUID accountId,
    UUID categoryFilterId,
    Boolean uncategorized,
    String type,
    String status,
    String origin,
    LocalDate from,
    LocalDate to,
    String currency,
    String q,
    Boolean prefix,
    BigDecimal minAmount,
    BigDecimal maxAmount,
    Boolean includeProtected,
    List<UUID> excludedTransactionIds) {}
