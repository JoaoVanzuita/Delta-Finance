package com.deltafinance.connections.application;

import com.deltafinance.connections.domain.ProductOriginAvailability;
import java.time.Instant;

/**
 * Snapshot normalizado da lista de recursos de um Item.
 *
 * <p>Não contém {@code resourceId} nem payload bruto: apenas contagens e disponibilidade por
 * produto. Investimentos não entram aqui; continuam em {@code provider_investment_sync}.
 */
public record ResourceCoverageSnapshot(
    ProductCoverage accounts,
    ProductCoverage creditCards,
    ProductCoverage transactions,
    Instant resourcesCollectedAt,
    boolean complete,
    String errorCode) {

  public boolean failed() {
    return errorCode != null;
  }

  public record ProductCoverage(
      ProductOriginAvailability availability,
      int total,
      int available,
      int pending,
      int unavailable) {}

  public static ResourceCoverageSnapshot error(
      String errorCode, Instant resourcesCollectedAt, boolean complete) {
    ProductCoverage unknown = new ProductCoverage(ProductOriginAvailability.UNKNOWN, 0, 0, 0, 0);
    return new ResourceCoverageSnapshot(
        unknown,
        unknown,
        new ProductCoverage(ProductOriginAvailability.NOT_APPLICABLE, 0, 0, 0, 0),
        resourcesCollectedAt,
        complete,
        errorCode);
  }
}
