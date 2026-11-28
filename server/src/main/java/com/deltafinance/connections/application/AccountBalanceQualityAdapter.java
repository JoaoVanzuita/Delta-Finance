package com.deltafinance.connections.application;

import com.deltafinance.accounts.application.AccountBalanceQualityPort;
import com.deltafinance.accounts.application.AccountBalanceQualityView;
import com.deltafinance.connections.config.ConnectionQualityProperties;
import com.deltafinance.connections.domain.ConnectionProduct;
import com.deltafinance.connections.domain.ConnectionProductStatus;
import com.deltafinance.connections.domain.ConnectionProductStatusRepository;
import com.deltafinance.connections.domain.ProductImportStatus;
import com.deltafinance.connections.domain.ProductOriginAvailability;
import com.deltafinance.shared.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Traduz a qualidade das conexões para a cobertura/frescor de cada conta importada.
 *
 * <p>A cobertura do saldo é a do produto {@code ACCOUNTS}, não o resumo de todos os produtos da
 * conexão. Um cartão ou investimento parcial não torna o saldo bancário parcial. O frescor segue a
 * última sincronização com o provedor; falha de consulta, autorização pendente ou importação em
 * andamento deixam a posição conhecida como possivelmente desatualizada, nunca como atual.
 */
@Component
public class AccountBalanceQualityAdapter implements AccountBalanceQualityPort {

  private final ConnectionQualityService qualityService;
  private final ConnectionProductStatusRepository productRepository;
  private final ConnectionQualityProperties properties;
  private final Clock clock;

  public AccountBalanceQualityAdapter(
      ConnectionQualityService qualityService,
      ConnectionProductStatusRepository productRepository,
      ConnectionQualityProperties properties,
      Clock clock) {
    this.qualityService = qualityService;
    this.productRepository = productRepository;
    this.properties = properties;
    this.clock = clock;
  }

  @Override
  public Map<UUID, AccountBalanceQualityView> byConnection(UUID userId, Set<UUID> connectionIds) {
    Map<UUID, AccountBalanceQualityView> result = new LinkedHashMap<>();
    Map<UUID, ConnectionQualitySummary> summaries =
        qualityService.summariesFor(userId, connectionIds);
    Map<UUID, ConnectionProductStatus> accountsByConnection = accountsRows(userId, connectionIds);
    summaries.forEach(
        (connectionId, summary) ->
            result.put(connectionId, toView(summary, accountsByConnection.get(connectionId))));
    return result;
  }

  private Map<UUID, ConnectionProductStatus> accountsRows(UUID userId, Set<UUID> connectionIds) {
    Map<UUID, ConnectionProductStatus> result = new LinkedHashMap<>();
    if (connectionIds == null || connectionIds.isEmpty()) {
      return result;
    }
    List<ConnectionProductStatus> rows =
        productRepository.findByUserIdAndConnectionIdIn(userId, connectionIds);
    for (ConnectionProductStatus row : rows) {
      if (row.getProduct() == ConnectionProduct.ACCOUNTS) {
        result.put(row.getConnectionId(), row);
      }
    }
    return result;
  }

  private AccountBalanceQualityView toView(
      ConnectionQualitySummary summary, ConnectionProductStatus accounts) {
    String freshness = freshness(summary);
    return new AccountBalanceQualityView(
        coverage(accounts, summary), freshness, freshnessReason(freshness, summary));
  }

  /** Cobertura declarada para o produto de contas; sem linha, usa o resumo da conexão. */
  private static String coverage(
      ConnectionProductStatus accounts, ConnectionQualitySummary summary) {
    if (accounts == null) {
      return summary.coverageState() == null || summary.coverageState().isBlank()
          ? "UNKNOWN"
          : summary.coverageState();
    }
    if (accounts.getImportStatus() == ProductImportStatus.FAILED) {
      return "ERROR";
    }
    if (accounts.getImportStatus() == ProductImportStatus.PARTIAL) {
      return "PARTIAL";
    }
    ProductOriginAvailability availability = accounts.getOriginAvailability();
    if (availability == null) {
      return "UNKNOWN";
    }
    return switch (availability) {
      case AVAILABLE -> "COMPLETE";
      case PARTIAL, PENDING_AUTHORIZATION -> "PARTIAL";
      case ERROR -> "ERROR";
      default -> "UNKNOWN";
    };
  }

  /**
   * Frescor da posição de saldo.
   *
   * <p>Não usa o estado geral da conexão: um cartão pendente de autorização não torna o saldo
   * bancário desatualizado. A posição é atual quando a última importação concluída é conhecida, não
   * houve tentativa posterior falha e a informação da origem está dentro da cadência do provedor.
   */
  private String freshness(ConnectionQualitySummary summary) {
    Instant completedAt = summary.lastImportCompletedAt();
    if (completedAt == null) {
      return "UNKNOWN";
    }
    if (summary.lastImportAttemptAt() != null
        && summary.lastImportAttemptAt().isAfter(completedAt)) {
      return "POSSIBLY_OUTDATED";
    }
    Instant providerUpdated = summary.providerLastUpdatedAt();
    if (providerUpdated != null
        && providerUpdated.isBefore(clock.now().minus(properties.getProviderCadence()))) {
      return "POSSIBLY_OUTDATED";
    }
    return "CURRENT";
  }

  private static String freshnessReason(String freshness, ConnectionQualitySummary summary) {
    if ("CURRENT".equals(freshness)) {
      return null;
    }
    if (summary.lastImportErrorCode() != null && !summary.lastImportErrorCode().isBlank()) {
      return summary.lastImportErrorCode();
    }
    if (summary.lastImportAttemptAt() != null
        && summary.lastImportCompletedAt() != null
        && summary.lastImportAttemptAt().isAfter(summary.lastImportCompletedAt())) {
      return summary.lastImportAttemptStatus();
    }
    if (summary.providerLastUpdatedAt() != null) {
      return "PROVIDER_SYNC_OUTDATED";
    }
    return "COVERAGE_UNKNOWN";
  }
}
