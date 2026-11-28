package com.deltafinance.invoices.domain;

/** Decisão do titular sobre um pagamento manual e outro importado com mesmo valor e data. */
public enum InvoicePaymentPairDecision {
  /** Os dois registros representam uma única liquidação econômica. */
  SAME_PAYMENT,
  /** Os dois registros representam pagamentos distintos e devem continuar somando. */
  DISTINCT_PAYMENTS
}
