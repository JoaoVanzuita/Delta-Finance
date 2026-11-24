package com.deltafinance.connections.application;

import com.deltafinance.connections.domain.ConnectionProduct;
import com.deltafinance.connections.domain.ConnectionProductStatus;
import com.deltafinance.connections.domain.ConnectionProductStatusRepository;
import com.deltafinance.connections.domain.ConnectionQualityAction;
import com.deltafinance.connections.domain.ConnectionQualityState;
import com.deltafinance.connections.domain.PluggyConnection;
import com.deltafinance.connections.domain.PluggyConnectionRepository;
import com.deltafinance.connections.domain.ProductImportStatus;
import com.deltafinance.connections.domain.ProductOriginAvailability;
import com.deltafinance.connections.domain.SyncJob;
import com.deltafinance.connections.domain.SyncJobRepository;
import com.deltafinance.connections.domain.SyncJobType;
import com.deltafinance.investments.application.InvestmentCoverageService;
import com.deltafinance.investments.application.InvestmentCoverageService.InvestmentCoverageView;
import com.deltafinance.investments.domain.ProviderInvestmentScope;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** Leitura local da qualidade/cobertura; nunca chama o provedor. */
@Service
public class ConnectionQualityService {

  private static final List<ConnectionQualityState> PRECEDENCE =
      List.of(
          ConnectionQualityState.ACTION_REQUIRED,
          ConnectionQualityState.TEMPORARY_ERROR,
          ConnectionQualityState.IMPORT_PENDING,
          ConnectionQualityState.PARTIAL,
          ConnectionQualityState.NO_DATA,
          ConnectionQualityState.UNKNOWN,
          ConnectionQualityState.POSSIBLY_OUTDATED,
          ConnectionQualityState.UPDATED);

  private final ConnectionQualityPolicy policy;
  private final ConnectionProductStatusRepository productRepository;
  private final InvestmentCoverageService investmentCoverageService;
  private final SyncJobRepository syncJobRepository;
  private final PluggyConnectionRepository connectionRepository;
  private final Clock clock;

  public ConnectionQualityService(
      ConnectionQualityPolicy policy,
      ConnectionProductStatusRepository productRepository,
      InvestmentCoverageService investmentCoverageService,
      SyncJobRepository syncJobRepository,
      PluggyConnectionRepository connectionRepository,
      Clock clock) {
    this.policy = policy;
    this.productRepository = productRepository;
    this.investmentCoverageService = investmentCoverageService;
    this.syncJobRepository = syncJobRepository;
    this.connectionRepository = connectionRepository;
    this.clock = clock;
  }

  /**
   * Leitura em lote restrita às conexões informadas (por exemplo, as que contribuem para o saldo
   * filtrado do Dashboard). Não amplia o recorte para outras conexões do usuário.
   */
  public Map<UUID, ConnectionQualitySummary> summariesFor(UUID userId, Set<UUID> connectionIds) {
    if (connectionIds == null || connectionIds.isEmpty()) {
      return Map.of();
    }
    List<PluggyConnection> connections =
        connectionRepository.findByUserIdOrderByCreatedAtAsc(userId).stream()
            .filter(connection -> connectionIds.contains(connection.getId()))
            .toList();
    return summaries(userId, connections);
  }

  public Map<UUID, ConnectionQualitySummary> summaries(
      UUID userId, List<PluggyConnection> connections) {
    if (connections.isEmpty()) {
      return Map.of();
    }
    List<UUID> ids = connections.stream().map(PluggyConnection::getId).toList();
    Map<UUID, List<ConnectionProductStatus>> rows = rowsByConnection(userId, ids);
    Map<UUID, InvestmentCoverageView> investments =
        investmentCoverageService.findByConnectionIds(userId, ids);
    Set<UUID> active = activeImportConnections(userId);
    Instant now = clock.now();
    Map<UUID, ConnectionQualitySummary> result = new LinkedHashMap<>();
    for (PluggyConnection connection : connections) {
      result.put(
          connection.getId(),
          policy.evaluate(
              connection,
              rows.getOrDefault(connection.getId(), List.of()),
              investments.get(connection.getId()),
              active.contains(connection.getId()),
              now));
    }
    return result;
  }

  public ConnectionQualityDetail detail(UUID userId, UUID connectionId) {
    PluggyConnection connection =
        connectionRepository
            .findByIdAndUserId(connectionId, userId)
            .orElseThrow(NotFoundException::new);
    List<ConnectionProductStatus> rows =
        productRepository.findByUserIdAndConnectionIdIn(userId, List.of(connectionId));
    InvestmentCoverageView investments =
        investmentCoverageService
            .findByConnectionIds(userId, List.of(connectionId))
            .get(connectionId);
    ConnectionQualitySummary summary =
        policy.evaluate(
            connection,
            rows,
            investments,
            activeImportConnections(userId).contains(connectionId),
            clock.now());
    return new ConnectionQualityDetail(summary, products(rows, investments));
  }

