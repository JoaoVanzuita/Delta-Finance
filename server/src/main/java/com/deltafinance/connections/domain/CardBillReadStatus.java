package com.deltafinance.connections.domain;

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
 * Última leitura oficial de Bills de um cartão.
 *
 * <p>Uma linha por conta. Diferente de {@code connection_product_status}, que resume o produto na
 * conexão, registra a falha ou o sucesso de cada cartão da mesma conexão.
 */
@Entity
@Table(name = "card_bill_read_status")
public class CardBillReadStatus extends BaseEntity {

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Column(name = "connection_id")
  private UUID connectionId;

  @Column(name = "account_id", nullable = false)
  private UUID accountId;

  @Enumerated(EnumType.STRING)
  @Column(name = "import_status", nullable = false, length = 16)
  private ProductImportStatus importStatus;

  @Column(name = "import_error_code", length = 64)
  private String importErrorCode;

  @Column(name = "observed_at", nullable = false)
  private Instant observedAt;

  protected CardBillReadStatus() {
    // Hibernate
  }

  public CardBillReadStatus(
      UUID userId, UUID connectionId, UUID accountId, ProductImportStatus importStatus) {
    this.userId = Objects.requireNonNull(userId, "userId");
    this.connectionId = connectionId;
    this.accountId = Objects.requireNonNull(accountId, "accountId");
    this.importStatus = Objects.requireNonNull(importStatus, "importStatus");
  }

  public void observe(
      UUID connectionId,
      ProductImportStatus importStatus,
      String importErrorCode,
      Instant observedAt) {
    this.connectionId = connectionId;
    this.importStatus = Objects.requireNonNull(importStatus, "importStatus");
    this.importErrorCode = importErrorCode;
    this.observedAt = Objects.requireNonNull(observedAt, "observedAt");
  }

  public UUID getUserId() {
    return userId;
  }

  public UUID getConnectionId() {
    return connectionId;
  }

  public UUID getAccountId() {
    return accountId;
  }

  public ProductImportStatus getImportStatus() {
    return importStatus;
  }

  public String getImportErrorCode() {
    return importErrorCode;
  }

  public Instant getObservedAt() {
    return observedAt;
  }
}
