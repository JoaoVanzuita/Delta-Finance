package com.deltafinance.investments.application;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Proventos de investimento, com origem explícita. */
public record InvestmentIncomeView(
    LocalDate from,
    LocalDate to,
    String total,
    String source,
    List<Month> byMonth,
    List<Asset> byAsset,
    List<Item> items) {

  public record Month(String month, String amount, int count) {}

  /** Agrupamento por ativo, já somado e ordenado; sem posição, agrupa pelo código extraído. */
  public record Asset(
      UUID investmentId,
      String investmentName,
      String code,
      String amount,
      int count,
      String sharePercent) {}

  /** Crédito da conta que pode ser o mesmo pagamento de um provento manual. */
  public record PossibleDuplicate(UUID transactionId, LocalDate date, String amount) {}

  public record Item(
      UUID id,
      UUID investmentId,
      String investmentName,
      String code,
      String type,
      String incomeType,
      LocalDate date,
      String amount,
      String description,
      String source,
      boolean editable,
      UUID transactionId,
      PossibleDuplicate possibleDuplicate) {}
}