  public ConnectionOverallQuality overall(
      UUID userId,
      List<PluggyConnection> connections,
      Map<UUID, ConnectionQualitySummary> summaries) {
    return overall(summaries.values().stream().toList());
  }

  public ConnectionOverallQuality overall(List<ConnectionQualitySummary> summaries) {
    if (summaries.isEmpty()) {
      return new ConnectionOverallQuality(
          ConnectionQualityState.UNKNOWN.name(), "NO_CONNECTIONS", 0, 0, 0, 0, 0, 0, 0, 0, 0);
    }
    Map<ConnectionQualityState, Integer> counts = new LinkedHashMap<>();
    for (ConnectionQualitySummary summary : summaries) {
      counts.merge(ConnectionQualityState.valueOf(summary.state()), 1, Integer::sum);
    }
    ConnectionQualityState overall = ConnectionQualityState.UNKNOWN;
    for (ConnectionQualityState candidate : PRECEDENCE) {
      if (counts.getOrDefault(candidate, 0) > 0) {
        overall = candidate;
        break;
      }
    }
    ConnectionQualityState worst = overall;
    String reason =
        summaries.stream()
            .filter(summary -> summary.state().equals(worst.name()))
            .map(ConnectionQualitySummary::reasonCode)
            .findFirst()
            .orElse("UNKNOWN");
    return new ConnectionOverallQuality(
        overall.name(),
        reason,
        summaries.size(),
        counts.getOrDefault(ConnectionQualityState.UPDATED, 0),
        counts.getOrDefault(ConnectionQualityState.POSSIBLY_OUTDATED, 0),
        counts.getOrDefault(ConnectionQualityState.UNKNOWN, 0),
        counts.getOrDefault(ConnectionQualityState.IMPORT_PENDING, 0),
        counts.getOrDefault(ConnectionQualityState.PARTIAL, 0),
        counts.getOrDefault(ConnectionQualityState.TEMPORARY_ERROR, 0),
        counts.getOrDefault(ConnectionQualityState.ACTION_REQUIRED, 0),
        counts.getOrDefault(ConnectionQualityState.NO_DATA, 0));
  }

  private Map<UUID, List<ConnectionProductStatus>> rowsByConnection(
      UUID userId, List<UUID> connectionIds) {
    Map<UUID, List<ConnectionProductStatus>> result = new LinkedHashMap<>();
    for (ConnectionProductStatus row :
        productRepository.findByUserIdAndConnectionIdIn(userId, connectionIds)) {
      result.computeIfAbsent(row.getConnectionId(), ignored -> new ArrayList<>()).add(row);
    }
    return result;
  }

  private Set<UUID> activeImportConnections(UUID userId) {
    Set<UUID> active = new HashSet<>();
    for (SyncJob job : syncJobRepository.findActiveByUserId(userId)) {
      if (job.getConnectionId() != null
          && (job.getJobType() == SyncJobType.SYNC_CONNECTION
              || job.getJobType() == SyncJobType.RECONCILE)) {
        active.add(job.getConnectionId());
      }
    }
    return active;
  }

  private List<ConnectionProductQuality> products(
      List<ConnectionProductStatus> rows, InvestmentCoverageView investments) {
    Map<ConnectionProduct, ConnectionProductStatus> byProduct =
        ConnectionQualityRecorder.byProduct(rows);
    List<ConnectionProductQuality> products = new ArrayList<>();
    products.add(fromRow(ConnectionProduct.ACCOUNTS, byProduct.get(ConnectionProduct.ACCOUNTS)));
    products.add(
        fromRow(ConnectionProduct.CREDIT_CARDS, byProduct.get(ConnectionProduct.CREDIT_CARDS)));
    ConnectionProductStatus transactions = byProduct.get(ConnectionProduct.TRANSACTIONS);
    products.add(
        transactions == null
            ? new ConnectionProductQuality(
                ConnectionProduct.TRANSACTIONS.name(),
                ProductOriginAvailability.NOT_APPLICABLE.name(),
                ProductImportStatus.UNKNOWN.name(),
                0,
                0,
                0,
                0,
                null,
                null,
                null,
                "TRANSACTIONS_NOT_A_RESOURCE",
                ConnectionQualityAction.CHECK_AVAILABLE_DATA.name())
            : fromRow(ConnectionProduct.TRANSACTIONS, transactions));
    products.add(fromInvestment(investments));
    return products;
  }

  private static ConnectionProductQuality fromRow(
      ConnectionProduct product, ConnectionProductStatus row) {
    if (row == null) {
      return new ConnectionProductQuality(
          product.name(),
          ProductOriginAvailability.UNKNOWN.name(),
          ProductImportStatus.UNKNOWN.name(),
          0,
          0,
          0,
          0,
          null,
          null,
          null,
          "COVERAGE_UNKNOWN",
          ConnectionQualityAction.CHECK_AVAILABLE_DATA.name());
    }
    return new ConnectionProductQuality(
        product.name(),
        row.getOriginAvailability().name(),
        row.getImportStatus().name(),
        row.getResourceCount(),
        row.getAvailableResourceCount(),
        row.getPendingResourceCount(),
        row.getUnavailableResourceCount(),
        row.getObservedAt(),
        row.getCheckedAt(),
        row.getImportErrorCode(),
        productReason(row),
        productAction(row));
  }

