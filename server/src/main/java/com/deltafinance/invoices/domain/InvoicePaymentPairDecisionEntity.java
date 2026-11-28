package com.deltafinance.invoices.domain;

import com.deltafinance.shared.persistence.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * Decisão auditável sobre um par de pagamentos manual/importado.
 *
 * <p>As duas evidências continuam existindo. {@code SAME_PAYMENT} faz o cálculo reconhecer apenas
 * uma liquidação; {@code DISTINCT_PAYMENTS} preserva as duas. Uma reimportação que altere valor,
 * data ou fatura do pagamento invalida a decisão (sem apagá-la), devolvendo o par à revisão.
 */
@Entity
@Table(name = "invoice_payment_pair_decision")
public class InvoicePaymentPairDecisionEntity extends BaseEntity {

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Column(name = "invoice_id", nullable = false)
  private UUID invoiceId;

  @Column(name = "manual_payment_id", nullable = false)
  private UUID manualPaymentId;

  @Column(name = "imported_payment_id", nullable = false)
  private UUID importedPaymentId;

  @Enumerated(EnumType.STRING)
  @Column(name = "decision", nullable = false, length = 24)
  private InvoicePaymentPairDecision decision;

  @Column(name = "reason_enc", columnDefinition = "bytea")
  private byte[] reasonEnc;

  @Column(name = "decided_at", nullable = false)
  private Instant decidedAt;

  @Column(name = "invalidated_at")
  private Instant invalidatedAt;

  protected InvoicePaymentPairDecisionEntity() {
    // Hibernate
  }

  public InvoicePaymentPairDecisionEntity(
      UUID id,
      UUID userId,
      UUID invoiceId,
      UUID manualPaymentId,
      UUID importedPaymentId,
      InvoicePaymentPairDecision decision,
      byte[] reasonEnc,
      Instant decidedAt) {
    super(id);
    this.userId = Objects.requireNonNull(userId, "userId");
    this.invoiceId = Objects.requireNonNull(invoiceId, "invoiceId");
    this.manualPaymentId = Objects.requireNonNull(manualPaymentId, "manualPaymentId");
    this.importedPaymentId = Objects.requireNonNull(importedPaymentId, "importedPaymentId");
    this.decision = Objects.requireNonNull(decision, "decision");
    this.reasonEnc = reasonEnc;
    this.decidedAt = Objects.requireNonNull(decidedAt, "decidedAt");
  }

  public UUID getUserId() {
    return userId;
  }

  public UUID getInvoiceId() {
    return invoiceId;
  }

  public UUID getManualPaymentId() {
    return manualPaymentId;
  }

  public UUID getImportedPaymentId() {
    return importedPaymentId;
  }

  public InvoicePaymentPairDecision getDecision() {
    return decision;
  }

  public byte[] getReasonEnc() {
    return reasonEnc;
  }

  public Instant getDecidedAt() {
    return decidedAt;
  }

  public Instant getInvalidatedAt() {
    return invalidatedAt;
  }

  public void invalidate(Instant at) {
    if (invalidatedAt == null) {
      invalidatedAt = Objects.requireNonNull(at, "at");
    }
  }

  public boolean isActive() {
    return invalidatedAt == null;
  }
}
