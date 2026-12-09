package com.deltafinance.reporting.application;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/** Fato inteiramente fora do gasto, apresentado no detalhe de exclusões. */
public record SpendingExclusion(
    String lineId,
    String sourceType,
    UUID sourceId,
    UUID transactionId,
    UUID invoiceId,
    UUID itemId,
    UUID paymentId,
    LocalDate occurredOn,
    String description,
    String origin,
    UUID sourceCategoryId,
    UUID allocatedCategoryId,
    BigDecimal originalAmount,
    String originalCurrency,
    String reasonCode) {

  /** Agrupamento público do motivo; o código exato continua em {@link #reasonCode()}. */
  public SpendingExclusionGroup reasonGroup() {
    return SpendingExclusionGroup.of(reasonCode);
  }
}
