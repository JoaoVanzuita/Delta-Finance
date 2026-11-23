package com.deltafinance.connections.application;

import com.deltafinance.connections.domain.ProductOriginAvailability;
import com.deltafinance.integrations.infrastructure.PluggyModels;
import java.time.Instant;
import java.util.Locale;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * Normaliza a lista de recursos do provedor em cobertura por produto.
 *
 * <p>Uma lista vazia só é conclusiva de {@code NOT_SHARED} quando a página está completa e {@code
 * resourcesCollectedAt} está preenchido. Caso contrário o produto fica {@code UNKNOWN}.
 */
@Component
public class ConnectionCoverageNormalizer {

  static final String ACCOUNT = "ACCOUNT";
  static final String CREDIT_CARD_ACCOUNT = "CREDIT_CARD_ACCOUNT";

  private static final Set<String> AVAILABLE = Set.of("AVAILABLE");
  private static final Set<String> PENDING =
      Set.of("PENDING_AUTHORISATION", "PENDING_AUTHORIZATION");
  private static final Set<String> UNAVAILABLE = Set.of("UNAVAILABLE", "TEMPORARILY_UNAVAILABLE");

  public ResourceCoverageSnapshot normalize(
      PluggyModels.PluggyItemResourcePage page, Instant resourcesCollectedAt) {
    int accountTotal = 0;
    int accountAvailable = 0;
    int accountPending = 0;
    int accountUnavailable = 0;
    int cardTotal = 0;
    int cardAvailable = 0;
    int cardPending = 0;
    int cardUnavailable = 0;

    for (PluggyModels.PluggyItemResource resource : page.items()) {
      String type = normalize(resource.type());
      if (ACCOUNT.equals(type)) {
        accountTotal++;
        String status = normalize(resource.status());
        if (AVAILABLE.contains(status)) {
          accountAvailable++;
        } else if (PENDING.contains(status)) {
          accountPending++;
        } else if (UNAVAILABLE.contains(status)) {
          accountUnavailable++;
        }
      } else if (CREDIT_CARD_ACCOUNT.equals(type)) {
        cardTotal++;
        String status = normalize(resource.status());
        if (AVAILABLE.contains(status)) {
          cardAvailable++;
        } else if (PENDING.contains(status)) {
          cardPending++;
        } else if (UNAVAILABLE.contains(status)) {
          cardUnavailable++;
        }
      }
    }

    return new ResourceCoverageSnapshot(
        coverage(
            accountTotal,
            accountAvailable,
            accountPending,
            accountUnavailable,
            page.complete(),
            resourcesCollectedAt),
        coverage(
            cardTotal,
            cardAvailable,
            cardPending,
            cardUnavailable,
            page.complete(),
            resourcesCollectedAt),
        new ResourceCoverageSnapshot.ProductCoverage(
            ProductOriginAvailability.NOT_APPLICABLE, 0, 0, 0, 0),
        resourcesCollectedAt,
        page.complete(),
        null);
  }

  private static ResourceCoverageSnapshot.ProductCoverage coverage(
      int total,
      int available,
      int pending,
      int unavailable,
      boolean complete,
      Instant resourcesCollectedAt) {
    ProductOriginAvailability availability;
    if (total == 0) {
      availability =
          complete && resourcesCollectedAt != null
              ? ProductOriginAvailability.NOT_SHARED
              : ProductOriginAvailability.UNKNOWN;
    } else if (!complete) {
      availability = ProductOriginAvailability.PARTIAL;
    } else if (available > 0) {
      availability =
          pending > 0 || unavailable > 0
              ? ProductOriginAvailability.PARTIAL
              : ProductOriginAvailability.AVAILABLE;
    } else if (pending > 0) {
      availability = ProductOriginAvailability.PENDING_AUTHORIZATION;
    } else if (unavailable > 0) {
      availability = ProductOriginAvailability.UNAVAILABLE;
    } else {
      availability = ProductOriginAvailability.UNKNOWN;
    }
    return new ResourceCoverageSnapshot.ProductCoverage(
        availability, total, available, pending, unavailable);
  }

  private static String normalize(String value) {
    return value == null ? "" : value.strip().toUpperCase(Locale.ROOT);
  }
}
