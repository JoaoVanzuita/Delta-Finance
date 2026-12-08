package com.deltafinance.goals.application;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * Série mensal de observações da fonte vigente.
 *
 * <p>Meses sem captura aparecem como lacuna, com data e valor nulos. Uma meta manual devolve {@code
 * basis=MANUAL} e lista vazia.
 */
public record GoalProgressResponse(String basis, List<Point> items) {

  public record Point(
      String month,
      Instant capturedOn,
      LocalDate referenceDate,
      String currentValue,
      String quality) {}
}
