package com.deltafinance.investments.api;

import com.deltafinance.investments.application.InvestmentIncomeView;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record InvestmentIncomeResponse(
    LocalDate from,
    LocalDate to,
    String total,
    String source,
    List<MonthResponse> byMonth,
    List<AssetResponse> byAsset,
    List<ItemResponse> items) {

  public record MonthResponse(String month, String amount, int count) {}

  public record AssetResponse(
      UUID investmentId,
      String investmentName,
      String code,
      String amount,
      int count,
      String sharePercent) {}

  public record PossibleDuplicateResponse(UUID transactionId, LocalDate date, String amount) {}

  public record ItemResponse(
      UUID id,
      LocalDate date,
      UUID investmentId,
      String investmentName,
      String code,
      String type,
      String incomeType,
      String amount,
      String description,
      String source,
      boolean editable,
      UUID transactionId,
      PossibleDuplicateResponse possibleDuplicate) {}

  public static InvestmentIncomeResponse from(InvestmentIncomeView view) {
    return new InvestmentIncomeResponse(
        view.from(),
        view.to(),
        view.total(),
        view.source(),
        view.byMonth().stream()
            .map(month -> new MonthResponse(month.month(), month.amount(), month.count()))
            .toList(),
        view.byAsset().stream()
            .map(
                asset ->
                    new AssetResponse(
                        asset.investmentId(),
                        asset.investmentName(),
                        asset.code(),
                        asset.amount(),
                        asset.count(),
                        asset.sharePercent()))
            .toList(),
        view.items().stream()
            .map(
                item ->
                    new ItemResponse(
                        item.id(),
                        item.date(),
                        item.investmentId(),
                        item.investmentName(),
                        item.code(),
                        item.type(),
                        item.incomeType(),
                        item.amount(),
                        item.description(),
                        item.source(),
                        item.editable(),
                        item.transactionId(),
                        duplicate(item.possibleDuplicate())))
            .toList());
  }

  private static PossibleDuplicateResponse duplicate(InvestmentIncomeView.PossibleDuplicate value) {
    return value == null
        ? null
        : new PossibleDuplicateResponse(value.transactionId(), value.date(), value.amount());
  }
}
