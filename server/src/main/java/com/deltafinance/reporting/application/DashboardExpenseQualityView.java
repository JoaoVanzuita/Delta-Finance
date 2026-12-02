package com.deltafinance.reporting.application;

/** Qualidade exclusiva das despesas, distinta da qualidade do saldo. */
public record DashboardExpenseQualityView(
    String coverage, String freshness, String reason, int sourceCount) {}