  private static ConnectionProductQuality fromInvestment(InvestmentCoverageView view) {
    if (view == null) {
      return new ConnectionProductQuality(
          ConnectionProduct.INVESTMENTS.name(),
          ProductOriginAvailability.UNKNOWN.name(),
          ProductImportStatus.UNKNOWN.name(),
          0,
          0,
          0,
          0,
          null,
          null,
          null,
          "COVERAGE_UNKNOWN",
          ConnectionQualityAction.CHECK_AVAILABLE_DATA.name());
    }
    ProductOriginAvailability origin =
        switch (view.scope()) {
          case AVAILABLE ->
              view.pendingResourceCount() > 0 || view.unavailableResourceCount() > 0
                  ? ProductOriginAvailability.PARTIAL
                  : ProductOriginAvailability.AVAILABLE;
          case PENDING_AUTHORIZATION -> ProductOriginAvailability.PENDING_AUTHORIZATION;
          case NOT_SHARED -> ProductOriginAvailability.NOT_SHARED;
          case ERROR -> ProductOriginAvailability.ERROR;
          case UNKNOWN -> ProductOriginAvailability.UNKNOWN;
        };
    ProductImportStatus importStatus =
        switch (view.scope()) {
          case AVAILABLE -> ProductImportStatus.IMPORTED;
          case PENDING_AUTHORIZATION -> ProductImportStatus.PENDING;
          case NOT_SHARED -> ProductImportStatus.NOT_STARTED;
          case ERROR -> ProductImportStatus.FAILED;
          case UNKNOWN -> ProductImportStatus.UNKNOWN;
        };
    String reason =
        switch (view.scope()) {
          case PENDING_AUTHORIZATION -> "COVERAGE_PENDING_AUTHORIZATION";
          case NOT_SHARED -> "PRODUCT_NOT_SHARED";
          case ERROR -> "COVERAGE_ERROR";
          case UNKNOWN -> "COVERAGE_UNKNOWN";
          case AVAILABLE -> "PRODUCT_OK";
        };
    String action =
        view.scope() == ProviderInvestmentScope.PENDING_AUTHORIZATION
            ? ConnectionQualityAction.AUTHORIZE_AT_BANK.name()
            : view.scope() == ProviderInvestmentScope.AVAILABLE
                ? ConnectionQualityAction.NONE.name()
                : ConnectionQualityAction.CHECK_AVAILABLE_DATA.name();
    return new ConnectionProductQuality(
        ConnectionProduct.INVESTMENTS.name(),
        origin.name(),
        importStatus.name(),
        view.resourceCount(),
        view.availableResourceCount(),
        view.pendingResourceCount(),
        view.unavailableResourceCount(),
        view.resourcesCollectedAt(),
        view.lastSyncedAt(),
        view.errorCode(),
        reason,
        action);
  }

  private static String productReason(ConnectionProductStatus row) {
    if (row.getOriginAvailability() == ProductOriginAvailability.PENDING_AUTHORIZATION) {
      return "COVERAGE_PENDING_AUTHORIZATION";
    }
    if (row.getOriginAvailability() == ProductOriginAvailability.ERROR) {
      return "COVERAGE_ERROR";
    }
    if (row.getOriginAvailability() == ProductOriginAvailability.UNKNOWN) {
      return "COVERAGE_UNKNOWN";
    }
    if (row.getOriginAvailability() == ProductOriginAvailability.NOT_SHARED) {
      return "PRODUCT_NOT_SHARED";
    }
    if (row.getImportStatus() == ProductImportStatus.FAILED) {
      return "IMPORT_FAILED";
    }
    if (row.getImportStatus() == ProductImportStatus.PARTIAL) {
      return "IMPORT_PARTIAL";
    }
    return row.getProduct() == ConnectionProduct.TRANSACTIONS
        ? "TRANSACTIONS_NOT_A_RESOURCE"
        : "PRODUCT_OK";
  }

  private static String productAction(ConnectionProductStatus row) {
    if (row.getOriginAvailability() == ProductOriginAvailability.PENDING_AUTHORIZATION) {
      return ConnectionQualityAction.AUTHORIZE_AT_BANK.name();
    }
    if (row.getOriginAvailability() == ProductOriginAvailability.UNKNOWN
        || row.getOriginAvailability() == ProductOriginAvailability.ERROR
        || row.getImportStatus() == ProductImportStatus.FAILED
        || row.getImportStatus() == ProductImportStatus.PARTIAL) {
      return ConnectionQualityAction.CHECK_AVAILABLE_DATA.name();
    }
    return ConnectionQualityAction.NONE.name();
  }
}
