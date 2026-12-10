package com.deltafinance.investments.application;

import java.time.LocalDate;
import java.util.List;

/** Série mensal de rendimento da carteira. */
public record InvestmentReturnView(
    String from,
    String to,
    String assetClass,
    String currency,
    List<Month> months,
    Accumulated accumulated) {

  /** Linha mensal; campos nulos são valores indisponíveis, nunca zero presumido. */
  public record Month(
      String month,
      LocalDate startDate,
      LocalDate endDate,
      boolean throughToday,
      String startValue,
      String endValue,
      String netApplied,
      String income,
      String appreciation,
      String gain,
      String rate,
      String quality,
      List<String> reasons) {}

  /** Acumulado do intervalo efetivamente calculável. */
  public record Accumulated(String from, String to, String rate, String quality) {}
}
