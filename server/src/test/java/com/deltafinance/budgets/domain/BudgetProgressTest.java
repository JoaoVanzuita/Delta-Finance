package com.deltafinance.budgets.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class BudgetProgressTest {

  @Test
  void fronteirasDeOitentaEPorCentoEmCentavos() {
    assertBand("79.99", BudgetProgress.Band.NORMAL, "79.99");
    assertBand("80.00", BudgetProgress.Band.NEAR, "80");
    assertBand("99.99", BudgetProgress.Band.NEAR, "99.99");
    assertBand("100.00", BudgetProgress.Band.REACHED, "100");
    assertBand("100.01", BudgetProgress.Band.EXCEEDED, "100.01");
  }

  @Test
  void restanteTemSinalEPercentualUltrapassaCem() {
    BudgetProgress progress = BudgetProgress.of(new BigDecimal("400.00"), new BigDecimal("410.00"));
    assertThat(progress.remaining()).isEqualByComparingTo("-10.00");
    assertThat(progress.percentage()).isEqualByComparingTo("102.5");
    assertThat(progress.band()).isEqualTo(BudgetProgress.Band.EXCEEDED);
  }

  @Test
  void fronteirasDeCentavosPermanecemCorretasComLimiteGrande() {
    BigDecimal limit = new BigDecimal("999999999999.99");
    // 80% do limite é 799999999999.992, entre os centavos vizinhos.
    assertThat(BudgetProgress.of(limit, new BigDecimal("799999999999.99")).band())
        .isEqualTo(BudgetProgress.Band.NORMAL);
    assertThat(BudgetProgress.of(limit, new BigDecimal("800000000000.00")).band())
        .isEqualTo(BudgetProgress.Band.NEAR);
    assertThat(BudgetProgress.of(limit, new BigDecimal("999999999999.99")).band())
        .isEqualTo(BudgetProgress.Band.REACHED);
    assertThat(BudgetProgress.of(limit, new BigDecimal("1000000000000.00")).band())
        .isEqualTo(BudgetProgress.Band.EXCEEDED);
  }

  @Test
  void gastoDesconhecidoNaoProduzMetricas() {
    BudgetProgress progress = BudgetProgress.of(new BigDecimal("100.00"), null);
    assertThat(progress.spent()).isNull();
    assertThat(progress.remaining()).isNull();
    assertThat(progress.percentage()).isNull();
    assertThat(progress.band()).isNull();
  }

  private static void assertBand(String spent, BudgetProgress.Band band, String percentage) {
    BudgetProgress progress = BudgetProgress.of(new BigDecimal("100.00"), new BigDecimal(spent));
    assertThat(progress.band()).isEqualTo(band);
    assertThat(progress.percentage()).isEqualByComparingTo(percentage);
  }
}
