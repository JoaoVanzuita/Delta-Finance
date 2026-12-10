package com.deltafinance.shared.time;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class BankingCalendarTest {

  @Test
  void adiaFimDeSemanaEFeriadoBancario() {
    assertNext("2026-05-01", "2026-05-04");
    assertNext("2026-08-01", "2026-08-03");
    assertNext("2026-11-01", "2026-11-03");
    assertNext("2026-09-01", "2026-09-01");
  }

  @Test
  void fechamentoEm1DeJaneiroAdiaParaDiaUtil() {
    assertNext("2028-01-01", "2028-01-03");
  }

  @Test
  void reconheceFeriadosMoveis() {
    // Carnaval, Sexta-feira Santa e Corpus Christi de 2026.
    for (String date : new String[] {"2026-02-16", "2026-02-17", "2026-04-03", "2026-06-04"}) {
      assertThat(BankingCalendar.isBusinessDay(LocalDate.parse(date))).as(date).isFalse();
    }
  }

  private static void assertNext(String date, String expected) {
    assertThat(BankingCalendar.nextBusinessDay(LocalDate.parse(date)))
        .isEqualTo(LocalDate.parse(expected));
  }
}
