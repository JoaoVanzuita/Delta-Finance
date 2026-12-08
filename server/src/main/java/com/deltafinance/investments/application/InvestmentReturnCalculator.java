package com.deltafinance.investments.application;

import com.deltafinance.shared.money.Money;
import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Cálculo puro do rendimento mensal pelo Dietz modificado.
 *
 * <p>Não conhece banco, sessão ou apresentação. Ganho = valorização + proventos; valorização =
 * valor final − valor inicial − aplicado líquido. O capital ponderado usa o tempo civil em que cada
 * fluxo afetou a carteira: peso {@code (E − d) / (E − B)}. Precisão intermediária DECIMAL128 e
 * arredondamento final HALF_EVEN.
 *
 * <p>{@code rate = null} significa indisponível; {@code rate = 0.000000} é zero conhecido. Apenas a
 * indisponibilidade interrompe o acumulado.
 */
public final class InvestmentReturnCalculator {

  public static final int RATE_SCALE = 6;
  public static final String INVALID_RATE_BASE = "INVALID_RATE_BASE";

  private static final BigDecimal HUNDRED = new BigDecimal("100");
  private static final MathContext PRECISION = MathContext.DECIMAL128;

  private InvestmentReturnCalculator() {}

  public static MonthResult month(MonthInput input) {
    Set<String> reasons = new LinkedHashSet<>(input.reasons());
    BigDecimal netApplied = zero(input.netApplied());
    BigDecimal income = zero(input.income());
    BigDecimal startValue = input.startValue();
    BigDecimal endValue = input.endValue();

    BigDecimal appreciation = null;
    BigDecimal gain = null;
    BigDecimal rate = null;
    if (startValue != null && endValue != null) {
      appreciation =
          endValue
              .subtract(startValue)
              .subtract(netApplied)
              .setScale(Money.SCALE, RoundingMode.HALF_EVEN);
      gain = appreciation.add(income).setScale(Money.SCALE, RoundingMode.HALF_EVEN);
      BigDecimal weightedBase =
          weightedBase(startValue, input.flows(), input.startDate(), input.endDate());
      if (startValue.signum() <= 0 || weightedBase.signum() <= 0) {
        reasons.add(INVALID_RATE_BASE);
      } else {
        rate =
            gain.multiply(HUNDRED, PRECISION)
                .divide(weightedBase, PRECISION)
                .setScale(RATE_SCALE, RoundingMode.HALF_EVEN);
      }
    } else if (startValue == null) {
      reasons.add("NO_OPENING_VALUE");
    }
    // Sem a base completa, os componentes observáveis (proventos, fluxos e saldo final) continuam
    // informativos, mas os derivados não são inventados.

    boolean partial =
        input.throughToday()
            || !input.evidenceComplete()
            || reasons.stream().anyMatch(reason -> !INVALID_RATE_BASE.equals(reason));
    String quality;
    if (startValue == null) {
      quality = "UNAVAILABLE";
    } else if (endValue == null) {
      quality = "PARTIAL";
    } else {
      quality = partial ? "PARTIAL" : "COMPLETE";
    }
    return new MonthResult(
        input.month(),
        input.startDate(),
        input.endDate(),
        input.throughToday(),
        startValue,
        endValue,
        netApplied,
        income,
        appreciation,
        gain,
        rate,
        reasons,
        quality);
  }

