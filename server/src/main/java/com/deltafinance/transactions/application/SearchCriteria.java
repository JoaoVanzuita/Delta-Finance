package com.deltafinance.transactions.application;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/** Filtros combináveis da busca global. Termos já validados por {@link SearchQueryParser}. */
public record SearchCriteria(
    java.util.List<String> terms,
    boolean prefix,
    UUID accountId,
    UUID categoryId,
    boolean uncategorized,
    String status,
    String type,
    String origin,
    LocalDate from,
    LocalDate to,
    String currency,
    BigDecimal minAmount,
    BigDecimal maxAmount,
    Boolean excludedFromAnalysis,
    UUID tagId) {

  /** Compatibilidade para chamadas anteriores ao filtro de tag. */
  public SearchCriteria(
      java.util.List<String> terms,
      boolean prefix,
      UUID accountId,
      UUID categoryId,
      boolean uncategorized,
      String status,
      String type,
      String origin,
      LocalDate from,
      LocalDate to,
      String currency,
      BigDecimal minAmount,
      BigDecimal maxAmount,
      Boolean excludedFromAnalysis) {
    this(
        terms,
        prefix,
        accountId,
        categoryId,
        uncategorized,
        status,
        type,
        origin,
        from,
        to,
        currency,
        minAmount,
        maxAmount,
        excludedFromAnalysis,
        null);
  }

  /** Compatibilidade para chamadas que ainda não filtram pela marca de análise. */
  public SearchCriteria(
      java.util.List<String> terms,
      boolean prefix,
      UUID accountId,
      UUID categoryId,
      boolean uncategorized,
      String status,
      String type,
      String origin,
      LocalDate from,
      LocalDate to,
      String currency,
      BigDecimal minAmount,
      BigDecimal maxAmount) {
    this(
        terms,
        prefix,
        accountId,
        categoryId,
        uncategorized,
        status,
        type,
        origin,
        from,
        to,
        currency,
        minAmount,
        maxAmount,
        null,
        null);
  }

  /** Mesmos filtros sem o intervalo de datas. */
  public SearchCriteria withoutPeriod() {
    return new SearchCriteria(
        terms,
        prefix,
        accountId,
        categoryId,
        uncategorized,
        status,
        type,
        origin,
        null,
        null,
        currency,
        minAmount,
        maxAmount,
        excludedFromAnalysis,
        tagId);
  }
}
