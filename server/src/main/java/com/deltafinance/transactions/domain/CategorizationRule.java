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
 * Regra local determinística de categorização.
 *
 * <p>Nome e condição são cifrados. Não há regex, IA ou serviço externo. A ordem de conflito é
 * {@code priority DESC, specificity DESC, created_at ASC, id ASC}.
 */
@Entity
@Table(name = "categorization_rule")
public class CategorizationRule extends BaseEntity {

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Column(name = "name_enc", nullable = false, columnDefinition = "bytea")
  private byte[] nameEnc;

  @Enumerated(EnumType.STRING)
  @Column(name = "matcher_kind", length = 16)
  private RuleMatcherKind matcherKind;

  @Column(name = "matcher_value_enc", columnDefinition = "bytea")
  private byte[] matcherValueEnc;

  @Column(name = "category_id", nullable = false)
  private UUID categoryId;

  @Column(name = "account_id")
  private UUID accountId;

  @Enumerated(EnumType.STRING)
  @Column(name = "transaction_type", length = 16)
  private TransactionType transactionType;

  @Column(name = "priority", nullable = false)
  private int priority;

  @Column(name = "definition_version", nullable = false)
  private int definitionVersion;

  @Column(name = "active", nullable = false)
  private boolean active;

  @Column(name = "deleted_at")
  private Instant deletedAt;

  protected CategorizationRule() {
    // Hibernate
  }

  public CategorizationRule(
      UUID id,
      UUID userId,
      byte[] nameEnc,
      RuleMatcherKind matcherKind,
      byte[] matcherValueEnc,
      UUID categoryId,
      UUID accountId,
      TransactionType transactionType,
      int priority) {
    super(id);
    this.userId = Objects.requireNonNull(userId, "userId");
    this.nameEnc = Objects.requireNonNull(nameEnc, "nameEnc");
    this.matcherKind = matcherKind;
    this.matcherValueEnc = matcherValueEnc;
    this.categoryId = Objects.requireNonNull(categoryId, "categoryId");
    this.accountId = accountId;
    this.transactionType = transactionType;
    this.priority = priority;
    this.definitionVersion = 1;
    this.active = true;
    if (matcherKind == null && accountId == null && transactionType == null) {
      throw new IllegalArgumentException("regra exige ao menos uma condição");
    }
  }

  public UUID getUserId() {
    return userId;
  }

  public byte[] getNameEnc() {
    return nameEnc;
  }

  public RuleMatcherKind getMatcherKind() {
    return matcherKind;
  }

  public byte[] getMatcherValueEnc() {
    return matcherValueEnc;
  }

  public UUID getCategoryId() {
    return categoryId;
  }

  public UUID getAccountId() {
    return accountId;
  }

  public TransactionType getTransactionType() {
    return transactionType;
  }

  public int getPriority() {
    return priority;
  }

  public int getDefinitionVersion() {
    return definitionVersion;
  }

  public boolean isActive() {
    return active;
  }

  public Instant getDeletedAt() {
    return deletedAt;
  }

  /** Atualiza a definição; incrementa a versão apenas em mudança semântica. */
  public void updateDefinition(
      byte[] nameEnc,
      RuleMatcherKind matcherKind,
      byte[] matcherValueEnc,
      boolean matcherValueChanged,
      UUID categoryId,
      UUID accountId,
      TransactionType transactionType,
      int priority) {
    boolean semantic =
        this.matcherKind != matcherKind
            || matcherValueChanged
            || !Objects.equals(this.categoryId, categoryId)
            || !Objects.equals(this.accountId, accountId)
            || this.transactionType != transactionType
            || this.priority != priority;
    this.nameEnc = nameEnc;
    this.matcherKind = matcherKind;
    this.matcherValueEnc = matcherValueEnc;
    this.categoryId = categoryId;
    this.accountId = accountId;
    this.transactionType = transactionType;
    this.priority = priority;
    if (semantic) {
      this.definitionVersion++;
    }
  }

  public void activate() {
    this.active = true;
    this.deletedAt = null;
  }

  public void deactivate() {
    this.active = false;
  }

  public void deleteLogically() {
    this.active = false;
    this.deletedAt = Instant.now();
  }

  public int specificity() {
    int score = 0;
    if (matcherKind != null) {
      score++;
    }
    if (accountId != null) {
      score++;
    }
    if (transactionType != null) {
      score++;
    }
    return score;
  }
}
