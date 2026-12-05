package com.deltafinance.reporting.application;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Fatura aberta de um cartão, exibida fora dos totais do período (ADR-0016).
 *
 * <p>Com a data da fatura (ADR-0016), as compras do ciclo corrente só entram no gasto no mês do
 * vencimento; esta linha mostra o que já foi gasto no cartão até lá.
 */
public record DashboardOpenInvoiceView(
    UUID invoiceId,
    UUID cardAccountId,
    String cardLabel,
    String total,
    String currency,
    LocalDate dueDate) {}
