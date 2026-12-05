package com.deltafinance.reporting.application;

import com.deltafinance.transactions.application.SearchCoverage;
import java.time.LocalDate;
import java.util.List;

/** Totais do filtro de Transações; valores decimais em texto. */
public record TransactionSummaryView(
    Scope scope,
    LocalDate from,
    LocalDate to,
    String income,
    String expenses,
    String result,
    int countedCount,
    List<TransactionSummaryExclusionView> excluded,
    List<TransactionSummaryCurrencyView> otherCurrencies,
    TransactionSummaryAmountView carriedInstallments,
    List<TransactionSummaryMonthView> months,
    SearchCoverage coverage) {

  public enum Scope {
    PERIOD,
    LAST_12_MONTHS
  }
}
