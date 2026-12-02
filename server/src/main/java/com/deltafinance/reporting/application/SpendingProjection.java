package com.deltafinance.reporting.application;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Resultado único da apuração de despesas compartilhado por Dashboard e orçamento. */
public record SpendingProjection(
    LocalDate from,
    LocalDate to,
    List<SpendingLine> lines,
    List<SpendingExclusion> exclusions,
    Map<UUID, BigDecimal> totalsByCategory,
    BigDecimal total,
    String revision) {

  public BigDecimal spent(UUID categoryId) {
    return totalsByCategory.getOrDefault(categoryId, BigDecimal.ZERO);
  }
}
