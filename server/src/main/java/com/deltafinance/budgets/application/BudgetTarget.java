package com.deltafinance.budgets.application;

import java.util.UUID;

/** Alvo de um limite: o mês inteiro ou uma categoria própria. */
public record BudgetTarget(Scope scope, UUID categoryId) {

  public enum Scope {
    GENERAL,
    CATEGORY
  }

  public static BudgetTarget general() {
    return new BudgetTarget(Scope.GENERAL, null);
  }

  public static BudgetTarget category(UUID categoryId) {
    return new BudgetTarget(Scope.CATEGORY, categoryId);
  }

  public BudgetTarget {
    if (scope == null) {
      throw new IllegalArgumentException("scope obrigatório");
    }
    if (scope == Scope.GENERAL && categoryId != null) {
      throw new IllegalArgumentException("alvo geral não aceita categoria");
    }
    if (scope == Scope.CATEGORY && categoryId == null) {
      throw new IllegalArgumentException("alvo de categoria exige categoryId");
    }
  }

  public String scopeName() {
    return scope.name();
  }
}
