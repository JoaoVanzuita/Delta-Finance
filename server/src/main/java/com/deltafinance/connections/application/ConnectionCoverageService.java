package com.deltafinance.connections.application;

import com.deltafinance.integrations.domain.PluggyIntegration;
import com.deltafinance.integrations.infrastructure.PluggyAuthClient;
import com.deltafinance.integrations.infrastructure.PluggyDataClient;
import com.deltafinance.integrations.infrastructure.PluggyException;
import com.deltafinance.integrations.infrastructure.PluggyItemInvalidException;
import com.deltafinance.integrations.infrastructure.PluggyModels;
import com.deltafinance.integrations.infrastructure.PluggyRateLimitedException;
import com.deltafinance.integrations.infrastructure.PluggyUnauthorizedException;
import com.deltafinance.shared.sync.SyncCancelledException;
import org.springframework.stereotype.Service;

/**
 * Lê a lista de recursos do Item e produz um snapshot normalizado.
 *
 * <p>Falhas transitórias de recursos não interrompem a importação financeira. Rate limit,
 * cancelamento e autorização são propagados para o mecanismo de retry existente. Nenhum {@code
 * resourceId} ou payload bruto é persistido.
 */
@Service
public class ConnectionCoverageService {

  private final PluggyAuthClient authClient;
  private final PluggyDataClient dataClient;
  private final ConnectionCoverageNormalizer normalizer;

  public ConnectionCoverageService(
      PluggyAuthClient authClient,
      PluggyDataClient dataClient,
      ConnectionCoverageNormalizer normalizer) {
    this.authClient = authClient;
    this.dataClient = dataClient;
    this.normalizer = normalizer;
  }

  public ResourceCoverageCollection collect(
      PluggyIntegration integration, PluggyModels.PluggyItem item) {
    String itemId = item.externalId();
    try {
      PluggyModels.PluggyItemResourcePage page =
          dataClient.listItemResources(authClient.getApiKey(integration), itemId);
      return new ResourceCoverageCollection(
          normalizer.normalize(page, item.resourcesCollectedAt()), page, null);
    } catch (PluggyUnauthorizedException exception) {
      try {
        PluggyModels.PluggyItemResourcePage page =
            dataClient.listItemResources(authClient.refreshApiKey(integration), itemId);
        return new ResourceCoverageCollection(
            normalizer.normalize(page, item.resourcesCollectedAt()), page, null);
      } catch (PluggyUnauthorizedException retryFailure) {
        throw retryFailure;
      } catch (PluggyItemInvalidException unsupported) {
        return error(item, "RESOURCES_UNSUPPORTED");
      } catch (PluggyException failure) {
        return error(item, "RESOURCES_UNAVAILABLE");
      }
    } catch (SyncCancelledException | PluggyRateLimitedException exception) {
      throw exception;
    } catch (PluggyItemInvalidException unsupported) {
      return error(item, "RESOURCES_UNSUPPORTED");
    } catch (PluggyException exception) {
      return error(item, "RESOURCES_UNAVAILABLE");
    }
  }

  private ResourceCoverageCollection error(PluggyModels.PluggyItem item, String errorCode) {
    return new ResourceCoverageCollection(
        ResourceCoverageSnapshot.error(errorCode, item.resourcesCollectedAt(), false),
        null,
        errorCode);
  }
}
