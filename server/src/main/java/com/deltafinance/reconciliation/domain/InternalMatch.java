package com.deltafinance.reconciliation.domain;

import com.deltafinance.shared.persistence.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * Correspondência entre as pernas de um movimento interno do titular.
 *
 * <p>Uma transferência usa um débito e um crédito distintos. Um pagamento de fatura usa o débito e
 * exatamente um alvo primário: o crédito identificado como pagamento ou a fatura fechada. Somente
 * {@link InternalMatchStatus#CONFIRMED} exclui os lados de receitas/despesas. A origem distingue a
 * decisão automática do servidor da escolha do titular e é preservada ao desfazer.
 */
@Entity
@Table(name = "internal_match")
public class InternalMatch extends BaseEntity {

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Enumerated(EnumType.STRING)
  @Column(name = "kind", nullable = false, length = 16)
  private InternalMatchKind kind;

  @Column(name = "debit_transaction_id", nullable = false)
  private UUID debitTransactionId;

  @Column(name = "credit_transaction_id")
  private UUID creditTransactionId;

  @Column(name = "invoice_id")
  private UUID invoiceId;

  @Column(name = "score", nullable = false, precision = 5, scale = 2)
  private BigDecimal score;

  @Column(name = "criteria_version", nullable = false, length = 32)
  private String criteriaVersion;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false, length = 16)
  private InternalMatchStatus status;

  @Enumerated(EnumType.STRING)
  @Column(name = "origin", length = 8)
  private InternalMatchOrigin origin;

  @Column(name = "reason", length = 200)
  private String reason;

  @Column(name = "decided_at")
  private Instant decidedAt;

  protected InternalMatch() {
    // Hibernate
  }

  public InternalMatch(
      UUID userId,
      InternalMatchKind kind,
      UUID debitTransactionId,
      UUID creditTransactionId,
      BigDecimal score,
      String criteriaVersion,
      String reason) {
    this.userId = Objects.requireNonNull(userId, "userId");
    this.kind = Objects.requireNonNull(kind, "kind");
    this.debitTransactionId = Objects.requireNonNull(debitTransactionId, "debitTransactionId");
    this.creditTransactionId = creditTransactionId;
    this.score = Objects.requireNonNull(score, "score");
    this.criteriaVersion = Objects.requireNonNull(criteriaVersion, "criteriaVersion");
    this.reason = reason;
    this.status = InternalMatchStatus.PENDING;
    if (kind == InternalMatchKind.TRANSFER && creditTransactionId == null) {
      throw new IllegalArgumentException("TRANSFER exige crédito distinto.");
    }
  }

  /** Pagamento de fatura comprovado pelo total fechado, sem crédito importado. */
  public static InternalMatch forInvoice(
      UUID userId,
      UUID debitTransactionId,
      UUID invoiceId,
      BigDecimal score,
      String criteriaVersion,
      String reason) {
    InternalMatch match =
        new InternalMatch(
            userId,
            InternalMatchKind.CARD_PAYMENT,
            debitTransactionId,
            null,
            score,
            criteriaVersion,
            reason);
    match.invoiceId = Objects.requireNonNull(invoiceId, "invoiceId");
    return match;
  }

  public UUID getUserId() {
    return userId;
  }

  public InternalMatchKind getKind() {
    return kind;
  }

  public UUID getDebitTransactionId() {
    return debitTransactionId;
  }

  public UUID getCreditTransactionId() {
    return creditTransactionId;
  }

  public UUID getInvoiceId() {
    return invoiceId;
  }

  /** Alvo real do pagamento: crédito identificado ou fatura fechada. */
  public UUID targetId() {
    return creditTransactionId != null ? creditTransactionId : invoiceId;
  }

  public BigDecimal getScore() {
    return score;
  }

  public String getCriteriaVersion() {
    return criteriaVersion;
  }

  public InternalMatchStatus getStatus() {
    return status;
  }

  public InternalMatchOrigin getOrigin() {
    return origin;
  }

  public String getReason() {
    return reason;
  }

  public Instant getDecidedAt() {
    return decidedAt;
  }

  public boolean isAutomatic() {
    return origin == InternalMatchOrigin.AUTO;
  }

  public void confirm(Instant at) {
    confirm(InternalMatchOrigin.USER, at);
  }

  public void confirm(InternalMatchOrigin confirmationOrigin, Instant at) {
    this.status = InternalMatchStatus.CONFIRMED;
    this.origin = Objects.requireNonNull(confirmationOrigin, "origin");
    this.decidedAt = Objects.requireNonNull(at, "at");
    this.reason =
        confirmationOrigin == InternalMatchOrigin.AUTO
            ? "Reconhecida automaticamente pela importação."
            : "Confirmado pelo usuário.";
  }

  /** Rejeição do titular. A origem anterior é preservada para a auditoria do desfazer. */
  public void reject(Instant at) {
    reject(at, "Rejeitado pelo usuário.");
  }

  public void reject(Instant at, String rejectionReason) {
    this.status = InternalMatchStatus.REJECTED;
    this.decidedAt = Objects.requireNonNull(at, "at");
    this.reason = rejectionReason;
  }

  /** A origem deixou de satisfazer a política aplicável; não é veto humano. */
  public void invalidate(Instant at, String reasonCode) {
    this.status = InternalMatchStatus.INVALIDATED;
    this.decidedAt = Objects.requireNonNull(at, "at");
    this.reason = reasonCode;
  }

  public void markConfirmedForManualTransfer(Instant at) {
    this.status = InternalMatchStatus.CONFIRMED;
    this.origin = InternalMatchOrigin.USER;
    this.decidedAt = at;
    this.reason = "Transferência manual confirmada na criação.";
  }
}
