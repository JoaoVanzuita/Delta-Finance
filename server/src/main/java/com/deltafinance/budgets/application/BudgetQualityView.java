package com.deltafinance.budgets.application;

import java.time.Instant;
import java.util.List;

/** Qualidade da leitura que produziu o gasto do mês. */
public record BudgetQualityView(
    String coverage, String freshness, String reason, List<BudgetQualitySourceView> sources) {

  public record BudgetQualitySourceView(
      String label,
      String productType,
      String importStatus,
      String coverage,
      Instant periodStart,
      Instant periodEnd,
      Instant lastImportCompletedAt,
      Instant lastAttemptAt,
      Instant providerUpdatedAt) {}
}
