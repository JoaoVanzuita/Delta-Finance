package com.deltafinance.transactions.domain;

/** Resultado por item de um lote. */
public enum BatchItemResult {
  PENDING,
  APPLIED,
  IGNORED_PROTECTED,
  FAILED,
  REVERTED,
  UNDO_SKIPPED
}
