package com.deltafinance.accounts.application;

/**
 * Cobertura e frescor do saldo de uma conta, no escopo da conexão que a originou.
 *
 * <p>{@code coverageState} nunca é inferido pelo estado da conexão: ele descreve a cobertura dos
 * produtos que sustentam o saldo. {@code freshnessState} é independente e usa apenas a evidência
 * temporal da conexão. Contas manuais recebem {@code NOT_APPLICABLE} na cobertura.
 */
public record AccountBalanceQualityView(
    String coverageState, String freshnessState, String freshnessReason) {

  public static final AccountBalanceQualityView MANUAL =
      new AccountBalanceQualityView("NOT_APPLICABLE", null, null);

  public static final AccountBalanceQualityView UNKNOWN =
      new AccountBalanceQualityView("UNKNOWN", "UNKNOWN", "COVERAGE_UNKNOWN");
}
