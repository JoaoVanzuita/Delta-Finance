package com.deltafinance.transactions.domain;

/**
 * Origem explícita da categoria de uma transação.
 *
 * <p>{@code null} representa legado não demonstrável; nenhuma origem é inventada para histórico.
 * Precedência: {@code USER_OVERRIDE > USER_RULE > PROVIDER > DEFAULT_TAXONOMY}.
 */
public enum CategorySource {
  PROVIDER,
  DEFAULT_TAXONOMY,
  USER_RULE,
  USER_OVERRIDE
}
