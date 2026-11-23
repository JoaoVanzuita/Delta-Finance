package com.deltafinance.connections.application;

import com.deltafinance.connections.config.ConnectionQualityProperties;
import com.deltafinance.connections.domain.ConnectionProduct;
import com.deltafinance.connections.domain.ConnectionProductStatus;
import com.deltafinance.connections.domain.ConnectionQualityAction;
import com.deltafinance.connections.domain.ConnectionQualityState;
import com.deltafinance.connections.domain.ConnectionStatus;
import com.deltafinance.connections.domain.PluggyConnection;
import com.deltafinance.connections.domain.ProductImportStatus;
import com.deltafinance.connections.domain.ProductOriginAvailability;
import com.deltafinance.investments.application.InvestmentCoverageService.InvestmentCoverageView;
import com.deltafinance.investments.domain.ProviderInvestmentScope;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * Deriva o estado de qualidade de uma conexão.
 *
 * <p>Função determinística: não acessa rede nem banco. A precedência é conservadora e {@code
 * UPDATED} significa apenas sincronização recente do provedor, nunca atualização da instituição
 * bancária.
 */
@Component
public class ConnectionQualityPolicy {

  private static final Set<String> TRANSIENT_CODES =
      Set.of("RATE_LIMITED", "TIMEOUT", "PROVIDER_UNAVAILABLE", "RESOURCES_UNAVAILABLE");
  private static final Set<ConnectionStatus> ACTION_STATUSES =
      Set.of(
          ConnectionStatus.INCOMPLETE,
          ConnectionStatus.ACTION_REQUIRED,
          ConnectionStatus.AUTHORIZATION_EXPIRED,
          ConnectionStatus.CREDENTIAL_FAILURE,
          ConnectionStatus.ITEM_UNAVAILABLE);

  private final ConnectionQualityProperties properties;

  public ConnectionQualityPolicy(ConnectionQualityProperties properties) {
    this.properties = properties;
  }

  public ConnectionQualitySummary evaluate(
      PluggyConnection connection,
      List<ConnectionProductStatus> productRows,
      InvestmentCoverageView investments,
      boolean activeJob,
      Instant now) {
    List<ConnectionProductQuality> products = null;
    Coverage coverage = coverage(connection, productRows, investments);
    String actionRequiredReason = actionRequiredReason(connection, productRows, investments, now);

    ConnectionQualityState state;
    String reasonCode;
    ConnectionQualityAction action;

    if (actionRequiredReason != null) {
      state = ConnectionQualityState.ACTION_REQUIRED;
      reasonCode = actionRequiredReason;
      action = actionForReason(actionRequiredReason);
    } else if (isTransient(connection.getLastErrorCode())) {
      state = ConnectionQualityState.TEMPORARY_ERROR;
      reasonCode = connection.getLastErrorCode();
      action = ConnectionQualityAction.WAIT_AUTOMATIC_RETRY;
    } else if (activeJob) {
      state = ConnectionQualityState.IMPORT_PENDING;
      reasonCode = "IMPORT_PENDING";
      action = ConnectionQualityAction.WAIT_IMPORT;
    } else if (coverage.partial() || hasPartialImport(productRows)) {
      state = ConnectionQualityState.PARTIAL;
      reasonCode = coverage.partial() ? "COVERAGE_PARTIAL" : "IMPORT_PARTIAL";
      action = ConnectionQualityAction.CHECK_AVAILABLE_DATA;
    } else if ("EMPTY".equals(connection.getLastImportCompletedStatus())) {
      state = ConnectionQualityState.NO_DATA;
      reasonCode = "IMPORT_EMPTY";
      action = ConnectionQualityAction.CHECK_AVAILABLE_DATA;
    } else if (connection.getLastSyncAt() == null
        && connection.getMetadataCheckedAt() == null
        && connection.getProviderLastUpdatedAt() == null) {
      state = ConnectionQualityState.UNKNOWN;
      reasonCode = "NOT_YET_VERIFIED";
      action = ConnectionQualityAction.CHECK_AVAILABLE_DATA;
    } else if (connection.getProviderLastUpdatedAt() == null) {
      state = ConnectionQualityState.UNKNOWN;
      reasonCode = "PROVIDER_TIMESTAMP_MISSING";
      action = ConnectionQualityAction.CHECK_AVAILABLE_DATA;
    } else if (connection
        .getProviderLastUpdatedAt()
        .isAfter(now.plus(properties.getFutureTolerance()))) {
      state = ConnectionQualityState.UNKNOWN;
      reasonCode = "PROVIDER_TIMESTAMP_IN_FUTURE";
      action = ConnectionQualityAction.CHECK_AVAILABLE_DATA;
    } else if (coverage.unknown()) {
      state = ConnectionQualityState.UNKNOWN;
      reasonCode = "COVERAGE_UNKNOWN";
      action = ConnectionQualityAction.CHECK_AVAILABLE_DATA;
    } else if (connection
        .getProviderLastUpdatedAt()
        .isBefore(now.minus(properties.getProviderCadence()))) {
      state = ConnectionQualityState.POSSIBLY_OUTDATED;
      reasonCode = "PROVIDER_SYNC_OUTDATED";
      action = ConnectionQualityAction.CHECK_AVAILABLE_DATA;
    } else {
      state = ConnectionQualityState.UPDATED;
      reasonCode = "PROVIDER_SYNC_RECENT";
      action = ConnectionQualityAction.NONE;
    }

    return new ConnectionQualitySummary(
        state.name(),
        reasonCode,
        action.name(),
        state == ConnectionQualityState.ACTION_REQUIRED,
        connection.getProviderLastUpdatedAt(),
        connection.getMetadataCheckedAt(),
        connection.getProviderResourcesCollectedAt(),
        connection.getResourcesCheckedAt(),
        connection.getResourcesCheckErrorCode(),
        connection.getLastImportAttemptAt(),
        connection.getLastImportAttemptStatus(),
        connection.getLastImportCompletedAt(),
        connection.getLastImportCompletedStatus(),
        connection.getLastImportErrorCode(),
        connection.getNextAutoSyncAt(),
        coverage.state(),
        coverage.summary());
  }

