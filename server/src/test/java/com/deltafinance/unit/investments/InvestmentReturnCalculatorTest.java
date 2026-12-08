package com.deltafinance.unit.investments;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.investments.application.InvestmentReturnCalculator;
import com.deltafinance.investments.application.InvestmentReturnCalculator.Accumulated;
import com.deltafinance.investments.application.InvestmentReturnCalculator.Flow;
import com.deltafinance.investments.application.InvestmentReturnCalculator.MonthInput;
import com.deltafinance.investments.application.InvestmentReturnCalculator.MonthResult;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class InvestmentReturnCalculatorTest {

  private static final YearMonth NOVEMBER = YearMonth.parse("2026-11");
  private static final LocalDate START = LocalDate.parse("2026-10-31");
  private static final LocalDate END = LocalDate.parse("2026-11-30");

  @Test
  void mesSemFluxosCalculaDietzPelosProventos() {
    MonthResult result =
        InvestmentReturnCalculator.month(
            month("50000", "50000", "0", "400", List.of(), true, false));

    assertThat(result.appreciation()).isEqualByComparingTo("0.00");
    assertThat(result.gain()).isEqualByComparingTo("400.00");
    assertThat(result.rate()).isEqualByComparingTo("0.800000");
    assertThat(result.quality()).isEqualTo("COMPLETE");
  }

  @Test
  void aporteNoMeioDoMesPonderaPeloTempoRestante() {
    MonthResult result =
        InvestmentReturnCalculator.month(
            month(
                "50000",
                "60550",
                "10000",
                "0",
                List.of(new Flow(LocalDate.parse("2026-11-15"), new BigDecimal("10000"))),
                true,
                false));

    assertThat(result.appreciation()).isEqualByComparingTo("550.00");
    assertThat(result.gain()).isEqualByComparingTo("550.00");
    assertThat(result.rate()).isEqualByComparingTo("1.000000");
  }

  @Test
  void aporteNoUltimoDiaTemPesoZero() {
    MonthResult result =
        InvestmentCalculatorScenario.of(
            month(
                "50000",
                "60000",
                "10000",
                "0",
                List.of(new Flow(END, new BigDecimal("10000"))),
                true,
                false));

    assertThat(result.gain()).isEqualByComparingTo("0.00");
    assertThat(result.rate()).isEqualByComparingTo("0.000000");
  }

  @Test
  void resgateTotalProduzZeroConhecidoENaoIndisponivel() {
    MonthResult result =
        InvestmentCalculatorScenario.of(
            month(
                "50000",
                "0",
                "-50000",
                "0",
                List.of(new Flow(END, new BigDecimal("-50000"))),
                true,
                false));

    assertThat(result.gain()).isEqualByComparingTo("0.00");
    assertThat(result.rate()).isEqualByComparingTo("0.000000");
    assertThat(result.rate()).isNotNull();
    assertThat(result.quality()).isEqualTo("COMPLETE");
  }

  @Test
  void perdaSemFluxosPreservaSinalNegativo() {
    MonthResult result =
        InvestmentCalculatorScenario.of(month("50000", "49000", "0", "0", List.of(), true, false));

    assertThat(result.appreciation()).isEqualByComparingTo("-1000.00");
    assertThat(result.gain()).isEqualByComparingTo("-1000.00");
    assertThat(result.rate()).isEqualByComparingTo("-2.000000");
  }

  @Test
  void baseInicialZeroPreservaGanhoEMarcaTaxaIndisponivel() {
    MonthResult result =
        InvestmentCalculatorScenario.of(
            month(
                "0",
                "1020",
                "1000",
                "0",
                List.of(new Flow(LocalDate.parse("2026-11-05"), new BigDecimal("1000"))),
                true,
                false));

    assertThat(result.appreciation()).isEqualByComparingTo("20.00");
    assertThat(result.gain()).isEqualByComparingTo("20.00");
    assertThat(result.rate()).isNull();
    assertThat(result.reasons()).contains("INVALID_RATE_BASE");
    assertThat(result.quality()).isEqualTo("COMPLETE");
  }

  @Test
  void capitalPonderadoNaoPositivoImpedeTaxa() {
    MonthResult result =
        InvestmentCalculatorScenario.of(
            month(
                "1000",
                "0",
                "-3000",
                "0",
                List.of(new Flow(START.plusDays(1), new BigDecimal("-3000"))),
                true,
                false));

    assertThat(result.gain()).isEqualByComparingTo("2000.00");
    assertThat(result.rate()).isNull();
    assertThat(result.reasons()).contains("INVALID_RATE_BASE");
  }

  @Test
  void previaSemDuracaoNaoCalculaTaxa() {
    MonthResult result =
        InvestmentCalculatorScenario.of(
            new MonthInput(
                NOVEMBER,
                LocalDate.parse("2026-11-20"),
                LocalDate.parse("2026-11-20"),
                true,
                new BigDecimal("50000"),
                new BigDecimal("50000"),
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                List.of(),
                Set.of("PARTIAL_PERIOD"),
                false));

    assertThat(result.rate()).isNull();
    assertThat(result.reasons()).contains("INVALID_RATE_BASE");
    assertThat(result.quality()).isEqualTo("PARTIAL");
  }

  @Test
  void acumuladoNaoArredondaCadaMes() {
    Accumulated accumulated =
        InvestmentReturnCalculator.accumulated(
            List.of(result("1.000000"), result("2.000000")), NOVEMBER, NOVEMBER.plusMonths(1));

    assertThat(accumulated.rate()).isEqualByComparingTo("3.020000");
    assertThat(accumulated.quality()).isEqualTo("COMPLETE");
  }

  @Test
  void acumuladoInterrompeQuandoUmMesNaoTemTaxa() {
    Accumulated accumulated =
        InvestmentReturnCalculator.accumulated(
            List.of(result("0.500000"), nullRate(), result("1.000000")),
            NOVEMBER,
            NOVEMBER.plusMonths(2));

    assertThat(accumulated.rate()).isNull();
    assertThat(accumulated.quality()).isEqualTo("PARTIAL");
  }

  @Test
  void acumuladoSemNenhumaTaxaEhIndisponivel() {
    Accumulated accumulated =
        InvestmentReturnCalculator.accumulated(
            List.of(nullRate(), nullRate()), NOVEMBER, NOVEMBER.plusMonths(1));

    assertThat(accumulated.rate()).isNull();
    assertThat(accumulated.quality()).isEqualTo("UNAVAILABLE");
  }

  @Test
  void mesComTaxaZeroParticipaComoFatorUm() {
    Accumulated accumulated =
        InvestmentReturnCalculator.accumulated(
            List.of(result("0.000000"), result("1.000000")), NOVEMBER, NOVEMBER.plusMonths(1));

    assertThat(accumulated.rate()).isEqualByComparingTo("1.000000");
    assertThat(accumulated.quality()).isEqualTo("COMPLETE");
  }

  @Test
  void diferencaUsaTaxaMenosReferenciaEmPontosPercentuais() {
    assertThat(
            InvestmentReturnCalculator.difference(
                new BigDecimal("0.800000"), new BigDecimal("1.000000")))
        .isEqualByComparingTo("-0.200000");
    assertThat(InvestmentReturnCalculator.difference(null, new BigDecimal("1.0"))).isNull();
    assertThat(InvestmentReturnCalculator.difference(new BigDecimal("0.8"), null)).isNull();
  }

  @Test
  void previaAteHojeEhParcialEEntradaIntramensal() {
    MonthResult result =
        InvestmentCalculatorScenario.of(
            new MonthInput(
                NOVEMBER,
                LocalDate.parse("2026-11-10"),
                LocalDate.parse("2026-11-20"),
                true,
                new BigDecimal("50000"),
                new BigDecimal("50500"),
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                List.of(),
                Set.of("PARTIAL_PERIOD"),
                false));

    assertThat(result.rate()).isEqualByComparingTo("1.000000");
    assertThat(result.quality()).isEqualTo("PARTIAL");
    assertThat(result.throughToday()).isTrue();
  }

  private static MonthInput month(
      String startValue,
      String endValue,
      String netApplied,
      String income,
      List<Flow> flows,
      boolean evidenceComplete,
      boolean throughToday) {
    return new MonthInput(
        NOVEMBER,
        START,
        END,
        throughToday,
        new BigDecimal(startValue),
        new BigDecimal(endValue),
        new BigDecimal(netApplied),
        new BigDecimal(income),
        flows,
        Set.of(),
        evidenceComplete);
  }

  private static MonthResult result(String rate) {
    return new MonthResult(
        NOVEMBER,
        START,
        END,
        false,
        new BigDecimal("1000"),
        new BigDecimal("1000"),
        BigDecimal.ZERO,
        BigDecimal.ZERO,
        BigDecimal.ZERO,
        BigDecimal.ZERO,
        new BigDecimal(rate),
        Set.of(),
        "COMPLETE");
  }

  private static MonthResult nullRate() {
    return new MonthResult(
        NOVEMBER,
        START,
        END,
        false,
        null,
        null,
        BigDecimal.ZERO,
        BigDecimal.ZERO,
        null,
        null,
        null,
        Set.of("NO_OPENING_VALUE"),
        "UNAVAILABLE");
  }

  /** Atalho para manter os testes legíveis sem repetir a chamada. */
  private static final class InvestmentCalculatorScenario {
    private static MonthResult of(MonthInput input) {
      return InvestmentReturnCalculator.month(input);
    }
  }
}
