package com.deltafinance.invoices.api;

import com.deltafinance.invoices.application.CardOverviewView;
import com.deltafinance.invoices.application.InvoiceView;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record CardOverviewItemResponse(
    UUID accountId,
    String alias,
    String institutionName,
    String status,
    String currency,
    boolean hasCycle,
    Integer closingDay,
    Integer dueDay,
    String creditLimit,
    String creditBalance,
    String availableCreditLimit,
    String creditLimitSource,
    String cycleSource,
    String brand,
    String level,
    String last4,
    boolean usedAmountEstimated,
    Instant lastSyncAt,
    String utilization,
    LocalDate nextDueDate,
    InvoiceView currentInvoice,
    InvoiceView latestInvoice,
    InvoiceView nextDueInvoice,
    int pendingCount,
    int unallocatedCount,
    int pendingPurchaseCount,
    String pendingPurchaseTotal,
    int unallocatedPurchaseCount,
    String unallocatedPurchaseTotal,
    int unallocatedCreditCount,
    String unallocatedCreditTotal,
    CardOverviewView.InvoiceSummary invoiceSummary,
    String availableLimit,
    String overdueAmount) {

  public static CardOverviewItemResponse from(CardOverviewView.CardItem item) {
    return new CardOverviewItemResponse(
        item.accountId(),
        item.alias(),
        item.institutionName(),
        item.status(),
        item.currency(),
        item.hasCycle(),
        item.closingDay(),
        item.dueDay(),
        item.creditLimit(),
        item.creditBalance(),
        item.availableCreditLimit(),
        item.creditLimitSource(),
        item.cycleSource(),
        item.brand(),
        item.level(),
        item.last4(),
        item.usedAmountEstimated(),
        item.lastSyncAt(),
        item.utilization(),
        item.nextDueDate(),
        item.currentInvoice() == null ? null : item.currentInvoice().withoutProviderBill(),
        item.latestInvoice() == null ? null : item.latestInvoice().withoutProviderBill(),
        item.nextDueInvoice() == null ? null : item.nextDueInvoice().withoutProviderBill(),
        item.pendingCount(),
        item.unallocatedCount(),
        item.pendingPurchaseCount(),
        item.pendingPurchaseTotal(),
        item.unallocatedPurchaseCount(),
        item.unallocatedPurchaseTotal(),
        item.unallocatedCreditCount(),
        item.unallocatedCreditTotal(),
        item.invoiceSummary(),
        item.availableLimit(),
        item.overdueAmount());
  }
}
