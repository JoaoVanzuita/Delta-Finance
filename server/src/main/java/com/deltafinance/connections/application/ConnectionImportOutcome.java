package com.deltafinance.connections.application;

import com.deltafinance.connections.domain.ProductImportStatus;

/** Resultado local por produto após uma tentativa de importação. */
public record ConnectionImportOutcome(
    ProductImportStatus accounts,
    ProductImportStatus creditCards,
    ProductImportStatus transactions,
    ProductImportStatus investments) {

  public static ConnectionImportOutcome notAttempted() {
    return new ConnectionImportOutcome(
        ProductImportStatus.NOT_STARTED,
        ProductImportStatus.NOT_STARTED,
        ProductImportStatus.NOT_STARTED,
        ProductImportStatus.NOT_STARTED);
  }
}
