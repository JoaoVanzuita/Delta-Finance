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
 * Cobertura de um produto na origem e situação da importação local.
 *
 * <p>Uma linha por {@code (user_id, connection_id, product)}. Investimentos não estão nesta tabela:
 * continuam em {@code provider_investment_sync}.
 */
@Entity
@Table(name = "connection_product_status")
public class ConnectionProductStatus extends BaseEntity {

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Column(name = "connection_id", nullable = false)
  private UUID connectionId;

  @Enumerated(EnumType.STRING)
  @Column(name = "product", nullable = false, length = 32)
  private ConnectionProduct product;

  @Enumerated(EnumType.STRING)
  @Column(name = "origin_availability", nullable = false, length = 32)
  private ProductOriginAvailability originAvailability;

  @Column(name = "resource_count", nullable = false)
  private int resourceCount;

  @Column(name = "available_resource_count", nullable = false)
  private int availableResourceCount;

  @Column(name = "pending_resource_count", nullable = false)
  private int pendingResourceCount;

  @Column(name = "unavailable_resource_count", nullable = false)
  private int unavailableResourceCount;

  @Enumerated(EnumType.STRING)
  @Column(name = "import_status", nullable = false, length = 16)
  private ProductImportStatus importStatus;

  @Column(name = "import_error_code", length = 64)
  private String importErrorCode;

  @Column(name = "observed_at")
  private Instant observedAt;

  @Column(name = "checked_at")
  private Instant checkedAt;

  protected ConnectionProductStatus() {
    // Hibernate
  }

  public ConnectionProductStatus(UUID userId, UUID connectionId, ConnectionProduct product) {
    this.userId = Objects.requireNonNull(userId, "userId");
    this.connectionId = Objects.requireNonNull(connectionId, "connectionId");
    this.product = Objects.requireNonNull(product, "product");
    this.originAvailability = ProductOriginAvailability.UNKNOWN;
    this.importStatus = ProductImportStatus.UNKNOWN;
  }

  public void applyOrigin(
      ProductOriginAvailability originAvailability,
      int resourceCount,
      int availableResourceCount,
      int pendingResourceCount,
      int unavailableResourceCount,
      Instant observedAt,
      Instant checkedAt) {
    this.originAvailability = Objects.requireNonNull(originAvailability, "originAvailability");
    this.resourceCount = Math.max(0, resourceCount);
    this.availableResourceCount = Math.max(0, availableResourceCount);
    this.pendingResourceCount = Math.max(0, pendingResourceCount);
    this.unavailableResourceCount = Math.max(0, unavailableResourceCount);
    this.observedAt = observedAt;
    this.checkedAt = checkedAt;
  }

  public void applyImport(ProductImportStatus importStatus, String errorCode, Instant checkedAt) {
    this.importStatus = Objects.requireNonNull(importStatus, "importStatus");
    this.importErrorCode = errorCode;
    if (checkedAt != null) {
      this.checkedAt = checkedAt;
    }
  }

  public UUID getUserId() {
    return userId;
  }

  public UUID getConnectionId() {
    return connectionId;
  }

  public ConnectionProduct getProduct() {
    return product;
  }

  public ProductOriginAvailability getOriginAvailability() {
    return originAvailability;
  }

  public int getResourceCount() {
    return resourceCount;
  }

  public int getAvailableResourceCount() {
    return availableResourceCount;
  }

  public int getPendingResourceCount() {
    return pendingResourceCount;
  }

  public int getUnavailableResourceCount() {
    return unavailableResourceCount;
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

  public Instant getCheckedAt() {
    return checkedAt;
  }
}
