package com.deltafinance.invoices.api;

import com.deltafinance.invoices.application.CardOverviewView;
import java.time.LocalDate;
import java.util.List;

public record CardOverviewResponse(
    String totalLimit, LocalDate nextDueDate, List<CardOverviewItemResponse> items) {

  public static CardOverviewResponse from(CardOverviewView view) {
    return new CardOverviewResponse(
        view.totalLimit(),
        view.nextDueDate(),
        view.items().stream().map(CardOverviewItemResponse::from).toList());
  }
}
