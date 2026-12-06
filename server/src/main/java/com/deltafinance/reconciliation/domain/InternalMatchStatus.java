package com.deltafinance.reconciliation.domain;

public enum InternalMatchStatus {
  PENDING,
  CONFIRMED,
  REJECTED,
  /** A origem deixou de satisfazer a política; a identidade permanece para auditoria. */
  INVALIDATED
}
