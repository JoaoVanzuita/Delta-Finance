package com.deltafinance.accounts.application;

import java.util.UUID;

/** Metadados e valores do perfil de cartão. */
public record CardProfileView(
    UUID accountId,
    Integer closingDay,
    Integer dueDay,
    String creditLimit,
    String creditBalance,
    String brand,
    String level,
    String last4,
    String availableCreditLimit,
    String creditLimitSource,
    String cycleSource) {

  /** Perfil com metadados apenas (limites/bandeira) continua sem ciclo e sem faturas. */
  public boolean hasCycle() {
    return closingDay != null && dueDay != null;
  }
}
