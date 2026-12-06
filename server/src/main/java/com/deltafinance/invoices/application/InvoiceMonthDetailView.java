package com.deltafinance.invoices.application;

import java.util.List;

/**
 * Detalhe da fatura de um mês de vencimento, com as referências do mesmo recorte e o total bruto de
 * compras autoritativo.
 *
 * <p>{@code purchasesTotal} é nulo quando o detalhamento local é incompleto (fatura exclusivamente
 * oficial ou lacuna de compras); o cliente nunca infere o valor subtraindo números exibidos.
 */
public record InvoiceMonthDetailView(
    InvoiceDetailView detail,
    List<InvoiceReferenceView> sameMonthInvoices,
    String purchasesTotal) {}
