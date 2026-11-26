package com.deltafinance.transactions.application;

/**
 * Cobertura do índice de busca por usuário.
 *
 * <p>Conta transações, nunca tokens HMAC. {@code FULL} só é exposto após a conferência final {@code
 * processed_count == total_count} atual.
 */
public record SearchCoverage(String status, long indexedCount, long totalCount) {

  public static final String FULL = "FULL";
  public static final String PARTIAL = "PARTIAL";
  public static final String REBUILDING = "REBUILDING";
  public static final String UNKNOWN = "UNKNOWN";
  public static final String UNAVAILABLE = "UNAVAILABLE";
}