  private String actionRequiredReason(
      PluggyConnection connection,
      List<ConnectionProductStatus> productRows,
      InvestmentCoverageView investments,
      Instant now) {
    if ("CONSENT_EXPIRED".equalsIgnoreCase(connection.getLastErrorCode())) {
      return "CONSENT_EXPIRED";
    }
    if (connection.getConsentExpiresAt() != null
        && !connection.getConsentExpiresAt().isAfter(now)) {
      return "CONSENT_EXPIRED";
    }
    ConnectionStatus status = connection.getStatus();
    if (status == ConnectionStatus.INCOMPLETE) {
      return "CONNECTION_INCOMPLETE";
    }
    if (status == ConnectionStatus.AUTHORIZATION_EXPIRED) {
      return "AUTHORIZATION_EXPIRED";
    }
    if (status == ConnectionStatus.CREDENTIAL_FAILURE) {
      return "CREDENTIAL_FAILURE";
    }
    if (status == ConnectionStatus.ITEM_UNAVAILABLE) {
      return "ITEM_UNAVAILABLE";
    }
    if (status == ConnectionStatus.ACTION_REQUIRED) {
      return actionStatusReason(connection.getLastErrorCode());
    }
    boolean pendingProduct =
        productRows.stream()
                .anyMatch(
                    row ->
                        row.getOriginAvailability()
                            == ProductOriginAvailability.PENDING_AUTHORIZATION)
            || (investments != null
                && investments.scope() == ProviderInvestmentScope.PENDING_AUTHORIZATION);
    return pendingProduct ? "COVERAGE_PENDING_AUTHORIZATION" : null;
  }

  private static String actionStatusReason(String errorCode) {
    if (errorCode == null) {
      return "ACTION_REQUIRED";
    }
    String normalized = errorCode.toUpperCase(Locale.ROOT);
    return switch (normalized) {
      case "CONSENT_EXPIRED", "USER_AUTHORIZATION_EXPIRED", "LOGIN_ERROR", "ITEM_UPDATE_ERROR" ->
          normalized;
      default -> "ACTION_REQUIRED";
    };
  }

