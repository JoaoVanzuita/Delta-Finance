package com.deltafinance.unit.recurring;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.recurring.domain.Direction;
import com.deltafinance.recurring.domain.RecurringMatchingPolicy;
import com.deltafinance.recurring.domain.RecurringMatchingPolicy.Entry;
import com.deltafinance.recurring.domain.RecurringMatchingPolicy.Expectation;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Elegibilidade obrigatória e tolerâncias de sugestão. */
class RecurringMatchingTest {

  private static final UUID ACCOUNT = UUID.randomUUID();
  private static final LocalDate EXPECTED = LocalDate.parse("2027-05-10");
  private static final Expectation HUNDRED =
      new Expectation(ACCOUNT, "BRL", Direction.EXPENSE, EXPECTED, new BigDecimal("100.00"));
  private static final Expectation UNKNOWN =
      new Expectation(ACCOUNT, "BRL", Direction.EXPENSE, EXPECTED, null);

  private static Entry debit(String amount, String postedOn) {
    return new Entry(
        ACCOUNT, "BRL", new BigDecimal(amount).negate(), LocalDate.parse(postedOn), true);
  }

  @Test
  void valorExatoDentroDeTresDiasDispensaContraparte() {
    assertThat(RecurringMatchingPolicy.suggestible(HUNDRED, debit("100.00", "2027-05-07"), false))
        .isTrue();
    assertThat(RecurringMatchingPolicy.suggestible(HUNDRED, debit("100.00", "2027-05-13"), false))
        .isTrue();
    assertThat(RecurringMatchingPolicy.suggestible(HUNDRED, debit("100.00", "2027-05-06"), false))
        .isFalse();
    assertThat(RecurringMatchingPolicy.suggestible(HUNDRED, debit("100.00", "2027-05-14"), false))
        .isFalse();
  }

  @Test
  void cincoPorCentoExigeContraparteEstruturadaESemArredondar() {
    for (String amount : new String[] {"95.00", "105.00"}) {
      for (String date : new String[] {"2027-05-07", "2027-05-13"}) {
        assertThat(RecurringMatchingPolicy.suggestible(HUNDRED, debit(amount, date), true))
            .as(amount + " " + date)
            .isTrue();
        assertThat(RecurringMatchingPolicy.suggestible(HUNDRED, debit(amount, date), false))
            .isFalse();
      }
    }
    assertThat(RecurringMatchingPolicy.suggestible(HUNDRED, debit("94.99", "2027-05-10"), true))
        .isFalse();
    assertThat(RecurringMatchingPolicy.suggestible(HUNDRED, debit("105.01", "2027-05-10"), true))
        .isFalse();
  }

  @Test
  void valorDesconhecidoSoAdmiteEscolhaManual() {
    assertThat(RecurringMatchingPolicy.suggestible(UNKNOWN, debit("95.00", "2027-05-10"), true))
        .isFalse();
    assertThat(RecurringMatchingPolicy.selectable(UNKNOWN, debit("95.00", "2027-05-10"))).isTrue();
  }

  @Test
  void manualFlexibilizaSomenteDataEValor() {
    assertThat(RecurringMatchingPolicy.selectable(HUNDRED, debit("900.00", "2027-08-01"))).isTrue();
    LocalDate date = EXPECTED;
    BigDecimal out = new BigDecimal("-100.00");
    assertThat(
            RecurringMatchingPolicy.selectable(
                HUNDRED, new Entry(UUID.randomUUID(), "BRL", out, date, true)))
        .isFalse();
    assertThat(
            RecurringMatchingPolicy.selectable(HUNDRED, new Entry(ACCOUNT, "USD", out, date, true)))
        .isFalse();
    assertThat(
            RecurringMatchingPolicy.selectable(
                HUNDRED, new Entry(ACCOUNT, "BRL", out.negate(), date, true)))
        .isFalse();
    assertThat(
            RecurringMatchingPolicy.selectable(
                HUNDRED, new Entry(ACCOUNT, "BRL", BigDecimal.ZERO, date, true)))
        .isFalse();
    assertThat(
            RecurringMatchingPolicy.selectable(
                HUNDRED, new Entry(ACCOUNT, "BRL", out, date, false)))
        .as("natureza ou efetivação incompatível")
        .isFalse();
  }
}
