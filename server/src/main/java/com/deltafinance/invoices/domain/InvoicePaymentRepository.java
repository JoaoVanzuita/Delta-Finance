package com.deltafinance.invoices.domain;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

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

  /** Os mesmos pagamentos do intervalo, cada um com o cartão da fatura paga. */
  @Query(
      """
      select p as payment, i.cardAccountId as cardAccountId
      from InvoicePayment p, Invoice i
      where p.userId = :userId and i.userId = p.userId and i.id = p.invoiceId
        and p.paidOn >= :from and p.paidOn < :toExclusive
      order by p.paidOn asc, p.id asc
      """)
  List<PaymentWithCard> findForReporting(
      @Param("userId") UUID userId,
      @Param("from") java.time.LocalDate from,
      @Param("toExclusive") java.time.LocalDate toExclusive);

  interface PaymentWithCard {
    InvoicePayment getPayment();

    UUID getCardAccountId();
  }
}
