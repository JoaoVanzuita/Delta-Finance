package com.deltafinance.investments.application;

import java.time.LocalDate;
import java.util.List;

/** Série mensal de rendimento da carteira com referência pessoal opcional. */
public record InvestmentReturnView(
    String from,
    String to,
    String assetClass,
    String currency,
    Preference preference,
    List<Month> months,
    Accumulated accumulated) {

  /** Referência vigente aplicada a todos os meses apresentados. */
  public record Preference(String referenceLabel, String referenceMonthlyRate) {}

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
      String reference,
      String differencePp,
      String quality,
      List<String> reasons) {}

  /** Acumulado do intervalo efetivamente calculável. */
  public record Accumulated(String from, String to, String rate, String quality) {}
}
