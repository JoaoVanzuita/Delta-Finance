package com.deltafinance.connections.domain;

/** Situação da importação local de um produto. */
public enum ProductImportStatus {
  IMPORTED,
  PENDING,
  PARTIAL,
  FAILED,
  EMPTY,
  NOT_STARTED,
  UNKNOWN
}
