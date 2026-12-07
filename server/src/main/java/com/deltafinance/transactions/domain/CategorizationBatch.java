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
 * Preview persistido de uma ação em lote.
 *
 * <p>O conjunto exibido é o conjunto aplicado: os itens guardam a versão esperada e a categoria
 * anterior. Nenhum lote altera valor, status, moeda ou vínculo.
 */
@Entity
@Table(name = "categorization_batch")
public class CategorizationBatch extends BaseEntity {

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Enumerated(EnumType.STRING)
  @Column(name = "mode", nullable = false, length = 16)
  private BatchMode mode;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false, length = 16)
  private BatchStatus status;

  @Column(name = "category_id")
  private UUID categoryId;

  @Column(name = "target_excluded_from_analysis")
  private Boolean targetExcludedFromAnalysis;

  @Column(name = "target_tag_id")
  private UUID targetTagId;

  @Column(name = "rule_id")
  private UUID ruleId;

  @Column(name = "rule_definition_version")
  private Integer ruleDefinitionVersion;

  @Column(name = "candidate_count", nullable = false)
  private int candidateCount;

  @Column(name = "affected_count", nullable = false)
  private int affectedCount;

  @Column(name = "protected_count", nullable = false)
  private int protectedCount;

  @Column(name = "applied_count", nullable = false)
  private int appliedCount;

  @Column(name = "failed_count", nullable = false)
  private int failedCount;

  @Column(name = "preview_expires_at", nullable = false)
  private Instant previewExpiresAt;

  @Column(name = "applied_at")
  private Instant appliedAt;

  @Column(name = "undo_expires_at")
  private Instant undoExpiresAt;

  @Column(name = "reverted_at")
  private Instant revertedAt;

  protected CategorizationBatch() {
    // Hibernate
  }

  public CategorizationBatch(
      UUID id,
      UUID userId,
      BatchMode mode,
      UUID categoryId,
      UUID ruleId,
      Integer ruleDefinitionVersion,
      Boolean targetExcludedFromAnalysis,
      UUID targetTagId,
      int candidateCount,
      int affectedCount,
      int protectedCount,
      Instant previewExpiresAt) {
    super(id);
    this.userId = Objects.requireNonNull(userId, "userId");
    this.mode = Objects.requireNonNull(mode, "mode");
    if (mode == BatchMode.SET_EXCLUDED) {
      this.targetExcludedFromAnalysis =
          Objects.requireNonNull(targetExcludedFromAnalysis, "targetExcludedFromAnalysis");
      this.categoryId = null;
      this.ruleId = null;
      this.targetTagId = null;
    } else if (mode == BatchMode.ADD_TAG || mode == BatchMode.REMOVE_TAG) {
      this.targetTagId = Objects.requireNonNull(targetTagId, "targetTagId");
      this.categoryId = null;
      this.ruleId = null;
      this.targetExcludedFromAnalysis = null;
    } else {
      this.categoryId = Objects.requireNonNull(categoryId, "categoryId");
      this.ruleId = ruleId;
      this.targetExcludedFromAnalysis = null;
      this.targetTagId = null;
    }
    this.ruleDefinitionVersion = ruleDefinitionVersion;
    this.candidateCount = candidateCount;
    this.affectedCount = affectedCount;
    this.protectedCount = protectedCount;
    this.previewExpiresAt = Objects.requireNonNull(previewExpiresAt, "previewExpiresAt");
    this.status = BatchStatus.PREVIEW;
    if (affectedCount + protectedCount != candidateCount) {
      throw new IllegalArgumentException("afetados + protegidos deve igualar candidatos");
    }
  }

  public UUID getUserId() {
    return userId;
  }

  public BatchMode getMode() {
    return mode;
  }

  public BatchStatus getStatus() {
    return status;
  }

  public UUID getCategoryId() {
    return categoryId;
  }

  public Boolean getTargetExcludedFromAnalysis() {
    return targetExcludedFromAnalysis;
  }

  public UUID getTargetTagId() {
    return targetTagId;
  }

  public UUID getRuleId() {
    return ruleId;
  }

  public Integer getRuleDefinitionVersion() {
    return ruleDefinitionVersion;
  }

  public int getCandidateCount() {
    return candidateCount;
  }

  public int getAffectedCount() {
    return affectedCount;
  }

  public int getProtectedCount() {
    return protectedCount;
  }

  public int getAppliedCount() {
    return appliedCount;
  }

  public int getFailedCount() {
    return failedCount;
  }

  public Instant getPreviewExpiresAt() {
    return previewExpiresAt;
  }

  public Instant getAppliedAt() {
    return appliedAt;
  }

  public Instant getUndoExpiresAt() {
    return undoExpiresAt;
  }

  public Instant getRevertedAt() {
    return revertedAt;
  }

  public void markStale() {
    this.status = BatchStatus.STALE;
  }

  public void markExpired() {
    this.status = BatchStatus.EXPIRED;
  }

  public void markApplied(int applied, int failed, Instant now, Instant undoExpiresAt) {
    this.appliedCount = applied;
    this.failedCount = failed;
    this.status = failed == 0 ? BatchStatus.APPLIED : BatchStatus.PARTIAL;
    this.appliedAt = now;
    this.undoExpiresAt = undoExpiresAt;
  }

  public void markReverted(int reverted, int skipped, Instant now) {
    this.status = skipped == 0 ? BatchStatus.REVERTED : BatchStatus.PARTIAL_REVERTED;
    this.revertedAt = now;
    this.failedCount += skipped;
  }
}
