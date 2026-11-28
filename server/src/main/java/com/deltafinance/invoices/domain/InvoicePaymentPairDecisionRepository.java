package com.deltafinance.invoices.domain;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InvoicePaymentPairDecisionRepository
    extends JpaRepository<InvoicePaymentPairDecisionEntity, UUID> {

  List<InvoicePaymentPairDecisionEntity> findByUserIdAndInvoiceIdOrderByDecidedAtAscIdAsc(
      UUID userId, UUID invoiceId);

  List<InvoicePaymentPairDecisionEntity> findByUserIdAndInvoiceIdAndInvalidatedAtIsNull(
      UUID userId, UUID invoiceId);

  List<InvoicePaymentPairDecisionEntity>
      findByUserIdAndManualPaymentIdInAndDecisionAndInvalidatedAtIsNull(
          UUID userId, Collection<UUID> manualPaymentIds, InvoicePaymentPairDecision decision);

  Optional<InvoicePaymentPairDecisionEntity>
      findByUserIdAndInvoiceIdAndManualPaymentIdAndImportedPaymentIdAndInvalidatedAtIsNull(
          UUID userId, UUID invoiceId, UUID manualPaymentId, UUID importedPaymentId);

  @Query(
      "select decision from InvoicePaymentPairDecisionEntity decision"
          + " where decision.userId = :userId and decision.invalidatedAt is null"
          + " and (decision.manualPaymentId = :paymentId"
          + " or decision.importedPaymentId = :paymentId)")
  List<InvoicePaymentPairDecisionEntity> findActiveByPayment(
      @Param("userId") UUID userId, @Param("paymentId") UUID paymentId);
}
