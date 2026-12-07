package com.deltafinance.reporting.application;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Parâmetros brutos do dashboard e do drill-down, validados pelo serviço. */
public record ReportQuery(
    LocalDate from,
    LocalDate to,
    String period,
    List<UUID> accountIds,
    UUID categoryId,
    String type,
    String origin,
    String minAmount,
    String maxAmount,
    String direction,
    UUID tagId) {

  /** Compatibilidade para chamadas anteriores ao filtro de tag. */
  public ReportQuery(
      LocalDate from,
      LocalDate to,
      String period,
      List<UUID> accountIds,
      UUID categoryId,
      String type,
      String origin,
      String minAmount,
      String maxAmount,
      String direction) {
    this(
        from,
        to,
        period,
        accountIds,
        categoryId,
        type,
        origin,
        minAmount,
        maxAmount,
        direction,
        null);
  }

  /** Cópia sem o filtro de categoria, usada para alocar despesas por destino. */
  public ReportQuery withoutCategory() {
    return new ReportQuery(
        from, to, period, accountIds, null, type, origin, minAmount, maxAmount, direction, tagId);
  }
}
