package com.deltafinance.recurring.domain;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/** Expectativa individual, já decifrada, com a decisão que a encerra quando existir. */
public record RecurringOccurrence(
    UUID id,
    UUID ruleId,
    LocalDate expectedOn,
    String name,
    AmountMode amountMode,
    BigDecimal amount,
    String currency,
    Direction direction,
    UUID accountId,
    UUID categoryId,
    Availability availability,
    boolean skipped,
    long version,
    RecurringMatch activeMatch) {

  /** Decisões prevalecem sobre a data; a virada do dia nunca grava fato financeiro. */
  public static OccurrenceState state(
      LocalDate expectedOn, LocalDate today, boolean matched, boolean skipped) {
    if (matched) {
      return OccurrenceState.MATCHED;
    }
    if (skipped) {
      return OccurrenceState.SKIPPED;
    }
    if (expectedOn.isAfter(today)) {
      return OccurrenceState.UPCOMING;
    }
    return expectedOn.isEqual(today) ? OccurrenceState.DUE : OccurrenceState.OVERDUE;
  }

  public OccurrenceState state(LocalDate today) {
    return state(expectedOn, today, activeMatch != null, skipped);
  }

  /** Compõe o previsto em aberto: vigente, dentro da janela e sem decisão que a encerre. */
  public boolean isOpenExpectation(LocalDate today, LocalDate windowEnd) {
    return availability == Availability.ACTIVE
        && !expectedOn.isAfter(windowEnd)
        && state(today).isOpen();
  }
}
