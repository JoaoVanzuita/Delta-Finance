package com.deltafinance.reporting.application;

/** Grupo de lançamentos do recorte que não entra no resultado. */
public record TransactionSummaryExclusionView(Reason reason, int count, String amount) {

  public enum Reason {
    OWN_TRANSFER,
    INVOICE_PAYMENT,
    PENDING,
    FOREIGN_CURRENCY,
    IGNORED_BY_USER,
    OTHER
  }
}
