package com.deltafinance.invoices.application;

import com.deltafinance.invoices.domain.ProviderBillAttribution;
import java.time.LocalDate;
import java.util.List;

/**
 * Bill oficial comparada com a fatura local.
 *
 * <p>Os campos {@code *Difference} são {@code local - provedor}. {@code paymentsTotal} usa as
 * liquidações atribuídas à Bill pela regra de mesmo ciclo ou ciclo seguinte; {@code
 * attributionState} expõe qual interpretação foi aceita e {@code localDetailComplete} distingue a
 * Bill sem fatura local. {@code financeCharges} e {@code settled} expõem a verificação de quitação.
 * {@code ignoredPayments} conta pagamentos descartados por estarem fora da janela do ciclo (dados
 * antigos do conector) ou em moeda diferente da Bill.
 */
public record ProviderBillView(
    LocalDate closingDate,
    LocalDate dueDate,
    String currency,
    boolean comparable,
    String total,
    String minimumPayment,
    String localPayments,
    String paymentsTotal,
    String financeCharges,
    boolean settled,
    String totalDifference,
    String paymentsDifference,
    boolean reconciled,
    int ignoredPayments,
    ProviderBillAttribution.State attributionState,
    boolean localDetailComplete,
    LocalDate syncedOn,
    List<ProviderBillPaymentView> payments) {}
