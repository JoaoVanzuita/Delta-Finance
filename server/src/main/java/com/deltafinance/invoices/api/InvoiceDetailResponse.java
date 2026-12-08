package com.deltafinance.invoices.api;

import com.deltafinance.invoices.application.InvoiceDetailView;
import com.deltafinance.invoices.application.InvoiceItemView;
import com.deltafinance.invoices.application.InvoicePaymentPairView;
import com.deltafinance.invoices.application.InvoicePaymentView;
import com.deltafinance.invoices.application.ProviderBillView;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record InvoiceDetailResponse(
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
    List<InvoicePaymentPairView> paymentPairs) {

  public static InvoiceDetailResponse from(InvoiceDetailView view) {
    var invoice = view.invoice();
    return new InvoiceDetailResponse(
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
        view.items().stream().toList(),
        view.payments().stream().toList(),
        view.paymentPairs().stream().toList());
  }
}
