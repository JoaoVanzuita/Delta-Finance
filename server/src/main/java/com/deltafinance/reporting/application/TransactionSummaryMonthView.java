package com.deltafinance.reporting.application;

/** Saídas de um mês civil ({@code AAAA-MM}). */
public record TransactionSummaryMonthView(String month, String expenses) {}
