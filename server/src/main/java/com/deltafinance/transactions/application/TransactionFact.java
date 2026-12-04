package com.deltafinance.transactions.application;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Fato do extrato para consumidores de leitura.
 *
 * <p>{@code amount} é o valor efetivo assinado. Os dois sinais derivados resumem classificações que
 * dependem de metadado do provedor ou do texto, sem expor identidade externa. Não há contraparte
 * estruturada na fonte atual: nenhum campo aqui a substitui.
 */
public record TransactionFact(
    UUID id,
    UUID accountId,
    UUID categoryId,
    String source,
    String type,
    String status,
    String reconciliationState,
    LocalDate postedOn,
    String currency,
    BigDecimal amount,
    String description,
    boolean cardPaymentSignal,
    boolean internalTransferSignal,
    long materialRevision) {

  /** Efetivado e disponível na origem. */
  public boolean effective() {
    return ("POSTED".equals(status) || "RECONCILED".equals(status))
        && !"SOURCE_REMOVED".equals(reconciliationState);
  }
}
