package com.deltafinance.connections.application;

import com.deltafinance.accounts.application.AccountImportResult;
import com.deltafinance.accounts.application.AccountImportService;
import com.deltafinance.accounts.application.AccountQueryService;
import com.deltafinance.accounts.application.ImportedDataDiscardedEvent;
import com.deltafinance.accounts.domain.ReservedBalanceTreatment;
import com.deltafinance.connections.domain.ConnectionStatus;
import com.deltafinance.connections.domain.PluggyConnection;
import com.deltafinance.connections.domain.PluggyConnectionRepository;
import com.deltafinance.connections.domain.ProductImportStatus;
import com.deltafinance.connections.domain.SyncJobType;
import com.deltafinance.connections.domain.SyncRun;
import com.deltafinance.connections.domain.SyncRunRepository;
import com.deltafinance.connections.domain.SyncRunStatus;
import com.deltafinance.integrations.application.IntegrationService;
import com.deltafinance.integrations.domain.PluggyIntegration;
import com.deltafinance.integrations.infrastructure.PluggyAuthClient;
import com.deltafinance.integrations.infrastructure.PluggyDataClient;
import com.deltafinance.integrations.infrastructure.PluggyException;
import com.deltafinance.integrations.infrastructure.PluggyModels;
import com.deltafinance.integrations.infrastructure.PluggyProperties;
import com.deltafinance.integrations.infrastructure.PluggyUnauthorizedException;
import com.deltafinance.investments.application.InvestmentImportService;
import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.crypto.IndexHmacService;
import com.deltafinance.shared.errors.ConflictException;
import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.sync.SyncCancelledException;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.application.ImportStats;
import com.deltafinance.transactions.application.ReconciliationAutomationPort;
import com.deltafinance.transactions.application.TransactionImportService;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cadastro e manutenção de conexões (itemIds).
 *
 * <p>Cada item é validado no provedor antes de ser salvo. O ID local é estável; o itemId pode ser
 * atualizado sem trocar o vínculo de contas/transações. Remover uma conexão interrompe novas
 * sincronizações e preserva o histórico.
 */
@Service
public class ConnectionService {

  private static final String CONNECTION_TABLE = "pluggy_connection";
  private static final String ITEM_ID_COLUMN = "external_item_id";

  private final PluggyConnectionRepository connectionRepository;
  private final IntegrationService integrationService;
  private final PluggyAuthClient authClient;
  private final PluggyDataClient dataClient;
  private final PluggyProperties properties;
  private final AccountImportService accountImportService;
  private final TransactionImportService transactionImportService;
  private final InvestmentImportService investmentImportService;
  private final AccountQueryService accountQueryService;
  private final CryptoService cryptoService;
  private final EncryptedValueReader encryptedValueReader;
  private final IndexHmacService hmacService;
  private final AuditService auditService;
  private final ItemReconciliationService itemReconciliationService;
  private final SyncJobService syncJobService;
  private final SyncRunRepository syncRunRepository;
  private final SyncStateService stateService;
  private final ReconciliationAutomationPort reconciliationAutomation;
  private final ConnectionQualityService qualityService;
  private final ConnectionCoverageService coverageService;
  private final ConnectionQualityRecorder qualityRecorder;
  private final JdbcTemplate jdbcTemplate;
  private final Clock clock;
  private final ApplicationEventPublisher eventPublisher;

