package com.deltafinance.reporting.application;

/**
 * Origem da data que coloca uma contribuição no período (ADR-0016).
 *
 * <p>{@code POSTED}: data do lançamento em conta que não é cartão. {@code INVOICE_DUE}: vencimento
 * da fatura local. {@code PREDICTED_DUE}: vencimento previsto pelo ciclo do cartão para compra
 * ainda sem fatura. {@code ESTIMATED_PURCHASE}: data da compra, quando o cartão não tem ciclo
 * conhecido. {@code OFFICIAL_DUE}: vencimento da fatura oficial do banco sem compras locais.
 */
public enum AnalysisDateSource {
  POSTED,
  INVOICE_DUE,
  PREDICTED_DUE,
  ESTIMATED_PURCHASE,
  OFFICIAL_DUE
}
