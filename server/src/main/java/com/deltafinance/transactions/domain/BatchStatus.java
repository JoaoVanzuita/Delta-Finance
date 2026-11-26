package com.deltafinance.transactions.domain;

/** Estado de um lote de categorização. */
public enum BatchStatus {
  PREVIEW,
  APPLIED,
  PARTIAL,
  STALE,
  EXPIRED,
  REVERTED,
  PARTIAL_REVERTED
}
