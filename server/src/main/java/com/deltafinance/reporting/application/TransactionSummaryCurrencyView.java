package com.deltafinance.reporting.application;

/** Valores de uma moeda estrangeira, nunca somados em BRL. */
public record TransactionSummaryCurrencyView(
    String currency, int count, String income, String expenses) {}
