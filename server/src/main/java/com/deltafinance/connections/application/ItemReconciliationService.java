package com.deltafinance.connections.application;

import com.deltafinance.accounts.application.AccountImportResult;
import com.deltafinance.accounts.application.AccountImportService;
import com.deltafinance.connections.domain.ConnectionStatus;
import com.deltafinance.connections.domain.PluggyConnection;
import com.deltafinance.connections.domain.PluggyConnectionRepository;
import com.deltafinance.connections.domain.ProductImportStatus;
import com.deltafinance.connections.domain.SyncRun;
import com.deltafinance.connections.domain.SyncRunRepository;
import com.deltafinance.connections.domain.SyncRunStatus;
import com.deltafinance.integrations.application.IntegrationService;
import com.deltafinance.integrations.domain.PluggyIntegration;
import com.deltafinance.integrations.infrastructure.PluggyAuthClient;
import com.deltafinance.integrations.infrastructure.PluggyDataClient;
import com.deltafinance.integrations.infrastructure.PluggyException;
import com.deltafinance.integrations.infrastructure.PluggyModels;
import com.deltafinance.integrations.infrastructure.PluggyUnauthorizedException;
import com.deltafinance.investments.application.InvestmentImportService;
import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.IndexHmacService;
import com.deltafinance.shared.errors.ConflictException;
import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.sync.SyncCancelledException;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.application.ImportStats;
import com.deltafinance.transactions.application.ReconciliationAutomationPort;
import com.deltafinance.transactions.application.TransactionImportService;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Reconcilia a troca de itemId sem perder histórico.
 *
 * <p>O registro local da conexão (e portanto contas, transações e histórico de identidade) nunca
 * muda de ID. Apenas o itemId cifrado/HMAC é substituído, após validação no provedor, e a
 * importação idempotente confirma que os dados já conhecidos não são duplicados.
 */
@Service
public class ItemReconciliationService {

  private static final String CONNECTION_TABLE = "pluggy_connection";
  private static final String ITEM_ID_COLUMN = "external_item_id";

  private final PluggyConnectionRepository connectionRepository;
  private final IntegrationService integrationService;
  private final PluggyAuthClient authClient;
  private final PluggyDataClient dataClient;
  private final AccountImportService accountImportService;
  private final TransactionImportService transactionImportService;
  private final InvestmentImportService investmentImportService;
  private final CryptoService cryptoService;
  private final IndexHmacService hmacService;
  private final AuditService auditService;
  private final SyncRunRepository syncRunRepository;
  private final SyncStateService stateService;
  private final ReconciliationAutomationPort reconciliationAutomation;
  private final ConnectionCoverageService coverageService;
  private final ConnectionQualityRecorder qualityRecorder;
  private final com.deltafinance.investments.application.InvestmentCoverageService
      investmentCoverage;
  private final Clock clock;

  public ItemReconciliationService(
      PluggyConnectionRepository connectionRepository,
      IntegrationService integrationService,
      PluggyAuthClient authClient,
      PluggyDataClient dataClient,
      AccountImportService accountImportService,
      TransactionImportService transactionImportService,
      InvestmentImportService investmentImportService,
      CryptoService cryptoService,
      IndexHmacService hmacService,
      AuditService auditService,
      SyncRunRepository syncRunRepository,
      SyncStateService stateService,
      ReconciliationAutomationPort reconciliationAutomation,
      ConnectionCoverageService coverageService,
      ConnectionQualityRecorder qualityRecorder,
      com.deltafinance.investments.application.InvestmentCoverageService investmentCoverage,
      Clock clock) {
    this.connectionRepository = connectionRepository;
    this.integrationService = integrationService;
    this.authClient = authClient;
    this.dataClient = dataClient;
    this.accountImportService = accountImportService;
    this.transactionImportService = transactionImportService;
    this.investmentImportService = investmentImportService;
    this.cryptoService = cryptoService;
    this.hmacService = hmacService;
    this.auditService = auditService;
    this.syncRunRepository = syncRunRepository;
    this.stateService = stateService;
    this.reconciliationAutomation = reconciliationAutomation;
    this.coverageService = coverageService;
    this.qualityRecorder = qualityRecorder;
    this.investmentCoverage = investmentCoverage;
    this.clock = clock;
  }

