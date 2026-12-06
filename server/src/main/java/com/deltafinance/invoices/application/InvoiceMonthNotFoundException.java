package com.deltafinance.invoices.application;

import com.deltafinance.shared.errors.ApiException;
import java.util.Map;
import org.springframework.http.HttpStatus;

/**
 * Mês sem fatura para um cartão próprio e válido.
 *
 * <p>Distingue-se de {@code NOT_FOUND} (cartão alheio ou inexistente) e só revela a vizinha quando
 * a posse do cartão já foi validada, sem transferir histórico alheio.
 */
public class InvoiceMonthNotFoundException extends ApiException {

  public static final String CODE = "INVOICE_MONTH_NOT_FOUND";

  private final InvoiceReferenceView nearestInvoice;

  public InvoiceMonthNotFoundException(InvoiceReferenceView nearestInvoice) {
    super(HttpStatus.NOT_FOUND, CODE, "Sem fatura neste mês.");
    this.nearestInvoice = nearestInvoice;
  }

  @Override
  public Map<String, Object> properties() {
    return nearestInvoice == null ? Map.of() : Map.of("nearestInvoice", nearestInvoice);
  }
}
