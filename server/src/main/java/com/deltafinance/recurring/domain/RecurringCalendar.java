package com.deltafinance.recurring.domain;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

/**
 * Cadência de calendário a partir da primeira data prevista (âncora).
 *
 * <p>Mensal e anual recalculam o dia original a cada período, usando o último dia do mês quando ele
 * não existe. Fins de semana e feriados não deslocam datas.
 */
public final class RecurringCalendar {

  public static final int MIN_HORIZON_DAYS = 1;
  public static final int MAX_HORIZON_DAYS = 90;
  public static final int DEFAULT_HORIZON_DAYS = 90;

  private RecurringCalendar() {}

  /** Janela fixa da agenda (R17): hoje até o último dia do mês seguinte. */
  public static LocalDate fixedWindowEnd(LocalDate today) {
    return YearMonth.from(today).plusMonths(1).atEndOfMonth();
  }

  /** Último dia incluído de uma janela de {@code horizonDays} contando hoje. */
  public static LocalDate windowEnd(LocalDate today, int horizonDays) {
    if (horizonDays < MIN_HORIZON_DAYS || horizonDays > MAX_HORIZON_DAYS) {
      throw new IllegalArgumentException("Horizonte fora de 1 a 90 dias");
    }
    return today.plusDays(horizonDays - 1L);
  }

  /** Datas da cadência em {@code [from, to]}, nunca anteriores à âncora. */
  public static List<LocalDate> dates(
      Frequency frequency, LocalDate anchor, LocalDate from, LocalDate to) {
    LocalDate start = from.isAfter(anchor) ? from : anchor;
    List<LocalDate> result = new ArrayList<>();
    for (long index = indexNotAfter(frequency, anchor, start); ; index++) {
      LocalDate date = nth(frequency, anchor, index);
      if (date.isAfter(to)) {
        return result;
      }
      if (!date.isBefore(start)) {
        result.add(date);
      }
    }
  }

  /** Primeira data da cadência igual ou posterior a {@code from}. */
  public static LocalDate next(Frequency frequency, LocalDate anchor, LocalDate from) {
    LocalDate start = from.isAfter(anchor) ? from : anchor;
    long index = indexNotAfter(frequency, anchor, start);
    LocalDate date = nth(frequency, anchor, index);
    while (date.isBefore(start)) {
      date = nth(frequency, anchor, ++index);
    }
    return date;
  }

  private static long indexNotAfter(Frequency frequency, LocalDate anchor, LocalDate start) {
    long elapsed =
        switch (frequency) {
          case WEEKLY -> ChronoUnit.DAYS.between(anchor, start) / 7;
          case MONTHLY -> ChronoUnit.MONTHS.between(YearMonth.from(anchor), YearMonth.from(start));
          case YEARLY -> start.getYear() - anchor.getYear();
        };
    return Math.max(0, elapsed - 1);
  }

  private static LocalDate nth(Frequency frequency, LocalDate anchor, long index) {
    return switch (frequency) {
      case WEEKLY -> anchor.plusWeeks(index);
      // plusMonths/plusYears sobre a âncora preservam o dia original quando o mês comporta.
      case MONTHLY -> anchor.plusMonths(index);
      case YEARLY -> anchor.plusYears(index);
    };
  }
}
