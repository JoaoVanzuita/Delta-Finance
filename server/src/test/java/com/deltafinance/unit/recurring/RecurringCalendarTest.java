package com.deltafinance.unit.recurring;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.deltafinance.recurring.domain.Frequency;
import com.deltafinance.recurring.domain.OccurrenceState;
import com.deltafinance.recurring.domain.RecurringCalendar;
import com.deltafinance.recurring.domain.RecurringOccurrence;
import com.deltafinance.shared.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Datas de calendário, janela inclusiva e precedência de estados. */
class RecurringCalendarTest {

  private static final ZoneId SAO_PAULO = ZoneId.of("America/Sao_Paulo");

  private static LocalDate day(String value) {
    return LocalDate.parse(value);
  }

  private static List<LocalDate> dates(Frequency frequency, String anchor, String from, String to) {
    return RecurringCalendar.dates(frequency, day(anchor), day(from), day(to));
  }

  @Test
  void mensalAjustaFimDeMesEVoltaAoDiaOriginal() {
    for (int original : new int[] {29, 30, 31}) {
      String anchor = "2027-01-" + original;
      assertThat(dates(Frequency.MONTHLY, anchor, "2027-02-01", "2027-03-31"))
          .containsExactly(day("2027-02-28"), day("2027-03-" + original));
      assertThat(dates(Frequency.MONTHLY, anchor, "2028-02-01", "2028-03-31"))
          .containsExactly(day("2028-02-29"), day("2028-03-" + original));
    }
    assertThat(dates(Frequency.MONTHLY, "2027-01-31", "2027-04-01", "2027-05-31"))
        .containsExactly(day("2027-04-30"), day("2027-05-31"));
  }

  @Test
  void anualDe29DeFevereiroUsa28EmAnoComum() {
    assertThat(dates(Frequency.YEARLY, "2028-02-29", "2028-01-01", "2032-12-31"))
        .containsExactly(
            day("2028-02-29"),
            day("2029-02-28"),
            day("2030-02-28"),
            day("2031-02-28"),
            day("2032-02-29"));
  }

  @Test
  void semanalAvancaSeteDiasCivisSemDeslocarFeriado() {
    assertThat(dates(Frequency.WEEKLY, "2026-12-25", "2026-12-25", "2027-01-08"))
        .containsExactly(day("2026-12-25"), day("2027-01-01"), day("2027-01-08"));
    assertThat(dates(Frequency.WEEKLY, "2026-12-25", "2026-12-26", "2027-01-01"))
        .containsExactly(day("2027-01-01"));
  }

  @Test
  void naoGeraAntesDaPrimeiraData() {
    assertThat(dates(Frequency.MONTHLY, "2027-05-05", "2027-01-01", "2027-05-04")).isEmpty();
    assertThat(dates(Frequency.MONTHLY, "2027-05-05", "2027-05-05", "2027-05-05"))
        .containsExactly(day("2027-05-05"));
  }

  @Test
  void janelaInclusivaDeUmANoventaDias() {
    LocalDate today = day("2027-05-04");
    assertThat(RecurringCalendar.windowEnd(today, 1)).isEqualTo(today);
    assertThat(RecurringCalendar.windowEnd(today, 60)).isEqualTo(day("2027-07-02"));
    assertThat(RecurringCalendar.windowEnd(today, 90)).isEqualTo(day("2027-08-01"));
    assertThatThrownBy(() -> RecurringCalendar.windowEnd(today, 0))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> RecurringCalendar.windowEnd(today, 91))
        .isInstanceOf(IllegalArgumentException.class);
    assertThat(dates(Frequency.WEEKLY, "2027-05-04", "2027-05-04", "2027-08-01").size())
        .isEqualTo(13);
  }

  @Test
  void estadoSegueODiaEmSaoPauloEDecisoesPrevalecem() {
    LocalDate expected = day("2027-05-05");
    assertThat(stateAt("2027-05-05T02:59:59Z", expected)).isEqualTo(OccurrenceState.UPCOMING);
    assertThat(stateAt("2027-05-05T03:00:00Z", expected)).isEqualTo(OccurrenceState.DUE);
    assertThat(stateAt("2027-05-06T02:59:59Z", expected)).isEqualTo(OccurrenceState.DUE);
    assertThat(stateAt("2027-05-06T03:00:00Z", expected)).isEqualTo(OccurrenceState.OVERDUE);
    assertThat(RecurringOccurrence.state(expected, day("2027-05-09"), true, false))
        .isEqualTo(OccurrenceState.MATCHED);
    assertThat(RecurringOccurrence.state(expected, day("2027-05-09"), false, true))
        .isEqualTo(OccurrenceState.SKIPPED);
  }

  private static OccurrenceState stateAt(String instant, LocalDate expected) {
    Clock clock = Clock.fixed(Instant.parse(instant), SAO_PAULO);
    return RecurringOccurrence.state(expected, clock.today(), false, false);
  }
}
