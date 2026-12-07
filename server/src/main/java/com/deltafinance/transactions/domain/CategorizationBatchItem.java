package com.deltafinance.transactions.domain;

import com.deltafinance.shared.persistence.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.util.Objects;
import java.util.UUID;

/** Item do conjunto exibido no preview, com versão esperada e resultado por transação. */
@Entity
@Table(name = "categorization_batch_item")
public class CategorizationBatchItem extends BaseEntity {

  @Column(name = "batch_id", nullable = false)
  private UUID batchId;

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Column(name = "transaction_id", nullable = false)
  private UUID transactionId;

  @Column(name = "previous_category_id")
  private UUID previousCategoryId;

  @Enumerated(EnumType.STRING)
  @Column(name = "previous_category_source", length = 24)
  private CategorySource previousCategorySource;

  @Column(name = "previous_rule_id")
  private UUID previousRuleId;

  @Column(name = "previous_rule_version")
  private Integer previousRuleVersion;

  @Column(name = "previous_excluded_from_analysis")
  private Boolean previousExcludedFromAnalysis;

  @Column(name = "previous_tag_present")
  private Boolean previousTagPresent;

  @Column(name = "expected_version", nullable = false)
  private long expectedVersion;

  @Column(name = "applied_category_id")
  private UUID appliedCategoryId;

  @Column(name = "applied_version")
  private Long appliedVersion;

  @Enumerated(EnumType.STRING)
  @Column(name = "result", nullable = false, length = 24)
  private BatchItemResult result;

  @Column(name = "error_code", length = 64)
  private String errorCode;

  protected CategorizationBatchItem() {
    // Hibernate
  }

  public CategorizationBatchItem(
      UUID id,
      UUID batchId,
      UUID userId,
      UUID transactionId,
      UUID previousCategoryId,
      CategorySource previousCategorySource,
      UUID previousRuleId,
      Integer previousRuleVersion,
      Boolean previousExcludedFromAnalysis,
      Boolean previousTagPresent,
      long expectedVersion,
      BatchItemResult result) {
    super(id);
    this.batchId = Objects.requireNonNull(batchId, "batchId");
    this.userId = Objects.requireNonNull(userId, "userId");
    this.transactionId = Objects.requireNonNull(transactionId, "transactionId");
    this.previousCategoryId = previousCategoryId;
    this.previousCategorySource = previousCategorySource;
    this.previousRuleId = previousRuleId;
    this.previousRuleVersion = previousRuleVersion;
    this.previousExcludedFromAnalysis = previousExcludedFromAnalysis;
    this.previousTagPresent = previousTagPresent;
    this.expectedVersion = expectedVersion;
    this.result = Objects.requireNonNull(result, "result");
  }

  public UUID getBatchId() {
    return batchId;
  }

  public UUID getUserId() {
    return userId;
  }

  public UUID getTransactionId() {
    return transactionId;
  }

  public UUID getPreviousCategoryId() {
    return previousCategoryId;
  }

  public CategorySource getPreviousCategorySource() {
    return previousCategorySource;
  }

  public UUID getPreviousRuleId() {
    return previousRuleId;
  }

  public Integer getPreviousRuleVersion() {
    return previousRuleVersion;
  }

  public Boolean getPreviousExcludedFromAnalysis() {
    return previousExcludedFromAnalysis;
  }

  public Boolean getPreviousTagPresent() {
    return previousTagPresent;
  }

  public long getExpectedVersion() {
    return expectedVersion;
  }

  public UUID getAppliedCategoryId() {
    return appliedCategoryId;
  }

  public Long getAppliedVersion() {
    return appliedVersion;
  }

  public BatchItemResult getResult() {
    return result;
  }

  public String getErrorCode() {
    return errorCode;
  }

  public void markApplied(UUID categoryId) {
    markApplied(categoryId, null);
  }

  public void markApplied(UUID categoryId, Long appliedVersion) {
    this.result = BatchItemResult.APPLIED;
    this.appliedCategoryId = categoryId;
    this.appliedVersion = appliedVersion;
    this.errorCode = null;
  }

  public void markPending() {
    this.result = BatchItemResult.PENDING;
    this.appliedCategoryId = null;
    this.appliedVersion = null;
    this.errorCode = null;
  }

  public void markFailed(String code) {
    this.result = BatchItemResult.FAILED;
    this.errorCode = sanitize(code);
  }

  public void markReverted() {
    this.result = BatchItemResult.REVERTED;
    this.errorCode = null;
  }

  public void markUndoSkipped(String code) {
    this.result = BatchItemResult.UNDO_SKIPPED;
    this.errorCode = sanitize(code);
  }

  /** Marca o item como protegido mantendo o motivo sanitizado. */
  public void markProtected(String code) {
    this.result = BatchItemResult.IGNORED_PROTECTED;
    this.errorCode = sanitize(code);
  }

  private static String sanitize(String code) {
    if (code == null || code.isBlank()) {
      return "BATCH_ITEM_FAILED";
    }
    String sanitized = code.replaceAll("[^A-Za-z0-9_]", "_");
    return sanitized.length() > 64 ? sanitized.substring(0, 64) : sanitized;
  }
}