  public ConnectionService(
      PluggyConnectionRepository connectionRepository,
      IntegrationService integrationService,
      PluggyAuthClient authClient,
      PluggyDataClient dataClient,
      PluggyProperties properties,
      AccountImportService accountImportService,
      TransactionImportService transactionImportService,
      InvestmentImportService investmentImportService,
      AccountQueryService accountQueryService,
      CryptoService cryptoService,
      EncryptedValueReader encryptedValueReader,
      IndexHmacService hmacService,
      AuditService auditService,
      ItemReconciliationService itemReconciliationService,
      SyncJobService syncJobService,
      SyncRunRepository syncRunRepository,
      SyncStateService stateService,
      ReconciliationAutomationPort reconciliationAutomation,
      ConnectionQualityService qualityService,
      ConnectionCoverageService coverageService,
      ConnectionQualityRecorder qualityRecorder,
      JdbcTemplate jdbcTemplate,
      Clock clock,
      ApplicationEventPublisher eventPublisher) {
    this.eventPublisher = eventPublisher;
    this.connectionRepository = connectionRepository;
    this.integrationService = integrationService;
    this.authClient = authClient;
    this.dataClient = dataClient;
    this.properties = properties;
    this.accountImportService = accountImportService;
    this.transactionImportService = transactionImportService;
    this.investmentImportService = investmentImportService;
    this.accountQueryService = accountQueryService;
    this.cryptoService = cryptoService;
    this.encryptedValueReader = encryptedValueReader;
    this.hmacService = hmacService;
    this.auditService = auditService;
    this.itemReconciliationService = itemReconciliationService;
    this.syncJobService = syncJobService;
    this.syncRunRepository = syncRunRepository;
    this.stateService = stateService;
    this.reconciliationAutomation = reconciliationAutomation;
    this.qualityService = qualityService;
    this.coverageService = coverageService;
    this.qualityRecorder = qualityRecorder;
    this.jdbcTemplate = jdbcTemplate;
    this.clock = clock;
  }

  public List<ConnectionView> list(UUID userId) {
    List<PluggyConnection> connections =
        connectionRepository.findByUserIdOrderByCreatedAtAsc(userId);
    java.util.Map<UUID, ConnectionQualitySummary> quality =
        qualityService.summaries(userId, connections);
    return connections.stream()
        .map(connection -> toView(connection, quality.get(connection.getId())))
        .toList();
  }

  public ConnectionView add(UUID userId, String itemId) {
    return add(userId, itemId, false);
  }

