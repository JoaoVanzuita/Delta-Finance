package com.deltafinance.reconciliation.application;

import com.deltafinance.reconciliation.domain.InternalMatch;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Visão pública de correspondência interna.
 *
 * <p>As pernas e as diferenças são montadas no backend. {@code differenceAmount} é nulo quando as
 * moedas diferem ou quando falta uma perna; {@code differenceDays} é a diferença absoluta em dias.
 */
public record InternalMatchView(
    UUID id,
    String kind,
    UUID debitTransactionId,
    UUID creditTransactionId,
    InternalMatchLeg debit,
    InternalMatchLeg credit,
    String differenceAmount,
    Integer differenceDays,
    BigDecimal score,
    String status,
    String reason,
    Instant decidedAt,
    String criteriaVersion) {

  public static InternalMatchView from(
      InternalMatch match,
      InternalMatchLeg debit,
      InternalMatchLeg credit,
      String differenceAmount,
      Integer differenceDays) {
    return new InternalMatchView(
        match.getId(),
        match.getKind().name(),
        match.getDebitTransactionId(),
        match.getCreditTransactionId(),
        debit,
        credit,
        differenceAmount,
        differenceDays,
        match.getScore(),
        match.getStatus().name(),
        match.getReason(),
        match.getDecidedAt(),
        match.getCriteriaVersion());
  }
}