  private static ConnectionQualityAction actionForReason(String reasonCode) {
    return switch (reasonCode) {
      case "CONSENT_EXPIRED", "AUTHORIZATION_EXPIRED", "USER_AUTHORIZATION_EXPIRED" ->
          ConnectionQualityAction.REAUTHORIZE_MEU_PLUGGY;
      case "CREDENTIAL_FAILURE", "LOGIN_ERROR" -> ConnectionQualityAction.CHECK_CREDENTIALS;
      case "ITEM_UNAVAILABLE", "ITEM_UPDATE_ERROR" -> ConnectionQualityAction.UPDATE_ITEM_ID;
      case "CONNECTION_INCOMPLETE" -> ConnectionQualityAction.COMPLETE_CONNECTION;
      case "COVERAGE_PENDING_AUTHORIZATION" -> ConnectionQualityAction.AUTHORIZE_AT_BANK;
      default -> ConnectionQualityAction.CHECK_AVAILABLE_DATA;
    };
  }

  private static boolean isTransient(String errorCode) {
    return errorCode != null && TRANSIENT_CODES.contains(errorCode.toUpperCase(Locale.ROOT));
  }

  private static boolean hasPartialImport(List<ConnectionProductStatus> rows) {
    return rows.stream()
        .anyMatch(
            row ->
                row.getImportStatus() == ProductImportStatus.PARTIAL
                    || row.getImportStatus() == ProductImportStatus.FAILED);
  }

  private Coverage coverage(
      PluggyConnection connection,
      List<ConnectionProductStatus> rows,
      InvestmentCoverageView investments) {
    int available = 0;
    int pending = 0;
    int unavailable = 0;
    int unknown = 0;
    boolean partial = false;
    boolean error = connection.getResourcesCheckErrorCode() != null;

    for (ConnectionProduct product : ConnectionProduct.values()) {
      ProductOriginAvailability availability = availability(product, rows, investments);
      if (availability == ProductOriginAvailability.AVAILABLE
          || availability == ProductOriginAvailability.NOT_APPLICABLE) {
        available++;
      } else if (availability == ProductOriginAvailability.PARTIAL) {
        available++;
        partial = true;
      } else if (availability == ProductOriginAvailability.PENDING_AUTHORIZATION) {
        pending++;
        partial = true;
      } else if (availability == ProductOriginAvailability.UNAVAILABLE
          || availability == ProductOriginAvailability.TEMPORARILY_UNAVAILABLE
          || availability == ProductOriginAvailability.NOT_SHARED) {
        unavailable++;
      } else if (availability == ProductOriginAvailability.ERROR) {
        error = true;
        unknown++;
      } else {
        unknown++;
      }
    }
    if (rows.stream().anyMatch(row -> row.getImportStatus() == ProductImportStatus.PARTIAL)
        || rows.stream().anyMatch(row -> row.getImportStatus() == ProductImportStatus.FAILED)) {
      partial = true;
    }
    if (investments != null && investments.errorCode() != null) {
      error = true;
    }
    String state;
    if (error) {
      state = "ERROR";
    } else if (unknown > 0) {
      state = "UNKNOWN";
    } else if (partial) {
      state = "PARTIAL";
    } else {
      state = "COMPLETE";
    }
    int known = available + pending + unavailable;
    return new Coverage(
        state,
        unknown,
        new ConnectionCoverageSummary(known, available, pending, unavailable, unknown),
        "PARTIAL".equals(state));
  }

  private static ProductOriginAvailability availability(
      ConnectionProduct product,
      List<ConnectionProductStatus> rows,
      InvestmentCoverageView investments) {
    if (product == ConnectionProduct.INVESTMENTS) {
      if (investments == null) {
        return ProductOriginAvailability.UNKNOWN;
      }
      return switch (investments.scope()) {
        case AVAILABLE ->
            investments.pendingResourceCount() > 0 || investments.unavailableResourceCount() > 0
                ? ProductOriginAvailability.PARTIAL
                : ProductOriginAvailability.AVAILABLE;
        case PENDING_AUTHORIZATION -> ProductOriginAvailability.PENDING_AUTHORIZATION;
        case NOT_SHARED -> ProductOriginAvailability.NOT_SHARED;
        case ERROR -> ProductOriginAvailability.ERROR;
        case UNKNOWN -> ProductOriginAvailability.UNKNOWN;
      };
    }
    return rows.stream()
        .filter(row -> row.getProduct() == product)
        .findFirst()
        .map(ConnectionProductStatus::getOriginAvailability)
        .orElse(ProductOriginAvailability.UNKNOWN);
  }

  private record Coverage(
      String state, int unknownProducts, ConnectionCoverageSummary summary, boolean partial) {

    boolean unknown() {
      return "UNKNOWN".equals(state) || "ERROR".equals(state);
    }
  }
}
