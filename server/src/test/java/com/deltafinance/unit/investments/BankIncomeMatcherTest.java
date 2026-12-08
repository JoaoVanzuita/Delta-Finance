package com.deltafinance.unit.investments;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.investments.application.BankIncomeMatcher;
import com.deltafinance.investments.application.BankIncomeMatcher.Candidate;
import com.deltafinance.investments.application.BankIncomeMatcher.Reference;
import com.deltafinance.investments.application.BankIncomeMatcher.Result;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class BankIncomeMatcherTest {

  private static final UUID POSITION = id(100);
  private static final UUID OTHER_POSITION = id(200);
  private static final LocalDate DAY = LocalDate.parse("2026-11-10");

  @ParameterizedTest
  @CsvSource(
      nullValues = "-",
      value = {
        // bruto, líquido, JCP na referência, valor do crédito, JCP no crédito, casa
        "100.00, 90.00, false, 90.00, false, true",
        "100.00, 90.00, false, 100.00, false, true",
        "100.00, -, true, 85.00, false, true",
        "100.00, -, false, 85.00, true, true",
        "100.00, -, false, 85.00, false, false",
        "10.10, -, true, 8.57, false, true",
        "10.10, -, true, 8.60, false, false",
        "40.00, -, false, 40.01, false, true",
        "40.00, -, false, 39.99, false, true",
        "40.00, -, false, 40.02, false, false",
        "40.00, -, false, 39.98, false, false"
      })
  void casaPorLiquidoBrutoOuOitentaECincoPorCentoNoJcp(
      String gross,
      String net,
      boolean referenceJcp,
      String amount,
      boolean creditJcp,
      boolean matches) {
    Result result =
        BankIncomeMatcher.match(
            List.of(provider("p", POSITION, DAY, gross, net, referenceJcp)),
            List.of(credit(1, POSITION, DAY, amount, creditJcp)));

    assertThat(result.suppressed()).hasSize(matches ? 1 : 0);
  }

  @ParameterizedTest
  @CsvSource({"5, true", "-5, true", "6, false", "-6, false"})
  void janelaDeCincoDias(int offset, boolean matches) {
    Result result =
        BankIncomeMatcher.match(
            List.of(manual("m", POSITION, DAY, "10.00")),
            List.of(credit(1, POSITION, DAY.plusDays(offset), "10.00", false)));

    assertThat(result.suppressed()).hasSize(matches ? 1 : 0);
  }

  @Test
  void umaReferenciaSuprimeSoOCreditoDeMenorIdentificador() {
    Result result =
        BankIncomeMatcher.match(
            List.of(manual("m", POSITION, DAY, "10.00")),
            List.of(
                credit(2, POSITION, DAY, "10.00", false),
                credit(1, POSITION, DAY, "10.00", false)));

    assertThat(result.suppressed()).containsExactly(id(1));
  }

  @Test
  void duasReferenciasSuprimemOsDoisCreditos() {
    Result result =
        BankIncomeMatcher.match(
            List.of(manual("a", POSITION, DAY, "10.00"), manual("b", POSITION, DAY, "10.00")),
            List.of(
                credit(1, POSITION, DAY, "10.00", false),
                credit(2, POSITION, DAY, "10.00", false)));

    assertThat(result.suppressed()).containsExactlyInAnyOrder(id(1), id(2));
    assertThat(result.possibleDuplicates()).isEmpty();
  }

  @Test
  void desempataPorMenorDistanciaEDepoisDataMaisAntiga() {
    Result closest =
        BankIncomeMatcher.match(
            List.of(manual("m", POSITION, DAY, "10.00")),
            List.of(
                credit(1, POSITION, DAY.minusDays(3), "10.00", false),
                credit(2, POSITION, DAY.plusDays(2), "10.00", false)));
    Result oldest =
        BankIncomeMatcher.match(
            List.of(manual("m", POSITION, DAY, "10.00")),
            List.of(
                credit(1, POSITION, DAY.plusDays(2), "10.00", false),
                credit(2, POSITION, DAY.minusDays(2), "10.00", false)));

    assertThat(closest.suppressed()).containsExactly(id(2));
    assertThat(oldest.suppressed()).containsExactly(id(2));
  }

  @Test
  void creditoSemPosicaoOuDeOutraPosicaoNuncaEhSuprimidoNemApontado() {
    Result result =
        BankIncomeMatcher.match(
            List.of(manual("m", POSITION, DAY, "10.00")),
            List.of(
                credit(1, null, DAY, "10.00", false),
                credit(2, OTHER_POSITION, DAY, "10.00", false)));

    assertThat(result.suppressed()).isEmpty();
    assertThat(result.possibleDuplicates()).isEmpty();
  }

  @Test
  void instituicaoEManualEquivalentesNaoSeSuprimem() {
    Result result =
        BankIncomeMatcher.match(
            List.of(
                provider("p", POSITION, DAY, "10.00", null, false),
                manual("m", POSITION, DAY, "10.00")),
            List.of());

    assertThat(result.suppressed()).isEmpty();
    assertThat(result.possibleDuplicates()).isEmpty();
  }

  @Test
  void possivelDuplicidadeSoNoManualSemParApontandoOCreditoMaisProximo() {
    Result result =
        BankIncomeMatcher.match(
            List.of(
                provider("p", POSITION, DAY, "99.00", null, false),
                manual("m", POSITION, DAY, "45.00")),
            List.of(
                credit(1, POSITION, DAY.minusDays(4), "43.10", false),
                credit(2, POSITION, DAY.minusDays(2), "43.10", false),
                credit(3, POSITION, DAY.plusDays(6), "43.10", false)));

    assertThat(result.suppressed()).isEmpty();
    assertThat(result.possibleDuplicates()).containsOnlyKeys("m");
    assertThat(result.possibleDuplicates().get("m").transactionId()).isEqualTo(id(2));
  }

  @Test
  void creditoSuprimidoNaoEhApontadoComoDuplicidade() {
    Result result =
        BankIncomeMatcher.match(
            List.of(
                provider("p", POSITION, DAY, "43.10", null, false),
                manual("m", POSITION, DAY, "45.00")),
            List.of(credit(1, POSITION, DAY, "43.10", false)));

    assertThat(result.suppressed()).containsExactly(id(1));
    assertThat(result.possibleDuplicates()).isEmpty();
  }

  @Test
  void resultadoNaoDependeDaOrdemDeEntrada() {
    List<Reference> references =
        new ArrayList<>(
            List.of(
                manual("a", POSITION, DAY, "10.00"),
                manual("b", POSITION, DAY.plusDays(1), "10.00"),
                manual("c", POSITION, DAY.plusDays(1), "12.00")));
    List<Candidate> candidates =
        new ArrayList<>(
            List.of(
                credit(1, POSITION, DAY, "10.00", false),
                credit(2, POSITION, DAY, "10.00", false),
                credit(3, POSITION, DAY.plusDays(2), "10.00", false),
                credit(4, POSITION, DAY.plusDays(2), "11.00", false)));
    Result expected = BankIncomeMatcher.match(references, candidates);

    for (int seed = 0; seed < 10; seed++) {
      Collections.shuffle(references, new Random(seed));
      Collections.shuffle(candidates, new Random(seed + 1));
      assertThat(BankIncomeMatcher.match(references, candidates)).isEqualTo(expected);
    }
  }

  private static Reference provider(
      String key, UUID position, LocalDate date, String gross, String net, boolean jcp) {
    return new Reference(
        key,
        position,
        date,
        new BigDecimal(gross),
        net == null ? null : new BigDecimal(net),
        jcp,
        false,
        "BRL");
  }

  private static Reference manual(String key, UUID position, LocalDate date, String amount) {
    return new Reference(key, position, date, new BigDecimal(amount), null, false, true, "BRL");
  }

  private static Candidate credit(
      int number, UUID position, LocalDate date, String amount, boolean jcp) {
    return new Candidate(id(number), position, date, new BigDecimal(amount), jcp, "BRL");
  }

  private static UUID id(int number) {
    return new UUID(0, number);
  }
}
