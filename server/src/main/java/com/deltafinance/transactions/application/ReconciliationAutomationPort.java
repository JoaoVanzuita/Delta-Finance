package com.deltafinance.transactions.application;

import java.util.UUID;

/**
 * Porta para o processamento automático depois de uma mudança financeira.
 *
 * <p>Vive no módulo de transações e é implementada pela reconciliação para que a criação manual e a
 * importação acionem a mesma decisão sem criar dependência de transações sobre reconciliação.
 */
public interface ReconciliationAutomationPort {

  /** Revalida vínculos existentes e tenta reconhecer pares inequívocos do titular. */
  void afterFinancialChange(UUID userId);
}
