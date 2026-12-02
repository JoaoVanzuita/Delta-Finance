package com.deltafinance.budgets.application;

import com.deltafinance.shared.errors.ValidationException;
import java.util.UUID;

/** Cabeçalho {@code Budget-Precondition}: criação por intenção ou token de configuração. */
public record BudgetPrecondition(
    String raw, UUID createIntent, BudgetTokenService.TokenClaims token) {

  public static final String HEADER = "Budget-Precondition";
  private static final String CREATE_PREFIX = "create/";

  public static BudgetPrecondition parse(
      String raw, BudgetTokenService tokenService, UUID userId, boolean allowCreate) {
    if (raw == null || raw.isBlank()) {
      throw new ValidationException(HEADER, "Informe a precondição de escrita do limite.");
    }
    String value = raw.strip();
    if (value.startsWith(CREATE_PREFIX)) {
      if (!allowCreate) {
        throw new ValidationException(HEADER, "A precondição de criação não é válida aqui.");
      }
      String id = value.substring(CREATE_PREFIX.length());
      try {
        return new BudgetPrecondition(value, UUID.fromString(id), null);
      } catch (IllegalArgumentException exception) {
        throw new ValidationException(HEADER, "Precondição de criação inválida.");
      }
    }
    return new BudgetPrecondition(value, null, tokenService.read(userId, value));
  }

  public boolean isCreate() {
    return createIntent != null;
  }
}