  /** Compõe as taxas mensais do intervalo; um mês indisponível interrompe o resultado. */
  public static Accumulated accumulated(List<MonthResult> months, YearMonth from, YearMonth to) {
    if (months.isEmpty()) {
      return new Accumulated(from, to, null, "UNAVAILABLE");
    }
    boolean anyRate = false;
    boolean partial = false;
    for (MonthResult month : months) {
      if (month.rate() != null) {
        anyRate = true;
      }
      if (!"COMPLETE".equals(month.quality())) {
        partial = true;
      }
    }
    boolean interrupted = months.stream().anyMatch(month -> month.rate() == null);
    if (interrupted) {
      return new Accumulated(from, to, null, anyRate ? "PARTIAL" : "UNAVAILABLE");
    }
    BigDecimal factor = BigDecimal.ONE;
    for (MonthResult month : months) {
      BigDecimal monthlyFactor =
          BigDecimal.ONE.add(month.rate().divide(HUNDRED, PRECISION), PRECISION);
      factor = factor.multiply(monthlyFactor, PRECISION);
    }
    BigDecimal rate =
        factor
            .subtract(BigDecimal.ONE, PRECISION)
            .multiply(HUNDRED, PRECISION)
            .setScale(RATE_SCALE, RoundingMode.HALF_EVEN);
    return new Accumulated(
        from, to, rate, partial || months.size() != count(from, to) ? "PARTIAL" : "COMPLETE");
  }

  /** {@code rate − reference}, em pontos percentuais, ou nulo quando falta um dos dois. */
  public static BigDecimal difference(BigDecimal rate, BigDecimal reference) {
    if (rate == null || reference == null) {
      return null;
    }
    return rate.subtract(reference).setScale(RATE_SCALE, RoundingMode.HALF_EVEN);
  }

  private static BigDecimal weightedBase(
      BigDecimal startValue, List<Flow> flows, LocalDate startDate, LocalDate endDate) {
    if (startDate == null || endDate == null) {
      return BigDecimal.ZERO;
    }
    long days = ChronoUnit.DAYS.between(startDate, endDate);
    if (days <= 0) {
      return BigDecimal.ZERO;
    }
    BigDecimal denominator = BigDecimal.valueOf(days);
    BigDecimal base = startValue;
    for (Flow flow : flows) {
      if (flow.date() == null || flow.amount() == null) {
        continue;
      }
      long remaining = days - ChronoUnit.DAYS.between(startDate, flow.date());
      BigDecimal weight = BigDecimal.valueOf(remaining).divide(denominator, PRECISION);
      base = base.add(flow.amount().multiply(weight, PRECISION), PRECISION);
    }
    return base;
  }

  private static long count(YearMonth from, YearMonth to) {
    return ChronoUnit.MONTHS.between(from, to) + 1;
  }

  private static BigDecimal zero(BigDecimal value) {
    return value == null ? BigDecimal.ZERO : value;
  }

  /** Fluxo assinado e datado usado no peso. */
  public record Flow(LocalDate date, BigDecimal amount) {}

  /**
   * Entrada mensal. {@code startValue}/{@code endValue} nulos representam ausência de base
   * observada. {@code evidenceComplete} indica se limites, fluxos e posições sustentam a leitura
   * completa sem motivos de cobertura.
   */
  public record MonthInput(
      YearMonth month,
      LocalDate startDate,
      LocalDate endDate,
      boolean throughToday,
      BigDecimal startValue,
      BigDecimal endValue,
      BigDecimal netApplied,
      BigDecimal income,
      List<Flow> flows,
      Set<String> reasons,
      boolean evidenceComplete) {

    public MonthInput {
      flows = flows == null ? List.of() : List.copyOf(flows);
      reasons = reasons == null ? Set.of() : Set.copyOf(reasons);
    }
  }

  /** Resultado de um mês; {@code rate} nulo é indisponível. */
  public record MonthResult(
      YearMonth month,
      LocalDate startDate,
      LocalDate endDate,
      boolean throughToday,
      BigDecimal startValue,
      BigDecimal endValue,
      BigDecimal netApplied,
      BigDecimal income,
      BigDecimal appreciation,
      BigDecimal gain,
      BigDecimal rate,
      Set<String> reasons,
      String quality) {

    public MonthResult {
      reasons = Set.copyOf(reasons);
    }
  }

  /** Resultado acumulado do intervalo efetivamente calculável. */
  public record Accumulated(YearMonth from, YearMonth to, BigDecimal rate, String quality) {}
}
