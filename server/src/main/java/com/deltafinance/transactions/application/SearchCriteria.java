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
    BigDecimal maxAmount) {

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
        maxAmount);
  }
}
