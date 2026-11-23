package com.deltafinance.connections.domain;

/** Produtos cuja cobertura é apresentada separadamente da saúde da conexão. */
public enum ConnectionProduct {
  ACCOUNTS,
  CREDIT_CARDS,
  TRANSACTIONS,
  INVESTMENTS;

  /** Produtos persistidos em {@code connection_product_status}. */
  public boolean isStored() {
    return this == ACCOUNTS || this == CREDIT_CARDS || this == TRANSACTIONS;
  }
}