  /**
   * Cadastra uma conexão.
   *
   * <p>Com {@code enqueueInitialImport=true} a conexão é validada e persistida, a importação
   * inicial é enfileirada como {@code SYNC_CONNECTION} na fila durável existente e a resposta não
   * executa a leitura de contas/investimentos/transações. O caminho padrão continua síncrono.
   */
  public ConnectionView add(UUID userId, String itemId, boolean enqueueInitialImport) {
    String normalizedItemId = requireItemId(itemId);
    PluggyIntegration integration = integrationService.requireIntegration(userId);
    if (!integration.hasCredentials()) {
      throw new ConflictException(
          ErrorCode.INTEGRATION_INCOMPLETE, "Salve as credenciais da integração primeiro.");
    }

    byte[] itemHash = hmacService.externalIdHash("pluggy", normalizedItemId);
    if (connectionRepository
        .findByIntegrationIdAndExternalItemIdHash(integration.getId(), itemHash)
        .isPresent()) {
      throw new ConflictException(ErrorCode.ITEM_ALREADY_CONNECTED, "Este item já está conectado.");
    }
    long current =
        connectionRepository.countByIntegrationIdAndStatusNot(
            integration.getId(), ConnectionStatus.ITEM_UNAVAILABLE);
    if (current >= properties.getConnectionLimit()) {
      throw new ConflictException(
          ErrorCode.CONNECTION_LIMIT_REACHED,
          "Limite de "
              + properties.getConnectionLimit()
              + " conexões da modalidade Meu Pluggy atingido (verificado em "
              + properties.getConnectionLimitCheckedAt()
              + ").");
    }

    PluggyModels.PluggyItem item = fetchItem(integration, normalizedItemId);
    Instant startedAt = clock.now();
    PluggyConnection connection = new PluggyConnection(userId, integration.getId());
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
    connection.activate(
        itemEnc, itemHash, institutionEnc, item.consentExpiresAt(), item.nextAutoSyncAt());
    qualityRecorder.observeItem(connection, item, startedAt);
    connection = connectionRepository.save(connection);
    SyncRun run =
        new SyncRun(userId, integration.getId(), connection.getId(), startedAt, "connection-add");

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
          userId, AuditEventType.CONNECTION_ADDED, "pluggy_connection", connection.getId());
      return toView(connection);
    }

    if (enqueueInitialImport) {
      // A importação inicial roda no worker existente. A cobertura é coletada pelo worker; o
      // cadastro não bloqueia a navegação e não cria SyncRun de importação.
      integration.markActive();
      integrationService.save(integration);
      try {
        syncJobService.enqueueConnection(
            userId, connection.getId(), SyncJobType.SYNC_CONNECTION, null);
      } catch (RuntimeException enqueueFailure) {
        // Sem job não pode existir conexão "pronta": desfaz o cadastro para não deixar órfã.
        connectionRepository.delete(connection);
        throw enqueueFailure;
      }
      auditService.record(
          userId, AuditEventType.CONNECTION_ADDED, "pluggy_connection", connection.getId());
      return toView(connection);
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
      ImportStats stats = transactionImportService.importInitial(integration, connection.getId());
      Instant finishedAt = clock.now();
      connection.recordSync(finishedAt, ConnectionStatus.SYNCED);
      connection = connectionRepository.save(connection);
      integration.markActive();
      integration.recordSyncSuccess(finishedAt);
      integrationService.save(integration);
      try {
        reconciliationAutomation.afterFinancialChange(userId);
      } catch (RuntimeException ignored) {
        // A importação continua válida mesmo se a geração de sugestões falhar.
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
        userId, AuditEventType.CONNECTION_ADDED, "pluggy_connection", connection.getId());
    return toView(connection);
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

  public ConnectionView updateItemId(UUID userId, UUID connectionId, String itemId) {
    PluggyConnection connection = itemReconciliationService.reconcile(userId, connectionId, itemId);
    return toView(connection);
  }

  public ConnectionView renameDisplayName(UUID userId, UUID connectionId, String displayName) {
    PluggyConnection connection = requireConnection(userId, connectionId);
    String normalized = requireDisplayName(displayName);
    connection.renameDisplayName(
        cryptoService.encrypt(
            normalized,
            new CryptoContext(userId, CONNECTION_TABLE, "display_name", connection.getId())));
    connectionRepository.save(connection);
    auditService.record(
        userId, AuditEventType.CONNECTION_RENAMED, CONNECTION_TABLE, connection.getId());
    return toView(connection);
  }

  public ConnectionView resetDisplayName(UUID userId, UUID connectionId) {
    PluggyConnection connection = requireConnection(userId, connectionId);
    connection.clearDisplayName();
    connectionRepository.save(connection);
    auditService.record(
        userId, AuditEventType.CONNECTION_NAME_RESET, CONNECTION_TABLE, connection.getId());
    return toView(connection);
  }

  public ConnectionView updateReservedBalanceTreatment(
      UUID userId, UUID connectionId, String treatmentValue) {
    PluggyConnection connection = requireConnection(userId, connectionId);
    ReservedBalanceTreatment treatment = parseReservedBalanceTreatment(treatmentValue);
    connection.updateReservedBalanceTreatment(treatment);
    connectionRepository.save(connection);
    auditService.record(
        userId,
        AuditEventType.CONNECTION_RESERVED_BALANCE_TREATMENT_UPDATED,
        CONNECTION_TABLE,
        connection.getId(),
        java.util.Map.of("treatment", treatment.name()));
    return toView(connection);
  }

  private static ReservedBalanceTreatment parseReservedBalanceTreatment(String value) {
    if (value == null || value.isBlank()) {
      throw new ValidationException("treatment", "Informe o tratamento do saldo reservado.");
    }
    try {
      return ReservedBalanceTreatment.valueOf(value.strip().toUpperCase(Locale.ROOT));
    } catch (IllegalArgumentException exception) {
      throw new ValidationException(
          "treatment", "Tratamento inválido. Use UNKNOWN, INCLUDED_IN_BALANCE ou SEPARATE_ASSET.");
    }
  }

  private PluggyConnection requireConnection(UUID userId, UUID connectionId) {
    return connectionRepository
        .findByIdAndUserId(connectionId, userId)
        .orElseThrow(NotFoundException::new);
  }

  /**
   * Remove uma conexão. Por padrão preserva contas, transações e histórico operacional; com {@code
   * deleteHistory} apaga os dados financeiros vinculados e os registros operacionais da conexão.
   */
  @Transactional
  public void remove(UUID userId, UUID connectionId, boolean deleteHistory) {
    PluggyConnection connection =
        connectionRepository
            .findByIdAndUserId(connectionId, userId)
            .orElseThrow(NotFoundException::new);
    syncJobService.cancelActiveForConnection(userId, connectionId);

    int deletedAccounts = 0;
    if (deleteHistory) {
      // Notas/categorizações das transações importadas ficam como metadados históricos cifrados,
      // antes de as transações serem apagadas. O fingerprint não permite reidentificar a origem.
      archiveDeletionMetadata(userId, connectionId);
      eventPublisher.publishEvent(
          new ImportedDataDiscardedEvent(
              userId,
              jdbcTemplate.queryForList(
                  "select id from financial_account where user_id = ? and connection_id = ?",
                  UUID.class,
                  userId,
                  connectionId)));
      deletedAccounts =
          jdbcTemplate.update(
              "delete from financial_account where user_id = ? and connection_id = ?",
              userId,
              connectionId);
      jdbcTemplate.update(
          "delete from sync_job where user_id = ? and connection_id = ?", userId, connectionId);
      jdbcTemplate.update(
          "delete from sync_run where user_id = ? and connection_id = ?", userId, connectionId);
      jdbcTemplate.update(
          "delete from pluggy_connection where user_id = ? and id = ?", userId, connectionId);
    } else {
      connection.markUnavailable();
      connectionRepository.save(connection);
      // A conexão deixa de sincronizar; as contas importadas permanecem para histórico, mas saem
      // dos saldos correntes para não duplicar valores de uma conta já coberta por outra conexão.
      jdbcTemplate.update(
          "update financial_account set status = 'UNAVAILABLE', updated_at = ?"
              + " where user_id = ? and connection_id = ?",
          java.sql.Timestamp.from(clock.now()),
          userId,
          connectionId);
    }

    integrationService
        .findMeuPluggy(userId)
        .ifPresent(
            integration -> {
              long remaining =
                  connectionRepository
                      .findByIntegrationIdOrderByCreatedAtAsc(integration.getId())
                      .stream()
                      .filter(
                          item ->
                              item.getStatus() == ConnectionStatus.ACTIVE
                                  || item.getStatus() == ConnectionStatus.SYNCED)
                      .count();
              if (remaining == 0) {
                integration.markIncomplete();
                integrationService.save(integration);
              }
            });
    auditService.record(
        userId,
        AuditEventType.CONNECTION_REMOVED,
        "pluggy_connection",
        connection.getId(),
        java.util.Map.of(
            "deleteHistory", deleteHistory, "deletedAccounts", Math.max(0, deletedAccounts)));
  }

  private void archiveDeletionMetadata(UUID userId, UUID connectionId) {
    List<TransactionMetadata> rows =
        jdbcTemplate.query(
            """
            select t.id,
                   t.notes_enc,
                   t.category_id,
                   c.name_enc,
                   coalesce(t.fingerprint, t.external_transaction_id_hash, t.dedup_key) as fingerprint
              from transaction t
              join financial_account a on a.id = t.account_id and a.user_id = t.user_id
              left join category c on c.id = t.category_id and c.user_id = t.user_id
             where t.user_id = ? and a.connection_id = ? and t.source = 'IMPORTED'
               and (t.notes_enc is not null or t.category_id is not null)
            """,
            (rs, rowNum) ->
                new TransactionMetadata(
                    rs.getObject("id", UUID.class),
                    rs.getBytes("notes_enc"),
                    rs.getObject("category_id", UUID.class),
                    rs.getBytes("name_enc"),
                    rs.getBytes("fingerprint")),
            userId,
            connectionId);

    for (TransactionMetadata row : rows) {
      UUID metadataId = UUID.randomUUID();
      String notes =
          encryptedValueReader.read(
              userId, "transaction", "notes", row.transactionId(), row.notesEnc());
      String categoryName =
          row.categoryNameEnc() == null
              ? null
              : encryptedValueReader.read(
                  userId, "category", "name", row.categoryId(), row.categoryNameEnc());
      byte[] fingerprint =
          row.fingerprint() == null
              ? hmacService.hmac("connection-deletion", row.transactionId().toString())
              : row.fingerprint();
      jdbcTemplate.update(
          """
          insert into connection_deletion_metadata
            (id, user_id, connection_id, transaction_fingerprint, category_id,
             category_name_enc, notes_enc, created_at)
          values (?, ?, ?, ?, ?, ?, ?, ?)
          """,
          metadataId,
          userId,
          connectionId,
          fingerprint,
          row.categoryId(),
          categoryName == null
              ? null
              : cryptoService.encrypt(
                  categoryName,
                  new CryptoContext(
                      userId, "connection_deletion_metadata", "category_name", metadataId)),
          notes == null
              ? null
              : cryptoService.encrypt(
                  notes,
                  new CryptoContext(userId, "connection_deletion_metadata", "notes", metadataId)),
          java.sql.Timestamp.from(clock.now()));
    }
  }

  private record TransactionMetadata(
      UUID transactionId,
      byte[] notesEnc,
      UUID categoryId,
      byte[] categoryNameEnc,
      byte[] fingerprint) {}

  private PluggyModels.PluggyItem fetchItem(PluggyIntegration integration, String itemId) {
    String apiKey = authClient.getApiKey(integration);
    try {
      return dataClient.getItem(apiKey, itemId);
    } catch (PluggyUnauthorizedException exception) {
      apiKey = authClient.refreshApiKey(integration);
      return dataClient.getItem(apiKey, itemId);
    }
  }

  private ConnectionView toView(PluggyConnection connection) {
    ConnectionQualitySummary quality =
        qualityService
            .summaries(connection.getUserId(), List.of(connection))
            .get(connection.getId());
    return toView(connection, quality);
  }

  private ConnectionView toView(PluggyConnection connection, ConnectionQualitySummary quality) {
    String itemId = null;
    if (connection.getExternalItemIdEnc() != null) {
      itemId =
          encryptedValueReader.read(
              connection.getUserId(),
              CONNECTION_TABLE,
              ITEM_ID_COLUMN,
              connection.getId(),
              connection.getExternalItemIdEnc());
    }
    String institution = null;
    if (connection.getInstitutionNameEnc() != null) {
      institution =
          encryptedValueReader.read(
              connection.getUserId(),
              CONNECTION_TABLE,
              "institution_name",
              connection.getId(),
              connection.getInstitutionNameEnc());
    }
    String customName = null;
    if (connection.getDisplayNameEnc() != null) {
      customName =
          encryptedValueReader.read(
              connection.getUserId(),
              CONNECTION_TABLE,
              "display_name",
              connection.getId(),
              connection.getDisplayNameEnc());
    }
    boolean nameCustomized = customName != null && !customName.isBlank();
    String displayName = nameCustomized ? customName : institution;
    return new ConnectionView(
        connection.getId(),
        maskItemId(itemId),
        institution,
        displayName,
        nameCustomized,
        connection.getStatus().name(),
        connection.getConsentExpiresAt(),
        connection.getLastSyncAt(),
        connection.getLastErrorCode(),
        accountQueryService.countByConnection(connection.getId()),
        connection.getReservedBalanceTreatment().name(),
        quality);
  }

  private static String maskItemId(String itemId) {
    if (itemId == null || itemId.isBlank()) {
      return null;
    }
    if (itemId.length() <= 8) {
      return "••••";
    }
    return itemId.substring(0, 4) + "…" + itemId.substring(itemId.length() - 4);
  }

  private static String requireItemId(String itemId) {
    if (itemId == null || itemId.isBlank()) {
      throw new ValidationException("itemId", "Informe o itemId da conexão.");
    }
    return itemId.trim();
  }

  private static String requireDisplayName(String displayName) {
    if (displayName == null || displayName.isBlank()) {
      throw new ValidationException("displayName", "Informe o nome de exibição.");
    }
    String trimmed = displayName.strip();
    if (trimmed.length() > 120) {
      throw new ValidationException(
          "displayName", "O nome de exibição deve ter no máximo 120 caracteres.");
    }
    if (trimmed.chars().anyMatch(Character::isISOControl)) {
      throw new ValidationException(
          "displayName", "O nome de exibição contém caracteres inválidos.");
    }
    return trimmed;
  }
}
