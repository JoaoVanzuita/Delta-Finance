package com.deltafinance.recurring.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Decisão sobre o par. Campos do extrato ficam nulos depois do expurgo da origem. */
public record RecurringMatch(
    UUID id,
    UUID occurrenceId,
    UUID transactionId,
    MatchOrigin origin,
    MatchState state,
    long version,
    Long observedRevision,
    LocalDate observedPostedOn,
    BigDecimal observedAmount,
    String reason,
    Instant decidedAt) {

  /** Versão do critério de elegibilidade aplicado na confirmação. */
  public static final int CRITERION_VERSION = 1;
}
