package com.deltafinance.budgets.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

/** Progresso de um limite mensal, calculado pelo backend em centavos. */
public record BudgetProgress(
    BigDecimal limit, BigDecimal spent, BigDecimal remaining, BigDecimal percentage, Band band) {

  public enum Band {
    NORMAL,
    NEAR,
    REACHED,
    EXCEEDED
  }

  public BudgetProgress {
    Objects.requireNonNull(limit, "limit");
    if (limit.signum() <= 0) {
      throw new IllegalArgumentException("O limite deve ser positivo");
    }
  }

  /** Calcula o progresso; gasto desconhecido não produz restante, percentual nem faixa. */
  public static BudgetProgress of(BigDecimal limit, BigDecimal spent) {
    Objects.requireNonNull(limit, "limit");
    if (limit.signum() <= 0) {
      throw new IllegalArgumentException("O limite deve ser positivo");
    }
    if (spent == null) {
      return new BudgetProgress(limit, null, null, null, null);
    }
    BigDecimal remaining = limit.subtract(spent);
    BigDecimal percentage =
        spent
            .multiply(BigDecimal.valueOf(100))
            .divide(limit, 6, RoundingMode.HALF_EVEN)
            .stripTrailingZeros();
    Band band;
    BigDecimal threshold = limit.multiply(new BigDecimal("0.80"));
    if (spent.compareTo(limit) > 0) {
      band = Band.EXCEEDED;
    } else if (spent.compareTo(limit) == 0) {
      band = Band.REACHED;
    } else if (spent.compareTo(threshold) >= 0) {
      band = Band.NEAR;
    } else {
      band = Band.NORMAL;
    }
    return new BudgetProgress(limit, spent, remaining, percentage, band);
  }
}
