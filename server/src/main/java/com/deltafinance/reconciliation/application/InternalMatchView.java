package com.deltafinance.reconciliation.application;

import com.deltafinance.reconciliation.domain.InternalMatch;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Visão pública de correspondência interna.
 *
 * <p>As pernas e as diferenças são montadas no backend. {@code differenceAmount} é nulo quando as
 * moedas diferem ou quando falta uma perna; {@code differenceDays} é a diferença absoluta em dias.
 * Em um pagamento comprovado pela fatura fechada, {@code credit} é nulo e {@code invoiceId}
 * identifica o alvo.
 */
public record InternalMatchView(
    UUID id,
    String kind,
    UUID debitTransactionId,
    UUID creditTransactionId,
    UUID invoiceId,
    InternalMatchLeg debit,
    InternalMatchLeg credit,
    String differenceAmount,
    Integer differenceDays,
    BigDecimal score,
    String status,
    String origin,
    String reason,
    Instant decidedAt,
    String criteriaVersion,
    List<String> actions) {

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
        match.getInvoiceId(),
        debit,
        credit,
        differenceAmount,
        differenceDays,
        match.getScore(),
        match.getStatus().name(),
        match.getOrigin() == null ? null : match.getOrigin().name(),
        match.getReason(),
        match.getDecidedAt(),
        match.getCriteriaVersion(),
        actions(match));
  }

  private static List<String> actions(InternalMatch match) {
    return switch (match.getStatus()) {
      case PENDING -> List.of("CONFIRM", "REJECT");
      case CONFIRMED -> match.isAutomatic() ? List.of("UNDO") : List.of();
      case REJECTED, INVALIDATED -> List.of();
    };
  }
}
