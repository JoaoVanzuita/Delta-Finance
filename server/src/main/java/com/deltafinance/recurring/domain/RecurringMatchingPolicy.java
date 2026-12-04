package com.deltafinance.recurring.domain;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

/**
 * Elegibilidade e tolerâncias.
 *
 * <p>A escolha manual flexibiliza somente data e valor. A sugestão exige proximidade de três dias e
 * valor exato, ou até 5% quando há contraparte estruturada independente da descrição.
 */
public final class RecurringMatchingPolicy {

  public static final int WINDOW_DAYS = 3;
  private static final BigDecimal TOLERANCE_PERCENT = BigDecimal.valueOf(5);
  private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

  private RecurringMatchingPolicy() {}

  /** O que a ocorrência espera; {@code amount} nulo é valor em aberto. */
  public record Expectation(
      UUID accountId, String currency, Direction direction, LocalDate on, BigDecimal amount) {}

  /**
   * Fato do extrato; {@code amount} é assinado e {@code compatibleNature} resume efetivação,
   * disponibilidade e natureza econômica.
   */
  public record Entry(
      UUID accountId,
      String currency,
      BigDecimal amount,
      LocalDate postedOn,
      boolean compatibleNature) {}

  /** Condições obrigatórias, válidas para as duas modalidades. */
  public static boolean selectable(Expectation expected, Entry entry) {
    return entry.compatibleNature()
        && expected.accountId().equals(entry.accountId())
        && expected.currency().equalsIgnoreCase(entry.currency())
        && entry.amount().signum() == (expected.direction() == Direction.INCOME ? 1 : -1);
  }

  public static boolean suggestible(
      Expectation expected, Entry entry, boolean counterpartyIdentified) {
    if (!selectable(expected, entry)
        || expected.amount() == null
        || Math.abs(ChronoUnit.DAYS.between(expected.on(), entry.postedOn())) > WINDOW_DAYS) {
      return false;
    }
    BigDecimal difference = entry.amount().abs().subtract(expected.amount()).abs();
    if (difference.signum() == 0) {
      return true;
    }
    return counterpartyIdentified
        && difference.multiply(HUNDRED).compareTo(expected.amount().multiply(TOLERANCE_PERCENT))
            <= 0;
  }
}
