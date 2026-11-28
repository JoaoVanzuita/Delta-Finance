package com.deltafinance.invoices.application;

import java.util.List;

/** Detalhe da fatura com itens, pagamentos e decisões de pares manual/importado. */
public record InvoiceDetailView(
    InvoiceView invoice,
    List<InvoiceItemView> items,
    List<InvoicePaymentView> payments,
    List<InvoicePaymentPairView> paymentPairs) {}
