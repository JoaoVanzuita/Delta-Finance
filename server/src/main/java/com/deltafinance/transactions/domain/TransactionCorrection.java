package com.deltafinance.transactions.domain;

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
 * Auditoria de uma correção de campo de transação pelo usuário.
 *
 * <p>Para correções de categoria, guarda também origem e categorias antes/depois. O valor cifrado
 * pode ser nulo quando a correção é "sem categoria" (clear category).
 */
@Entity
@Table(name = "transaction_correction")
public class TransactionCorrection extends BaseEntity {

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Column(name = "transaction_id", nullable = false)
  private UUID transactionId;

  @Column(name = "field_name", nullable = false, length = 32)
  private String fieldName;

  @Column(name = "old_value_enc", columnDefinition = "bytea")
  private byte[] oldValueEnc;

  @Column(name = "new_value_enc", columnDefinition = "bytea")
  private byte[] newValueEnc;

  @Column(name = "changed_at", nullable = false)
  private Instant changedAt;

  @Enumerated(EnumType.STRING)
  @Column(name = "origin", length = 24)
  private CorrectionOrigin origin;

  @Column(name = "old_category_id")
  private UUID oldCategoryId;

  @Column(name = "new_category_id")
  private UUID newCategoryId;

  @Enumerated(EnumType.STRING)
  @Column(name = "category_source_before", length = 24)
  private CategorySource categorySourceBefore;

  @Enumerated(EnumType.STRING)
  @Column(name = "category_source_after", length = 24)
  private CategorySource categorySourceAfter;

  @Column(name = "category_rule_id")
  private UUID categoryRuleId;

  @Column(name = "categorization_batch_id")
  private UUID categorizationBatchId;

  @Column(name = "reason_enc", columnDefinition = "bytea")
  private byte[] reasonEnc;

  protected TransactionCorrection() {
    // Hibernate
  }

  public TransactionCorrection(
      UUID id,
      UUID userId,
      UUID transactionId,
      String fieldName,
      byte[] oldValueEnc,
      byte[] newValueEnc,
      Instant changedAt) {
    super(id);
    this.userId = Objects.requireNonNull(userId, "userId");
    this.transactionId = Objects.requireNonNull(transactionId, "transactionId");
    this.fieldName = Objects.requireNonNull(fieldName, "fieldName");
    this.oldValueEnc = oldValueEnc;
    this.newValueEnc = newValueEnc;
    this.changedAt = Objects.requireNonNull(changedAt, "changedAt");
  }

  /** Preenche os metadados de categoria/origem exigidos pela F04. */
  public TransactionCorrection withCategoryProvenance(
      CorrectionOrigin origin,
      UUID oldCategoryId,
      UUID newCategoryId,
      CategorySource sourceBefore,
      CategorySource sourceAfter,
      UUID ruleId,
      UUID batchId) {
    this.origin = origin;
    this.oldCategoryId = oldCategoryId;
    this.newCategoryId = newCategoryId;
    this.categorySourceBefore = sourceBefore;
    this.categorySourceAfter = sourceAfter;
    this.categoryRuleId = ruleId;
    this.categorizationBatchId = batchId;
    return this;
  }

  /** Origem e lote de uma correção que não altera categoria (ex.: marca de análise). */
  public TransactionCorrection withOriginAndBatch(CorrectionOrigin origin, UUID batchId) {
    this.origin = origin;
    this.categorizationBatchId = batchId;
    return this;
  }

  public UUID getUserId() {
    return userId;
  }

  public UUID getTransactionId() {
    return transactionId;
  }

  public String getFieldName() {
    return fieldName;
  }

  public byte[] getOldValueEnc() {
    return oldValueEnc;
  }

  public byte[] getNewValueEnc() {
    return newValueEnc;
  }

  public Instant getChangedAt() {
    return changedAt;
  }

  public CorrectionOrigin getOrigin() {
    return origin;
  }

  public UUID getOldCategoryId() {
    return oldCategoryId;
  }

  public UUID getNewCategoryId() {
    return newCategoryId;
  }

  public CategorySource getCategorySourceBefore() {
    return categorySourceBefore;
  }

  public CategorySource getCategorySourceAfter() {
    return categorySourceAfter;
  }

  public UUID getCategoryRuleId() {
    return categoryRuleId;
  }

  public UUID getCategorizationBatchId() {
    return categorizationBatchId;
  }

  public byte[] getReasonEnc() {
    return reasonEnc;
  }

  public void setReasonEnc(byte[] reasonEnc) {
    this.reasonEnc = reasonEnc;
  }
}
