package com.deltafinance.shared.time;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.MonthDay;
import java.util.Set;

/** Dias úteis bancários nacionais. */
public final class BankingCalendar {

  private static final Set<MonthDay> FIXED_HOLIDAYS =
      Set.of(
          MonthDay.of(1, 1),
          MonthDay.of(4, 21),
          MonthDay.of(5, 1),
          MonthDay.of(9, 7),
          MonthDay.of(10, 12),
          MonthDay.of(11, 2),
          MonthDay.of(11, 15),
          MonthDay.of(11, 20),
          MonthDay.of(12, 25));

  /** Carnaval (segunda e terça), Sexta-feira Santa e Corpus Christi, em dias após a Páscoa. */
  private static final Set<Long> EASTER_OFFSETS = Set.of(-48L, -47L, -2L, 60L);

  private BankingCalendar() {}

  public static boolean isBusinessDay(LocalDate date) {
    return date.getDayOfWeek() != DayOfWeek.SATURDAY
        && date.getDayOfWeek() != DayOfWeek.SUNDAY
        && !FIXED_HOLIDAYS.contains(MonthDay.from(date))
        && !EASTER_OFFSETS.contains(date.toEpochDay() - easter(date.getYear()).toEpochDay());
  }

  /** A própria data quando já é dia útil. */
  public static LocalDate nextBusinessDay(LocalDate date) {
    LocalDate candidate = date;
    while (!isBusinessDay(candidate)) {
      candidate = candidate.plusDays(1);
    }
    return candidate;
  }

  /** Algoritmo gregoriano anônimo (Meeus). */
  private static LocalDate easter(int year) {
    int a = year % 19;
    int b = year / 100;
    int c = year % 100;
    int h = (19 * a + b - b / 4 - (b - (b + 8) / 25 + 1) / 3 + 15) % 30;
    int l = (32 + 2 * (b % 4) + 2 * (c / 4) - h - c % 4) % 7;
    int m = (a + 11 * h + 22 * l) / 451;
    int n = h + l - 7 * m + 114;
    return LocalDate.of(year, n / 31, n % 31 + 1);
  }
}
