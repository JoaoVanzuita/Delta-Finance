package com.deltafinance.invoices.application;

/**
 * Origem do total exibido da fatura.
 *
 * <p>{@code PROVIDER_BILL} quando o banco informa o total e ele é comparável: o valor exibido é
 * exatamente o do provedor, mesmo que divirja da soma das compras conhecidas. {@code LOCAL_ITEMS}
 * na fatura manual ou enquanto a informação do banco não chegou. É o critério que decide quais
 * ações de item e de pagamento a interface oferece.
 */
public enum InvoiceTotalSource {
  PROVIDER_BILL,
  LOCAL_ITEMS;

  /** Fatura administrada pelo provedor: o total exibido vem do banco. */
  public static InvoiceTotalSource of(ProviderBillView providerBill) {
    boolean comparable =
        providerBill != null && providerBill.comparable() && providerBill.total() != null;
    return comparable ? PROVIDER_BILL : LOCAL_ITEMS;
  }

  public boolean isProviderBill() {
    return this == PROVIDER_BILL;
  }
}
