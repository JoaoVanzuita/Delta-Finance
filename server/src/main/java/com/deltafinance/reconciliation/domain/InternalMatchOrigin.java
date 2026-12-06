package com.deltafinance.reconciliation.domain;

/** Origem da confirmação de uma correspondência interna. */
public enum InternalMatchOrigin {
  /** Decisão determinística e auditável do servidor ao concluir a importação. */
  AUTO,
  /** Decisão explícita do titular. */
  USER
}
