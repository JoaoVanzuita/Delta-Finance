package com.deltafinance.invoices.domain;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InvoicePaymentRepository extends JpaRepository<InvoicePayment, UUID> {

  Optional<InvoicePayment> findByIdAndUserId(UUID id, UUID userId);

  Optional<InvoicePayment> findByUserIdAndSourceTransactionId(
      UUID userId, UUID sourceTransactionId);

  Optional<InvoicePayment> findByUserIdAndDedupKey(UUID userId, byte[] dedupKey);

  List<InvoicePayment> findByUserIdAndIdIn(UUID userId, Collection<UUID> ids);

  List<InvoicePayment> findByUserIdAndInvoiceIdOrderByPaidOnAscCreatedAtAsc(
      UUID userId, UUID invoiceId);

  /** Pagamentos manuais confirmados da conta, sem transação de origem. */
  List<InvoicePayment>
      findByUserIdAndPaymentAccountIdAndStatusAndSourceTransactionIdIsNullOrderByPaidOnAscIdAsc(
          UUID userId, UUID accountId, InvoicePaymentStatus status);

  /** Pagamentos do titular no intervalo, inclusive os representados por transação. */
  List<InvoicePayment> findByUserIdAndPaidOnGreaterThanEqualAndPaidOnLessThanOrderByPaidOnAscIdAsc(
      UUID userId, java.time.LocalDate from, java.time.LocalDate toExclusive);
}
