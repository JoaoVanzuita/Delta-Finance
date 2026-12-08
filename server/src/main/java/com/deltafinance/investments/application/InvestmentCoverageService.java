package com.deltafinance.investments.application;

import com.deltafinance.investments.domain.ProviderInvestmentScope;
import com.deltafinance.investments.domain.ProviderInvestmentSync;
import com.deltafinance.investments.domain.ProviderInvestmentSyncRepository;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Leitura em lote da cobertura de investimentos, sem expor a entidade ao módulo connections. */
@Service
public class InvestmentCoverageService {

  private final ProviderInvestmentSyncRepository repository;

  public InvestmentCoverageService(ProviderInvestmentSyncRepository repository) {
    this.repository = repository;
  }

  public Map<UUID, InvestmentCoverageView> findByConnectionIds(
      UUID userId, Collection<UUID> connectionIds) {
    if (connectionIds == null || connectionIds.isEmpty()) {
      return Map.of();
    }
    Map<UUID, InvestmentCoverageView> views = new HashMap<>();
    for (ProviderInvestmentSync sync :
        repository.findByUserIdAndConnectionIdIn(userId, connectionIds)) {
      views.put(sync.getConnectionId(), InvestmentCoverageView.from(sync));
    }
    return views;
  }

  /** Cobertura de todas as conexões do titular, para a sugestão de perímetro. */
  public Map<UUID, InvestmentCoverageView> findByUserId(UUID userId) {
    Map<UUID, InvestmentCoverageView> views = new HashMap<>();
    for (ProviderInvestmentSync sync : repository.findByUserIdOrderByLastSyncedAtDesc(userId)) {
      views.put(sync.getConnectionId(), InvestmentCoverageView.from(sync));
    }
    return views;
  }

  /** Remove a cobertura do consentimento anterior após a troca de itemId. */
  @Transactional
  public void resetForItemChange(UUID userId, UUID connectionId) {
    repository.deleteByUserIdAndConnectionId(userId, connectionId);
  }

  public record InvestmentCoverageView(
      UUID connectionId,
      ProviderInvestmentScope scope,
      int resourceCount,
      int availableResourceCount,
      int pendingResourceCount,
      int unavailableResourceCount,
      Instant resourcesCollectedAt,
      Instant lastSyncedAt,
      String errorCode) {

    static InvestmentCoverageView from(ProviderInvestmentSync sync) {
      return new InvestmentCoverageView(
          sync.getConnectionId(),
          sync.getScope(),
          sync.getResourceCount(),
          sync.getAvailableResourceCount(),
          sync.getPendingResourceCount(),
          sync.getUnavailableResourceCount(),
          sync.getResourcesCollectedAt(),
          sync.getLastSyncedAt(),
          sync.getErrorCode());
    }
  }
}
