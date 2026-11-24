package com.deltafinance.reporting.application;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Próxima fatura que exige atenção: saldo em aberto maior que zero e vencimento em até 7 dias
 * corridos ou já vencido. {@code null} no resumo quando não aplicável.
 */
public record DashboardInvoiceAttentionView(
    UUID invoiceId,
    UUID cardAccountId,
    String cardLabel,
    LocalDate dueDate,
    String outstanding,
    String status,
    boolean overdue,
    int daysUntilDue) {}
