package com.deltafinance.invoices.api;

import com.deltafinance.invoices.application.InvoiceItemView;
import com.deltafinance.invoices.application.InvoiceMonthDetailView;
import com.deltafinance.invoices.application.InvoicePaymentPairView;
import com.deltafinance.invoices.application.InvoicePaymentView;
import com.deltafinance.invoices.application.InvoiceReferenceView;
import com.deltafinance.invoices.application.ProviderBillView;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Fatura do mês: mesmo payload do detalhe por ID mais o recorte e o total bruto de compras. */
public record InvoiceMonthDetailResponse(
    UUID id,
    UUID cardAccountId,
    LocalDate cycleStart,
    LocalDate cycleEnd,
    LocalDate closingDate,
    LocalDate dueDate,
    String status,
    String total,
    String totalSource,
    String paymentsTotal,
    String outstanding,
    String appliedCredit,
    String minimumPayment,
    String source,
    boolean hasAdjustments,
    int adjustmentCount,
    ProviderBillView providerBill,
    boolean missingPurchases,
    boolean officialOnly,
    List<InvoiceItemView> items,
    List<InvoicePaymentView> payments,
    List<InvoicePaymentPairView> paymentPairs,
    List<InvoiceReferenceView> sameMonthInvoices,
    String purchasesTotal) {

  public static InvoiceMonthDetailResponse from(InvoiceMonthDetailView view) {
    var invoice = view.detail().invoice();
    return new InvoiceMonthDetailResponse(
        invoice.id(),
        invoice.cardAccountId(),
        invoice.cycleStart(),
        invoice.cycleEnd(),
        invoice.closingDate(),
        invoice.dueDate(),
        invoice.status(),
        invoice.total(),
        invoice.totalSource(),
        invoice.paymentsTotal(),
        invoice.outstanding(),
        invoice.appliedCredit(),
        invoice.minimumPayment(),
        invoice.source(),
        invoice.hasAdjustments(),
        invoice.adjustmentCount(),
        invoice.providerBill(),
        invoice.missingPurchases(),
        invoice.officialOnly(),
        view.detail().items().stream().toList(),
        view.detail().payments().stream().toList(),
        view.detail().paymentPairs().stream().toList(),
        view.sameMonthInvoices(),
        view.purchasesTotal());
  }
}
