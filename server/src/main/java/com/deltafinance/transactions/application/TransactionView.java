package com.deltafinance.transactions.application;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Visão pública de transação com valores decifrados.
 *
 * <p>Campos de proveniência são aditivos. {@code externalIdMasked} contém apenas os últimos quatro
 * caracteres do ID externo; o valor integral nunca é retornado. {@code suggested*} é somente
 * leitura e não é aplicado.
 */
public record TransactionView(
    UUID id,
    UUID accountId,
    UUID categoryId,
    String categoryName,
    String source,
    String type,
    String status,
    LocalDate postedOn,
    String amount,
    String currency,
    String description,
    List<String> editedFields,
    String reconciliationState,
    String notes,
    String adjustmentReason,
    UUID relatedTransactionId,
    UUID counterpartTransactionId,
    UUID invoiceId,
    String categorySource,
    UUID categoryRuleId,
    String categoryRuleName,
    Integer categoryRuleVersion,
    Integer categoryRulePriority,
    String categoryRuleMatcherKind,
    String categoryRuleMatcherValue,
    Integer categoryRuleCurrentVersion,
    String providerCategory,
    String descriptionSource,
    String amountSource,
    String sourceCurrency,
    String externalIdMasked,
    UUID suggestedCategoryId,
    String suggestedCategoryName,
    String suggestionReason,
    UUID suggestionRuleId,
    Integer suggestionRuleVersion,
    LocalDate invoiceDueDate) {}
