package com.deltafinance.invoices.application;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Visão consolidada dos cartões de crédito do usuário. */
public record CardOverviewView(
    String totalOutstanding,
    String totalLimit,
    String totalUsed,
    LocalDate nextDueDate,
    List<CardItem> items) {

  /** Fatura do mês em três campos: valor, vencimento e situação (R13). */
  public record InvoiceSummary(String amount, LocalDate dueDate, String status) {}

  /** Cartão com ciclo, fatura atual, próximo vencimento e pendências de alocação. */
  public record CardItem(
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
      String unallocatedCreditTotal,
      InvoiceSummary invoiceSummary,
      String availableLimit,
      String overdueAmount) {}
}
