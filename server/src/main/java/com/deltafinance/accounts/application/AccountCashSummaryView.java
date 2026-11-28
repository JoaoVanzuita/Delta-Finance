package com.deltafinance.accounts.application;

import java.time.LocalDate;

/**
 * Caixa efetivo de uma conta em um período.
 *
 * <p>Os valores vêm exclusivamente de movimentos efetivados ({@code POSTED}/{@code RECONCILED}) e
 * de pagamentos de fatura confirmados sem transação de origem — o mesmo critério do saldo atual
 * manual, sem dupla contagem. {@code coverage} é {@code COMPLETE} para conta manual e {@code
 * DERIVED} para conta importada, cuja história local pode não representar todo o extrato da
 * instituição.
 */
public record AccountCashSummaryView(
    LocalDate from,
    LocalDate to,
    String currency,
    String inflows,
    String outflows,
    String net,
    String coverage) {}
