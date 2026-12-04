package com.deltafinance.recurring.domain;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/** Regra do titular, já decifrada. */
public record RecurringRule(
    UUID id, UUID userId, long version, RuleState state, LocalDate effectiveOn, Terms terms) {

  /** Termos que uma ocorrência copia na geração. */
  public record Terms(
      String name,
      Direction direction,
      UUID accountId,
      String currency,
      UUID categoryId,
      Frequency frequency,
      LocalDate firstExpectedOn,
      AmountMode amountMode,
      BigDecimal amount) {

    public Terms {
      if (amount != null && amount.signum() <= 0) {
        throw new IllegalArgumentException("Quantia prevista deve ser positiva");
      }
      if (amountMode == AmountMode.FIXED && amount == null) {
        throw new IllegalArgumentException("Valor fixo exige quantia");
      }
    }
  }
}
