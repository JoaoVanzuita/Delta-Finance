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
    String usedAmount,
    boolean usedAmountEstimated,
    Instant lastSyncAt,
    String outstanding,
    String invoicedOutstanding,
    String providerDifference,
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
    String unallocatedCreditTotal) {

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
        item.usedAmount(),
        item.usedAmountEstimated(),
        item.lastSyncAt(),
        item.outstanding(),
        item.invoicedOutstanding(),
        item.providerDifference(),
        item.utilization(),
        item.nextDueDate(),
        item.currentInvoice() == null ? null : item.currentInvoice(),
        item.latestInvoice() == null ? null : item.latestInvoice(),
        item.nextDueInvoice() == null ? null : item.nextDueInvoice(),
        item.pendingCount(),
        item.unallocatedCount(),
        item.pendingPurchaseCount(),
        item.pendingPurchaseTotal(),
        item.unallocatedPurchaseCount(),
        item.unallocatedPurchaseTotal(),
        item.unallocatedCreditCount(),
        item.unallocatedCreditTotal());
  }
}
