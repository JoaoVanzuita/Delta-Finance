package com.deltafinance.transactions.domain;

/** Origem da correção registrada em {@code transaction_correction}. */
public enum CorrectionOrigin {
  USER_OVERRIDE,
  USER_RULE,
  BATCH,
  BATCH_UNDO,
  RULE_REVERT,
  SYSTEM_BACKFILL
}
