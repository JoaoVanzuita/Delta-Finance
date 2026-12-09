package com.deltafinance.invoices.application;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Visão pública de fatura.
 *
 * <p>{@code total} é o valor exibido e {@code totalSource} diz de onde ele veio: em {@code
 * PROVIDER_BILL} é exatamente o total informado pela instituição; em {@code LOCAL_ITEMS} é a soma
 * dos itens locais. {@code providerBill.totalDifference} é a única fonte da divergência.
 */
public record InvoiceView(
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
    boolean officialOnly) {

  /** Mesma fatura sem a Bill de conciliação: listas e visão geral não a carregam (ADR-0027). */
  public InvoiceView withoutProviderBill() {
    return new InvoiceView(
        id,
        cardAccountId,
        cycleStart,
        cycleEnd,
        closingDate,
        dueDate,
        status,
        total,
        totalSource,
        paymentsTotal,
        outstanding,
        appliedCredit,
        minimumPayment,
        source,
        hasAdjustments,
        adjustmentCount,
        null,
        missingPurchases,
        officialOnly);
  }
}
