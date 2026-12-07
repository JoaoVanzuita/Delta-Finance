package com.deltafinance.transactions.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/** Vínculo entre uma tag e uma transação, com PK composta e escopo por titular. */
@Entity
@Table(name = "transaction_tag")
public class TransactionTag {

  @EmbeddedId private Id id;

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  protected TransactionTag() {
    // Hibernate
  }

  public TransactionTag(UUID transactionId, UUID tagId, UUID userId, Instant createdAt) {
    this.id = new Id(transactionId, tagId);
    this.userId = Objects.requireNonNull(userId, "userId");
    this.createdAt = Objects.requireNonNull(createdAt, "createdAt");
  }

  public UUID getTransactionId() {
    return id.transactionId;
  }

  public UUID getTagId() {
    return id.tagId;
  }

  public UUID getUserId() {
    return userId;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  @Embeddable
  public static class Id implements Serializable {

    @Column(name = "transaction_id", nullable = false)
    private UUID transactionId;

    @Column(name = "tag_id", nullable = false)
    private UUID tagId;

    protected Id() {
      // Hibernate
    }

    public Id(UUID transactionId, UUID tagId) {
      this.transactionId = Objects.requireNonNull(transactionId, "transactionId");
      this.tagId = Objects.requireNonNull(tagId, "tagId");
    }

    public UUID getTransactionId() {
      return transactionId;
    }

    public UUID getTagId() {
      return tagId;
    }

    @Override
    public boolean equals(Object other) {
      return other instanceof Id id
          && transactionId.equals(id.transactionId)
          && tagId.equals(id.tagId);
    }

    @Override
    public int hashCode() {
      return Objects.hash(transactionId, tagId);
    }
  }
}