  /** Valida o novo item, atualiza o mesmo registro local e reimporta sem duplicar. */
  public PluggyConnection reconcile(UUID userId, UUID connectionId, String newItemId) {
    if (newItemId == null || newItemId.isBlank()) {
      throw new com.deltafinance.shared.errors.ValidationException(
          "itemId", "Informe o itemId da conexão.");
    }
    String normalizedItemId = newItemId.trim();
    PluggyConnection connection =
        connectionRepository
            .findByIdAndUserId(connectionId, userId)
            .orElseThrow(NotFoundException::new);
    UUID localConnectionId = connection.getId();
    PluggyIntegration integration = integrationService.requireIntegration(userId);

    byte[] newHash = hmacService.externalIdHash("pluggy", normalizedItemId);
    boolean changed = !hmacService.matches(connection.getExternalItemIdHash(), newHash);
    if (changed) {
      connectionRepository
          .findByIntegrationIdAndExternalItemIdHash(integration.getId(), newHash)
          .filter(other -> !other.getId().equals(localConnectionId))
          .ifPresent(
              other -> {
                throw new ConflictException(
                    ErrorCode.ITEM_ALREADY_CONNECTED, "Este item já está conectado.");
              });
    }

    // Valida antes de alterar qualquer campo persistido.
    PluggyModels.PluggyItem item = fetchItem(integration, normalizedItemId);
    Instant startedAt = clock.now();
    SyncRun run =
        new SyncRun(userId, integration.getId(), connection.getId(), startedAt, "item-reconcile");
    byte[] itemEnc =
        cryptoService.encrypt(
            normalizedItemId,
            new CryptoContext(userId, CONNECTION_TABLE, ITEM_ID_COLUMN, connection.getId()));
    byte[] institutionEnc =
        item.institutionName() == null || item.institutionName().isBlank()
            ? null
            : cryptoService.encrypt(
                item.institutionName(),
                new CryptoContext(
                    userId, CONNECTION_TABLE, "institution_name", connection.getId()));
    if (changed) {
      qualityRecorder.clearProviderFactsForItemChange(userId, connection.getId());
      investmentCoverage.resetForItemChange(userId, connection.getId());
      connection.clearProviderFactsForItemChange();
    }
    connection.updateItemId(itemEnc, newHash, institutionEnc);
    connection.updateProviderMetadata(
        institutionEnc,
        item.consentExpiresAt(),
        item.consentExpiresAtPresent(),
        item.nextAutoSyncAt(),
        item.nextAutoSyncAtPresent());
    qualityRecorder.observeItem(connection, item, startedAt);

    SyncStateService.SyncFailure itemFailure = stateService.fromItem(item, startedAt);
    if (itemFailure != null) {
      stateService.apply(integration, connection, itemFailure, startedAt);
      qualityRecorder.recordImportOutcome(
          connection,
          ConnectionImportOutcome.notAttempted(),
          startedAt,
          itemFailure.runStatus(),
          itemFailure.errorCode());
      connection = connectionRepository.save(connection);
      integrationService.save(integration);
      finishRun(run, itemFailure.runStatus(), 0, 0, 0, 0, 0, itemFailure.errorCode());
      auditService.record(
          userId,
          AuditEventType.ITEM_ID_CHANGED,
          "pluggy_connection",
          connection.getId(),
          Map.of("changed", changed));
      return connection;
    }

    try {
      ResourceCoverageCollection coverage = coverageService.collect(integration, item);
      qualityRecorder.recordCoverage(connection, coverage.snapshot(), clock.now());
      connection = connectionRepository.save(connection);
      AccountImportResult accountImport =
          accountImportService.importAccounts(integration, connection.getId(), normalizedItemId);
      boolean billsReadFailed = accountImport.billsReadFailed();
      ImportStats investmentStats = ImportStats.empty();
      boolean investmentFailed = false;
      try {
        investmentStats =
            investmentImportService.importInvestments(
                integration, connection.getId(), item, coverage.page(), coverage.errorCode());
      } catch (SyncCancelledException exception) {
        throw exception;
      } catch (RuntimeException exception) {
        investmentFailed = true;
      }
      ImportStats stats =
          transactionImportService.importInitial(integration, connection.getId(), true);
      Instant finishedAt = clock.now();
      connection.recordSync(finishedAt, ConnectionStatus.SYNCED);
      connection = connectionRepository.save(connection);
      integration.markActive();
      integration.recordSyncSuccess(finishedAt);
      integrationService.save(integration);
      try {
        reconciliationAutomation.afterFinancialChange(userId);
      } catch (RuntimeException ignored) {
        // A reconexão continua válida mesmo se a geração de sugestões falhar.
      }
      boolean hasRead = stats.read() > 0 || investmentStats.read() > 0;
      boolean hasFailure = stats.failed() > 0 || investmentFailed || billsReadFailed;
      SyncRunStatus status =
          !hasRead
              ? (hasFailure ? SyncRunStatus.PARTIAL : SyncRunStatus.EMPTY)
              : hasFailure ? SyncRunStatus.PARTIAL : SyncRunStatus.SUCCESS;
      String errorCode =
          stats.failed() > 0
              ? "IMPORT_MISSING_FIELDS"
              : investmentFailed
                  ? "INVESTMENT_IMPORT_FAILED"
                  : billsReadFailed ? "BILL_READ_FAILED" : null;
      qualityRecorder.recordImportOutcome(
          connection,
          new ConnectionImportOutcome(
              ProductImportStatus.IMPORTED,
              billsReadFailed ? ProductImportStatus.PARTIAL : ProductImportStatus.IMPORTED,
              transactionImportStatus(stats),
              investmentFailed ? ProductImportStatus.FAILED : ProductImportStatus.IMPORTED),
          finishedAt,
          status,
          errorCode);
      connection = connectionRepository.save(connection);
      finishRun(
          run,
          status,
          stats.read(),
          stats.created(),
          stats.updated(),
          stats.skipped(),
          stats.failed(),
          errorCode);
    } catch (PluggyException exception) {
      SyncStateService.SyncFailure failure = stateService.fromException(exception);
      stateService.apply(integration, connection, failure, clock.now());
      qualityRecorder.recordImportOutcome(
          connection,
          ConnectionImportOutcome.notAttempted(),
          clock.now(),
          failure.runStatus(),
          failure.errorCode());
      connection = connectionRepository.save(connection);
      integrationService.save(integration);
      finishRun(run, failure.runStatus(), 0, 0, 0, 0, 0, failure.errorCode());
      throw exception;
    }

    auditService.record(
        userId,
        AuditEventType.ITEM_ID_CHANGED,
        "pluggy_connection",
        connection.getId(),
        Map.of("changed", changed));
    return connection;
  }

  private void finishRun(
      SyncRun run,
      SyncRunStatus status,
      int read,
      int created,
      int updated,
      int skipped,
      int failed,
      String errorCode) {
    run.finish(status, read, created, updated, skipped, failed, errorCode, clock.now());
    syncRunRepository.save(run);
  }

  private static ProductImportStatus transactionImportStatus(ImportStats stats) {
    if (stats.failed() > 0) {
      return stats.read() == 0 ? ProductImportStatus.FAILED : ProductImportStatus.PARTIAL;
    }
    return stats.read() == 0 ? ProductImportStatus.EMPTY : ProductImportStatus.IMPORTED;
  }

  private PluggyModels.PluggyItem fetchItem(PluggyIntegration integration, String itemId) {
    String apiKey = authClient.getApiKey(integration);
    try {
      return dataClient.getItem(apiKey, itemId);
    } catch (PluggyUnauthorizedException exception) {
      apiKey = authClient.refreshApiKey(integration);
      return dataClient.getItem(apiKey, itemId);
    }
  }
}
