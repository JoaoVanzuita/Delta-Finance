package com.deltafinance.invoices.application;

import java.time.LocalDate;
import java.util.UUID;

/** Referência estável de uma fatura do recorte mensal. */
public record InvoiceReferenceView(UUID id, LocalDate dueDate, LocalDate cycleStart) {

  public static InvoiceReferenceView from(InvoiceView invoice) {
    return new InvoiceReferenceView(invoice.id(), invoice.dueDate(), invoice.cycleStart());
  }
}
