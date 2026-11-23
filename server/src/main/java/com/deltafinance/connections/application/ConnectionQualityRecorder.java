package com.deltafinance.connections.application;

import com.deltafinance.connections.domain.ConnectionProduct;
import com.deltafinance.connections.domain.ConnectionProductStatus;
import com.deltafinance.connections.domain.ConnectionProductStatusRepository;
import com.deltafinance.connections.domain.PluggyConnection;
import com.deltafinance.connections.domain.ProductImportStatus;
import com.deltafinance.connections.domain.ProductOriginAvailability;
import com.deltafinance.connections.domain.SyncRunStatus;
import com.deltafinance.integrations.infrastructure.PluggyModels;
import java.time.Instant;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Centraliza a escrita dos fatos de qualidade.
 *
 * <p>Não chama rede. Em falha de cobertura, preserva as linhas anteriores; em sucesso, substitui
 * origem/contagens e mantém a importação local separada.
 */
@Service
public class ConnectionQualityRecorder {

  private final ConnectionProductStatusRepository productRepository;

  public ConnectionQualityRecorder(ConnectionProductStatusRepository productRepository) {
    this.productRepository = productRepository;
  }

  public void observeItem(
      PluggyConnection connection, PluggyModels.PluggyItem item, Instant checkedAt) {
    connection.observeItem(
        item.lastUpdatedAt(),
        item.resourcesCollectedAt(),
        item.hasResourcesPendingAuthorization(),
        checkedAt);
  }

  @Transactional
  public void recordCoverage(
      PluggyConnection connection, ResourceCoverageSnapshot snapshot, Instant checkedAt) {
    if (snapshot.failed()) {
      connection.recordCoverageCheck(checkedAt, snapshot.errorCode());
      return;
    }
    connection.recordCoverageCheck(checkedAt, null);
    upsertOrigin(connection, ConnectionProduct.ACCOUNTS, snapshot.accounts(), checkedAt);
    upsertOrigin(connection, ConnectionProduct.CREDIT_CARDS, snapshot.creditCards(), checkedAt);
    upsertOrigin(connection, ConnectionProduct.TRANSACTIONS, snapshot.transactions(), checkedAt);
  }

  @Transactional
  public void recordImportOutcome(
      PluggyConnection connection,
      ConnectionImportOutcome outcome,
      Instant finishedAt,
      SyncRunStatus status,
      String errorCode) {
    connection.recordImportAttempt(finishedAt, status, errorCode);
    upsertImport(connection, ConnectionProduct.ACCOUNTS, outcome.accounts(), finishedAt, errorCode);
    upsertImport(
        connection, ConnectionProduct.CREDIT_CARDS, outcome.creditCards(), finishedAt, errorCode);
    upsertImport(
        connection, ConnectionProduct.TRANSACTIONS, outcome.transactions(), finishedAt, errorCode);
  }

  @Transactional
  public void clearProviderFactsForItemChange(UUID userId, UUID connectionId) {
    productRepository.deleteByUserIdAndConnectionId(userId, connectionId);
  }

  private void upsertOrigin(
      PluggyConnection connection,
      ConnectionProduct product,
      ResourceCoverageSnapshot.ProductCoverage coverage,
      Instant checkedAt) {
    ConnectionProductStatus row = row(connection, product);
    row.applyOrigin(
        coverage.availability(),
        coverage.total(),
        coverage.available(),
        coverage.pending(),
        coverage.unavailable(),
        product == ConnectionProduct.TRANSACTIONS
            ? null
            : connection.getProviderResourcesCollectedAt(),
        checkedAt);
    row.applyImport(ProductImportStatus.NOT_STARTED, null, checkedAt);
    productRepository.save(row);
  }

  private void upsertImport(
      PluggyConnection connection,
      ConnectionProduct product,
      ProductImportStatus importStatus,
      Instant checkedAt,
      String errorCode) {
    ConnectionProductStatus row = row(connection, product);
    if (product == ConnectionProduct.TRANSACTIONS
        && row.getOriginAvailability() == ProductOriginAvailability.UNKNOWN) {
      row.applyOrigin(ProductOriginAvailability.NOT_APPLICABLE, 0, 0, 0, 0, null, checkedAt);
    }
    String productError =
        importStatus == ProductImportStatus.FAILED || importStatus == ProductImportStatus.PARTIAL
            ? errorCode
            : null;
    row.applyImport(importStatus, productError, checkedAt);
    productRepository.save(row);
  }

  private ConnectionProductStatus row(PluggyConnection connection, ConnectionProduct product) {
    return productRepository
        .findByUserIdAndConnectionIdAndProduct(connection.getUserId(), connection.getId(), product)
        .orElseGet(
            () -> new ConnectionProductStatus(connection.getUserId(), connection.getId(), product));
  }

  /** Agrupa linhas por produto para composição da visão. */
  public static Map<ConnectionProduct, ConnectionProductStatus> byProduct(
      List<ConnectionProductStatus> rows) {
    Map<ConnectionProduct, ConnectionProductStatus> map = new EnumMap<>(ConnectionProduct.class);
    for (ConnectionProductStatus row : rows) {
      map.put(row.getProduct(), row);
    }
    return map;
  }
}
