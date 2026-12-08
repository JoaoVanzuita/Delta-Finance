package com.deltafinance.goals.domain;

import com.deltafinance.shared.persistence.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;

/**
 * Meta financeira com uma fonte exclusiva de progresso.
 *
 * <p>Nome, alvo e os novos montantes são cifrados. O tipo e a regra antigos permanecem apenas para
 * exportação e diagnóstico das linhas legadas; novas metas os deixam nulos. A meta nunca movimenta
 * dinheiro, cria ordens ou executa ação bancária.
 */
@Entity
@Table(name = "financial_goal")
public class FinancialGoal extends BaseEntity {

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Column(name = "name_enc", nullable = false, columnDefinition = "bytea")
  private byte[] nameEnc;

  /** Campo legado preservado para exportação; novas metas não o preenchem. */
  @Column(name = "description_enc", columnDefinition = "bytea")
  private byte[] descriptionEnc;

  /** Campo legado preservado para exportação; novas metas não o preenchem. */
  @Column(name = "notes_enc", columnDefinition = "bytea")
  private byte[] notesEnc;

  /** Campo legado; nulo em metas novas. */
  @Enumerated(EnumType.STRING)
  @Column(name = "type", length = 32)
  private GoalType type;

  @Column(name = "target_amount_enc", nullable = false, columnDefinition = "bytea")
  private byte[] targetAmountEnc;

  @Column(name = "target_date")
  private LocalDate targetDate;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false, length = 16)
  private GoalStatus status;

  /** Campo legado; nulo em metas novas. */
  @Enumerated(EnumType.STRING)
  @Column(name = "progress_rule", length = 24)
  private GoalProgressRule progressRule;

  @Column(name = "changed_at")
  private Instant changedAt;

  @Enumerated(EnumType.STRING)
  @Column(name = "source_type", length = 16)
  private GoalSourceType sourceType;

  @Column(name = "source_id")
  private UUID sourceId;

  @Column(name = "manual_amount_enc", columnDefinition = "bytea")
  private byte[] manualAmountEnc;

  @Column(name = "source_since")
  private LocalDate sourceSince;

  @Column(name = "frozen_amount_enc", columnDefinition = "bytea")
  private byte[] frozenAmountEnc;

  @Column(name = "frozen_at")
  private LocalDate frozenAt;

  @Enumerated(EnumType.STRING)
  @Column(name = "migration_notice_reason", length = 24)
  private GoalMigrationNoticeReason migrationNoticeReason;

  @Column(name = "migration_notice_ack_at")
  private Instant migrationNoticeAckAt;

  protected FinancialGoal() {
    // Hibernate
  }

  public FinancialGoal(UUID userId) {
    this(UUID.randomUUID(), userId);
  }

  public FinancialGoal(UUID id, UUID userId) {
    super(id);
    this.userId = Objects.requireNonNull(userId, "userId");
    this.status = GoalStatus.ACTIVE;
  }

  public void apply(byte[] nameEnc, byte[] targetAmountEnc, LocalDate targetDate) {
    this.nameEnc = Objects.requireNonNull(nameEnc, "nameEnc");
    this.targetAmountEnc = Objects.requireNonNull(targetAmountEnc, "targetAmountEnc");
    this.targetDate = targetDate;
  }

  public void assignSource(
      GoalSourceType sourceType, UUID sourceId, byte[] manualAmountEnc, LocalDate sourceSince) {
    this.sourceType = Objects.requireNonNull(sourceType, "sourceType");
    this.sourceId = sourceId;
    this.manualAmountEnc = manualAmountEnc;
    this.sourceSince = Objects.requireNonNull(sourceSince, "sourceSince");
  }

  public void freeze(byte[] frozenAmountEnc, LocalDate frozenAt) {
    this.frozenAmountEnc = frozenAmountEnc;
    this.frozenAt = Objects.requireNonNull(frozenAt, "frozenAt");
  }

  public void clearFreeze() {
    this.frozenAmountEnc = null;
    this.frozenAt = null;
  }

  public void markMigratedManual(
      byte[] manualAmountEnc,
      GoalMigrationNoticeReason reason,
      byte[] frozenAmountEnc,
      LocalDate frozenAt,
      LocalDate sourceSince) {
    this.sourceType = GoalSourceType.MANUAL;
    this.sourceId = null;
    this.manualAmountEnc = Objects.requireNonNull(manualAmountEnc, "manualAmountEnc");
    this.sourceSince = Objects.requireNonNull(sourceSince, "sourceSince");
    this.migrationNoticeReason = Objects.requireNonNull(reason, "reason");
    this.migrationNoticeAckAt = null;
    if (frozenAt != null) {
      freeze(frozenAmountEnc, frozenAt);
    }
  }

  public void acknowledgeMigrationNotice(Instant acknowledgedAt) {
    this.migrationNoticeAckAt = Objects.requireNonNull(acknowledgedAt, "acknowledgedAt");
  }

  public void markChanged(Instant changedAt) {
    this.changedAt = Objects.requireNonNull(changedAt, "changedAt");
    if (this.status != GoalStatus.PAUSED && this.status != GoalStatus.ARCHIVED) {
      this.status = GoalStatus.CHANGED;
    }
  }

  public void acknowledgeChange() {
    this.changedAt = null;
    if (this.status == GoalStatus.CHANGED) {
      this.status = GoalStatus.ACTIVE;
    }
  }

  public void changeStatus(GoalStatus status) {
    this.status = Objects.requireNonNull(status, "status");
  }

  public boolean isFrozen() {
    return status == GoalStatus.PAUSED || status == GoalStatus.ARCHIVED;
  }

  public boolean isLegacyPending() {
    return sourceType == null;
  }

  public boolean hasPendingMigrationNotice() {
    return migrationNoticeReason != null && migrationNoticeAckAt == null;
  }

  public UUID getUserId() {
    return userId;
  }

  public byte[] getNameEnc() {
    return nameEnc;
  }

  public byte[] getDescriptionEnc() {
    return descriptionEnc;
  }

  public byte[] getNotesEnc() {
    return notesEnc;
  }

  public GoalType getType() {
    return type;
  }

  public byte[] getTargetAmountEnc() {
    return targetAmountEnc;
  }

  public LocalDate getTargetDate() {
    return targetDate;
  }

  public GoalStatus getStatus() {
    return status;
  }

  public GoalProgressRule getProgressRule() {
    return progressRule;
  }

  public Instant getChangedAt() {
    return changedAt;
  }

  public GoalSourceType getSourceType() {
    return sourceType;
  }

  public UUID getSourceId() {
    return sourceId;
  }

  public byte[] getManualAmountEnc() {
    return manualAmountEnc;
  }

  public LocalDate getSourceSince() {
    return sourceSince;
  }

  public byte[] getFrozenAmountEnc() {
    return frozenAmountEnc;
  }

  public LocalDate getFrozenAt() {
    return frozenAt;
  }

  public GoalMigrationNoticeReason getMigrationNoticeReason() {
    return migrationNoticeReason;
  }

  public Instant getMigrationNoticeAckAt() {
    return migrationNoticeAckAt;
  }
}
