package com.deltafinance.transactions.application;

import com.deltafinance.accounts.domain.FinancialAccount;
import com.deltafinance.accounts.domain.FinancialAccountRepository;
import com.deltafinance.categories.application.CategoryService;
import com.deltafinance.categories.domain.Category;
import com.deltafinance.categories.domain.CategoryKind;
import com.deltafinance.categories.domain.CategoryRepository;
import com.deltafinance.categories.tags.application.TagService;
import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.crypto.IndexHmacService;
import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.shared.errors.ConflictException;
import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.pagination.CursorPage;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.api.CategoryBatchPreviewRequest;
import com.deltafinance.transactions.api.CategoryBatchView;
import com.deltafinance.transactions.config.CategorizationProperties;
import com.deltafinance.transactions.config.SearchProperties;
import com.deltafinance.transactions.domain.BatchItemResult;
import com.deltafinance.transactions.domain.BatchMode;
import com.deltafinance.transactions.domain.BatchStatus;
import com.deltafinance.transactions.domain.CategorizationBatch;
import com.deltafinance.transactions.domain.CategorizationBatchItem;
import com.deltafinance.transactions.domain.CategorizationBatchItemRepository;
import com.deltafinance.transactions.domain.CategorizationBatchRepository;
import com.deltafinance.transactions.domain.CategorizationRuleRepository;
import com.deltafinance.transactions.domain.CategorySource;
import com.deltafinance.transactions.domain.CorrectionOrigin;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionCorrection;
import com.deltafinance.transactions.domain.TransactionCorrectionRepository;
import com.deltafinance.transactions.domain.TransactionRepository;
import com.deltafinance.transactions.domain.TransactionSource;
import com.deltafinance.transactions.domain.TransactionStatus;
import com.deltafinance.transactions.domain.TransactionType;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Lotes de categorização com preview persistido, aplicação por item e undo.
 *
 * <p>O conjunto exibido é o conjunto aplicado. A versão esperada de cada transação impede aplicar
 * um preview obsoleto. Nenhum lote altera valor, descrição, data, status, moeda ou vínculo.
 */
@Service
public class CategoryBatchService {

  private static final String CORRECTION_TABLE = "transaction_correction";
  private static final int SCAN_BATCH = 500;

  private final JdbcTemplate jdbcTemplate;
  private final TransactionRepository transactionRepository;
  private final FinancialAccountRepository accountRepository;
  private final CategoryRepository categoryRepository;
  private final CategoryService categoryService;
  private final TagService tagService;
  private final TransactionTagService transactionTagService;
  private final CategoryNatureGuard natureGuard;
  private final CategorizationRuleRepository ruleRepository;
  private final LocalCategorizationService localCategorization;
  private final CategorizationBatchRepository batchRepository;
  private final CategorizationBatchItemRepository itemRepository;
  private final TransactionCorrectionRepository correctionRepository;
  private final EncryptedValueReader encryptedValueReader;
  private final CryptoService cryptoService;
  private final AuditService auditService;
  private final ApplicationEventPublisher eventPublisher;
  private final CategorizationProperties properties;
  private final Clock clock;
  private final IndexHmacService hmacService;
  private final SearchQueryParser searchQueryParser;
  private final SearchRateLimiter searchRateLimiter;
  private final SearchProperties searchProperties;
  private final SearchIndexStateService searchIndexStateService;
  private final TransactionTemplate itemTransaction;
  private final TransactionTemplate batchTransaction;

  public CategoryBatchService(
      JdbcTemplate jdbcTemplate,
      TransactionRepository transactionRepository,
      FinancialAccountRepository accountRepository,
      CategoryRepository categoryRepository,
      CategoryService categoryService,
      TagService tagService,
      TransactionTagService transactionTagService,
      CategoryNatureGuard natureGuard,
      CategorizationRuleRepository ruleRepository,
      LocalCategorizationService localCategorization,
      CategorizationBatchRepository batchRepository,
      CategorizationBatchItemRepository itemRepository,
      TransactionCorrectionRepository correctionRepository,
      EncryptedValueReader encryptedValueReader,
      CryptoService cryptoService,
      AuditService auditService,
      ApplicationEventPublisher eventPublisher,
      CategorizationProperties properties,
      Clock clock,
      IndexHmacService hmacService,
      SearchQueryParser searchQueryParser,
      SearchRateLimiter searchRateLimiter,
      SearchProperties searchProperties,
      SearchIndexStateService searchIndexStateService,
      PlatformTransactionManager transactionManager) {
    this.jdbcTemplate = jdbcTemplate;
    this.transactionRepository = transactionRepository;
    this.accountRepository = accountRepository;
    this.categoryRepository = categoryRepository;
    this.categoryService = categoryService;
    this.tagService = tagService;
    this.transactionTagService = transactionTagService;
    this.natureGuard = natureGuard;
    this.ruleRepository = ruleRepository;
    this.localCategorization = localCategorization;
    this.batchRepository = batchRepository;
    this.itemRepository = itemRepository;
    this.correctionRepository = correctionRepository;
    this.encryptedValueReader = encryptedValueReader;
    this.cryptoService = cryptoService;
    this.auditService = auditService;
    this.eventPublisher = eventPublisher;
    this.properties = properties;
    this.clock = clock;
    this.hmacService = hmacService;
    this.searchQueryParser = searchQueryParser;
    this.searchRateLimiter = searchRateLimiter;
    this.searchProperties = searchProperties;
    this.searchIndexStateService = searchIndexStateService;
    this.itemTransaction = new TransactionTemplate(transactionManager);
    this.itemTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    this.batchTransaction = new TransactionTemplate(transactionManager);
  }

  @Transactional
  public CategoryBatchView preview(UUID userId, CategoryBatchPreviewRequest request) {
    requireEnabled();
    BatchMode mode = parseMode(request.mode());
    boolean excludedMode = mode == BatchMode.SET_EXCLUDED;
    boolean tagMode = mode == BatchMode.ADD_TAG || mode == BatchMode.REMOVE_TAG;
    UUID targetCategoryId = request.categoryId();
    UUID ruleId = null;
    Integer ruleDefinitionVersion = null;
    Boolean targetExcluded = request.targetExcludedFromAnalysis();
    if (excludedMode) {
      validateExcludedPreview(userId, request);
    } else if (tagMode) {
      validateTagPreview(userId, request);
    } else {
      if (request.targetExcludedFromAnalysis() != null) {
        throw new ValidationException(
            "targetExcludedFromAnalysis", "O alvo de análise só é aceito no modo SET_EXCLUDED.");
      }
      if (request.targetTagId() != null) {
        throw new ValidationException(
            "targetTagId", "O alvo de tag só é aceito nos modos ADD_TAG/REMOVE_TAG.");
      }
    }
    if (tagMode) {
      validateTagTarget(userId, mode, request.targetTagId());
    }
    if (request.tagId() != null) {
      // Tag alheia/inexistente responde como recurso não encontrado, sem revelar existência.
      tagService.requireOwned(userId, request.tagId());
    }
    if (mode == BatchMode.RULE) {
      if (request.ruleId() == null) {
        throw new ValidationException("ruleId", "Informe a regra do lote.");
      }
      com.deltafinance.transactions.domain.CategorizationRule rule =
          ruleRepository
              .findByIdAndUserId(request.ruleId(), userId)
              .orElseThrow(NotFoundException::new);
      targetCategoryId = rule.getCategoryId();
      ruleId = rule.getId();
      ruleDefinitionVersion = rule.getDefinitionVersion();
    }
    if (!excludedMode && !tagMode && targetCategoryId == null) {
      throw new ValidationException("categoryId", "Informe a categoria de destino.");
    }
    Category targetCategory =
        excludedMode || tagMode
            ? null
            : categoryService.requireActiveForCategorization(userId, targetCategoryId);
    String similarityCriterion =
        mode == BatchMode.SIMILAR ? similarityCriterion(userId, request) : null;
    SearchCoverage coverage = null;
    if (usesFilterSelection(mode, request) && request.q() != null && !request.q().isBlank()) {
      if (!searchQueryParser.isQueryEnabled()) {
        throw new ApiException(
            HttpStatus.SERVICE_UNAVAILABLE,
            ErrorCode.SEARCH_INDEX_UNAVAILABLE,
            "A busca global está desabilitada nesta instalação.");
      }
      coverage = searchIndexStateService.coverage(userId);
      if (SearchCoverage.UNAVAILABLE.equals(coverage.status())) {
        throw new ApiException(
            HttpStatus.SERVICE_UNAVAILABLE,
            ErrorCode.SEARCH_INDEX_UNAVAILABLE,
            "O índice de busca está indisponível; não é possível montar a prévia com termo.");
      }
    }
    List<Transaction> candidates = candidates(userId, mode, request);
    if (candidates.size() > properties.getBatchMaxCandidates()) {
      throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCode.BATCH_TOO_LARGE,
          "O lote excede "
              + properties.getBatchMaxCandidates()
              + " candidatos. Refine os filtros.");
    }

    java.util.Set<UUID> targetPresent =
        tagMode
            ? transactionTagService.taggedIds(
                userId, request.targetTagId(), candidates.stream().map(Transaction::getId).toList())
            : java.util.Set.of();
    boolean includeProtected = Boolean.TRUE.equals(request.includeProtected());
    List<CategorizationBatchItem> items = new ArrayList<>();
    Map<UUID, Integer> ruleMatches = new LinkedHashMap<>();
    Map<UUID, Integer> ruleWins = new HashMap<>();
    Map<UUID, java.util.Set<String>> ruleWinnerReasons = new HashMap<>();
    Map<UUID, com.deltafinance.transactions.domain.CategorizationRule> matchedRules =
        new HashMap<>();
    List<com.deltafinance.transactions.domain.CategorizationRule> rulesForPreview =
        mode == BatchMode.RULE
            ? ruleRepository.findByUserIdOrderByPriorityDescCreatedAtAscIdAsc(userId)
            : List.of();
    java.util.Set<UUID> activeRuleCategories =
        mode == BatchMode.RULE
            ? localCategorization.activeCategoryIds(userId, rulesForPreview)
            : java.util.Set.of();
    Map<UUID, Transaction> knownTransactions = new HashMap<>();
    Map<String, BigDecimal> currencyTotals = new HashMap<>();
    Map<String, Integer> currencyCounts = new HashMap<>();
    Map<String, Integer> statusCounts = new HashMap<>();
    Map<String, Integer> typeCounts = new HashMap<>();
    int protectedCount = 0;
    for (Transaction transaction : candidates) {
      boolean override = transaction.getCategorySource() == CategorySource.USER_OVERRIDE;
      // Uma regra automática nunca pode reclassificar um override manual, nem com inclusão
      // explícita; a inclusão protegida vale apenas para lotes manuais (FR-053/INV-FIN-007).
      boolean tagPresent = tagMode && targetPresent.contains(transaction.getId());
      boolean tagDesired = mode == BatchMode.ADD_TAG;
      boolean isProtected;
      String errorCode;
      if (tagMode) {
        isProtected = tagPresent == tagDesired;
        errorCode = isProtected ? tagDesired ? "ALREADY_HAS_TAG" : "ALREADY_WITHOUT_TAG" : null;
      } else {
        isProtected =
            excludedMode
                ? transaction.isExcludedFromAnalysis() == Boolean.TRUE.equals(targetExcluded)
                : override && (mode == BatchMode.RULE || !includeProtected);
        errorCode =
            excludedMode
                ? isProtected ? "ALREADY_IN_STATE" : null
                : override ? "USER_OVERRIDE" : null;
      }
      String description = description(userId, transaction);
      knownTransactions.put(transaction.getId(), transaction);
      if (transaction.getCurrency() != null) {
        currencyCounts.merge(transaction.getCurrency(), 1, Integer::sum);
        encryptedValueReader
            .tryReadMoney(
                userId,
                "transaction",
                "amount_effective",
                transaction.getId(),
                transaction.getAmountEffectiveEnc())
            .ifPresent(
                amount ->
                    currencyTotals.merge(
                        transaction.getCurrency(), amount.abs(), (left, right) -> left.add(right)));
      }
      statusCounts.merge(transaction.getStatus().name(), 1, Integer::sum);
      typeCounts.merge(transaction.getType().name(), 1, Integer::sum);
      if (mode == BatchMode.RULE) {
        List<com.deltafinance.transactions.domain.CategorizationRule> matching =
            localCategorization.matchingRules(
                rulesForPreview,
                activeRuleCategories,
                userId,
                transaction.getAccountId(),
                transaction.getType(),
                description);
        for (com.deltafinance.transactions.domain.CategorizationRule rule : matching) {
          ruleMatches.merge(rule.getId(), 1, Integer::sum);
          matchedRules.put(rule.getId(), rule);
        }
        if (!matching.isEmpty()) {
          com.deltafinance.transactions.domain.CategorizationRule winner = matching.getFirst();
          ruleWins.merge(winner.getId(), 1, Integer::sum);
          ruleWinnerReasons
              .computeIfAbsent(winner.getId(), ignored -> new java.util.LinkedHashSet<>())
              .add(winnerReasonFor(matching));
        }
        if (matching.isEmpty() || !matching.getFirst().getId().equals(ruleId)) {
          isProtected = true;
          errorCode = "RULE_CONFLICT";
        } else if (alreadyApplied(transaction, targetCategoryId, ruleId, ruleDefinitionVersion)) {
          // A regra já produziu exatamente esta classificação; reaplicar não pode duplicar
          // histórico de correção nem rebaixar a proveniência.
          isProtected = true;
          errorCode = ErrorCode.RULE_ALREADY_APPLIED;
        }
      }
      if (!isProtected && !excludedMode && !tagMode) {
        try {
          natureGuard.validateForTransaction(targetCategory, transaction, description);
        } catch (ApiException conflict) {
          if (ErrorCode.CATEGORY_NATURE_CONFLICT.equals(conflict.code())) {
            isProtected = true;
            errorCode = ErrorCode.CATEGORY_NATURE_CONFLICT;
          } else {
            throw conflict;
          }
        }
      }
      if (isProtected) {
        protectedCount++;
      }
      items.add(
          new CategorizationBatchItem(
              UUID.randomUUID(),
              UUID.randomUUID(),
              userId,
              transaction.getId(),
              transaction.getCategoryId(),
              transaction.getCategorySource(),
              transaction.getCategoryRuleId(),
              transaction.getCategoryRuleVersion(),
              excludedMode ? transaction.isExcludedFromAnalysis() : null,
              tagMode ? tagPresent : null,
              transaction.getVersion(),
              isProtected ? BatchItemResult.IGNORED_PROTECTED : BatchItemResult.PENDING));
      if (isProtected && errorCode != null) {
        items.getLast().markProtected(errorCode);
      }
    }

    int candidateCount = items.size();
    int affected = candidateCount - protectedCount;
    UUID batchId = UUID.randomUUID();
    Instant now = clock.now();
    CategorizationBatch batch =
        new CategorizationBatch(
            batchId,
            userId,
            mode,
            targetCategoryId,
            ruleId,
            ruleDefinitionVersion,
            targetExcluded,
            tagMode ? request.targetTagId() : null,
            candidateCount,
            affected,
            protectedCount,
            now.plus(properties.getPreviewTtl()));
    batchRepository.saveAndFlush(batch);
    List<CategorizationBatchItem> persisted = new ArrayList<>();
    for (CategorizationBatchItem item : items) {
      CategorizationBatchItem withBatch =
          new CategorizationBatchItem(
              item.getId(),
              batchId,
              userId,
              item.getTransactionId(),
              item.getPreviousCategoryId(),
              item.getPreviousCategorySource(),
              item.getPreviousRuleId(),
              item.getPreviousRuleVersion(),
              item.getPreviousExcludedFromAnalysis(),
              item.getPreviousTagPresent(),
              item.getExpectedVersion(),
              item.getResult());
      if (item.getErrorCode() != null) {
        withBatch.markProtected(item.getErrorCode());
      }
      persisted.add(withBatch);
    }
    batchInsertItems(persisted, batchId, userId, now);
    List<CategoryBatchView.Conflict> conflicts =
        mode == BatchMode.RULE
            ? conflictView(userId, ruleMatches, ruleWins, ruleWinnerReasons, matchedRules)
            : List.of();
    List<CategoryBatchView.Group> currencies = groupList(currencyCounts, currencyTotals);
    List<CategoryBatchView.Group> statuses = groupList(statusCounts, Map.of());
    List<CategoryBatchView.Group> types = groupList(typeCounts, Map.of());
    auditService.record(
        userId,
        AuditEventType.CATEGORIZATION_BATCH_APPLIED,
        "categorization_batch",
        batchId,
        Map.of("phase", "preview", "candidates", candidateCount, "protected", protectedCount));
    return view(
        batch,
        persisted,
        userId,
        conflicts,
        knownTransactions,
        currencies,
        statuses,
        types,
        similarityCriterion,
        coverage);
  }

  private void batchInsertItems(
      List<CategorizationBatchItem> items, UUID batchId, UUID userId, Instant now) {
    if (items.isEmpty()) {
      return;
    }
    List<Object[]> args = new ArrayList<>(items.size());
    for (CategorizationBatchItem item : items) {
      args.add(
          new Object[] {
            item.getId(),
            batchId,
            userId,
            item.getTransactionId(),
            item.getPreviousCategoryId(),
            item.getPreviousCategorySource() == null
                ? null
                : item.getPreviousCategorySource().name(),
            item.getPreviousRuleId(),
            item.getPreviousRuleVersion(),
            item.getPreviousExcludedFromAnalysis(),
            item.getPreviousTagPresent(),
            item.getExpectedVersion(),
            item.getAppliedCategoryId(),
            item.getResult().name(),
            item.getErrorCode(),
            Timestamp.from(now),
            Timestamp.from(now),
            0L
          });
    }
    jdbcTemplate.batchUpdate(
        """
        insert into categorization_batch_item
          (id, batch_id, user_id, transaction_id, previous_category_id, previous_category_source,
           previous_rule_id, previous_rule_version, previous_excluded_from_analysis,
           previous_tag_present, expected_version, applied_category_id, result,
           error_code, created_at, updated_at, version)
        values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        args);
  }

  private List<CategoryBatchView.Group> groupList(
      Map<String, Integer> counts, Map<String, BigDecimal> totals) {
    return counts.entrySet().stream()
        .sorted(Map.Entry.comparingByKey())
        .map(
            entry ->
                new CategoryBatchView.Group(
                    entry.getKey(),
                    entry.getValue(),
                    totals.get(entry.getKey()) == null
                        ? null
                        : totals.get(entry.getKey()).toPlainString()))
        .toList();
  }

  private List<CategoryBatchView.Conflict> conflictView(
      UUID userId,
      Map<UUID, Integer> ruleMatches,
      Map<UUID, Integer> ruleWins,
      Map<UUID, java.util.Set<String>> ruleWinnerReasons,
      Map<UUID, com.deltafinance.transactions.domain.CategorizationRule> matchedRules) {
    return ruleMatches.entrySet().stream()
        .map(
            entry -> {
              com.deltafinance.transactions.domain.CategorizationRule rule =
                  matchedRules.get(entry.getKey());
              if (rule == null) {
                return null;
              }
              String name =
                  encryptedValueReader
                      .tryRead(
                          userId, "categorization_rule", "name", rule.getId(), rule.getNameEnc())
                      .orElse(rule.getId().toString());
              int winnerCount = ruleWins.getOrDefault(rule.getId(), 0);
              String reason =
                  ruleWinnerReasons.getOrDefault(rule.getId(), java.util.Set.of()).stream()
                      .sorted()
                      .collect(java.util.stream.Collectors.joining("; "));
              return new CategoryBatchView.Conflict(
                  rule.getId(),
                  name,
                  rule.getPriority(),
                  rule.specificity(),
                  entry.getValue(),
                  winnerCount,
                  winnerCount > 0,
                  winnerCount > 0 && !reason.isBlank() ? reason : null);
            })
        .filter(java.util.Objects::nonNull)
        .sorted(
            java.util.Comparator.comparing(CategoryBatchView.Conflict::winner)
                .reversed()
                .thenComparing(
                    CategoryBatchView.Conflict::winnerCount, java.util.Comparator.reverseOrder())
                .thenComparing(
                    CategoryBatchView.Conflict::priority, java.util.Comparator.reverseOrder()))
        .toList();
  }

  /** Explica a vitória em relação aos competidores do mesmo candidato, não a outros candidatos. */
  private static String winnerReasonFor(
      List<com.deltafinance.transactions.domain.CategorizationRule> matching) {
    com.deltafinance.transactions.domain.CategorizationRule winner = matching.getFirst();
    if (matching.size() == 1) {
      return "única regra correspondente";
    }
    com.deltafinance.transactions.domain.CategorizationRule runnerUp = matching.get(1);
    if (winner.getPriority() > runnerUp.getPriority()) {
      return "maior prioridade";
    }
    if (winner.specificity() > runnerUp.specificity()) {
      return "maior especificidade";
    }
    if (winner.getCreatedAt() != null
        && runnerUp.getCreatedAt() != null
        && winner.getCreatedAt().isBefore(runnerUp.getCreatedAt())) {
      return "regra mais antiga";
    }
    return "desempate por identificador";
  }

  public CategoryBatchView apply(UUID userId, UUID batchId) {
    requireEnabled();
    CategorizationBatch batch = requireBatch(userId, batchId);
    if (batch.getStatus() == BatchStatus.APPLIED) {
      throw new ConflictException(ErrorCode.BATCH_ALREADY_APPLIED, "Este lote já foi aplicado.");
    }
    boolean retry = batch.getStatus() == BatchStatus.PARTIAL;
    if (batch.getStatus() != BatchStatus.PREVIEW && !retry) {
      throw new ConflictException(ErrorCode.BATCH_EXPIRED, "Este preview não pode ser aplicado.");
    }
    Instant now = clock.now();
    if (!now.isBefore(batch.getPreviewExpiresAt())) {
      markExpired(userId, batchId);
      throw new ConflictException(ErrorCode.BATCH_EXPIRED, "O preview expirou. Gere outro.");
    }
    if (batch.getMode() != BatchMode.SET_EXCLUDED
        && batch.getMode() != BatchMode.ADD_TAG
        && batch.getMode() != BatchMode.REMOVE_TAG) {
      categoryService.requireActiveForCategorization(userId, batch.getCategoryId());
    }
    if (batch.getMode() == BatchMode.ADD_TAG || batch.getMode() == BatchMode.REMOVE_TAG) {
      validateBatchTag(userId, batch);
    }
    if (batch.getMode() == BatchMode.RULE) {
      com.deltafinance.transactions.domain.CategorizationRule rule =
          ruleRepository
              .findByIdAndUserId(batch.getRuleId(), userId)
              .orElseThrow(NotFoundException::new);
      if (!rule.isActive()
          || !rule.getCategoryId().equals(batch.getCategoryId())
          || batch.getRuleDefinitionVersion() == null
          || rule.getDefinitionVersion() != batch.getRuleDefinitionVersion()) {
        markStale(userId, batchId, "RULE_CHANGED");
        throw new ConflictException(
            ErrorCode.BATCH_STALE,
            "A regra mudou desde o preview. Gere um novo preview antes de aplicar.");
      }
      Instant previewCreatedAt = batch.getCreatedAt();
      if (previewCreatedAt != null
          && ruleRepository.countByUserIdAndUpdatedAtAfterAndDeletedAtIsNull(
                  userId, previewCreatedAt)
              > 0) {
        // Outra regra criada/editada/reativada depois do preview pode ter mudado a vencedora.
        // O conjunto exibido deixou de ser exato; nenhum item é aplicado.
        markStale(userId, batchId, "RULESET_CHANGED");
        throw new ConflictException(
            ErrorCode.BATCH_STALE,
            "O conjunto de regras mudou desde o preview. Gere outro preview antes de aplicar.");
      }
    }
    if (retry) {
      resetFailedItems(userId, batchId);
    }
    List<CategorizationBatchItem> items =
        itemRepository.findByUserIdAndBatchIdOrderByTransactionIdAsc(userId, batchId);
    Map<UUID, Transaction> transactions = load(userId, items);
    for (CategorizationBatchItem item : items) {
      if (item.getResult() != BatchItemResult.PENDING) {
        continue;
      }
      Transaction transaction = transactions.get(item.getTransactionId());
      if (transaction == null || transaction.getVersion() != item.getExpectedVersion()) {
        markStale(userId, batchId, "VERSION_CHANGED");
        throw new ConflictException(
            ErrorCode.BATCH_STALE,
            "Os dados mudaram desde o preview. Gere um novo preview antes de aplicar.");
      }
      if (batch.getMode() == BatchMode.RULE
          && transaction.getCategorySource() == CategorySource.USER_OVERRIDE) {
        // Proteção de precedência também no apply: uma prévia antiga/malformada não pode
        // sobrescrever um override explícito por meio de uma regra automática.
        markStale(userId, batchId, "USER_OVERRIDE");
        throw new ConflictException(
            ErrorCode.BATCH_STALE,
            "Uma regra não pode reclassificar uma transação com correção manual. Gere outro preview.");
      }
    }

    boolean stale = false;
    for (CategorizationBatchItem item : items) {
      if (item.getResult() != BatchItemResult.PENDING) {
        continue;
      }
      ApplyOutcome outcome = applyItem(userId, batch, item);
      if (outcome == ApplyOutcome.STALE) {
        stale = true;
        break;
      }
    }
    if (stale) {
      markRemainingStale(userId, batchId);
    }
    ApplySummary summary = finishApply(userId, batchId, now);
    List<CategorizationBatchItem> updatedItems =
        itemRepository.findByUserIdAndBatchIdOrderByTransactionIdAsc(userId, batchId);
    CategorizationBatch updated = requireBatch(userId, batchId);
    auditService.record(
        userId,
        AuditEventType.CATEGORIZATION_BATCH_APPLIED,
        "categorization_batch",
        batchId,
        Map.of("phase", "apply", "applied", summary.applied(), "failed", summary.failed()));
    return view(updated, updatedItems, userId, List.of());
  }

  private ApplyOutcome applyItem(
      UUID userId, CategorizationBatch batch, CategorizationBatchItem originalItem) {
    try {
      ApplyOutcome outcome =
          itemTransaction.execute(
              status -> {
                CategorizationBatchItem item =
                    itemRepository
                        .findByIdAndUserId(originalItem.getId(), userId)
                        .orElseThrow(NotFoundException::new);
                if (item.getResult() != BatchItemResult.PENDING) {
                  return ApplyOutcome.APPLIED;
                }
                Transaction transaction =
                    transactionRepository
                        .findByIdAndUserId(item.getTransactionId(), userId)
                        .orElse(null);
                if (transaction == null || transaction.getVersion() != item.getExpectedVersion()) {
                  item.markFailed(ErrorCode.BATCH_STALE);
                  itemRepository.save(item);
                  return ApplyOutcome.STALE;
                }
                if (batch.getMode() == BatchMode.RULE
                    && transaction.getCategorySource() == CategorySource.USER_OVERRIDE) {
                  item.markFailed(ErrorCode.BATCH_STALE);
                  itemRepository.save(item);
                  return ApplyOutcome.STALE;
                }
                if (batch.getMode() == BatchMode.RULE
                    && alreadyApplied(
                        transaction,
                        batch.getCategoryId(),
                        batch.getRuleId(),
                        batch.getRuleDefinitionVersion())) {
                  item.markApplied(batch.getCategoryId(), transaction.getVersion());
                  itemRepository.save(item);
                  return ApplyOutcome.APPLIED;
                }
                if (batch.getMode() == BatchMode.ADD_TAG
                    || batch.getMode() == BatchMode.REMOVE_TAG) {
                  if (transaction.getStatus() == TransactionStatus.SOURCE_REMOVED) {
                    item.markFailed("SOURCE_REMOVED");
                    itemRepository.save(item);
                    return ApplyOutcome.FAILED;
                  }
                  long nextVersion =
                      transactionTagService.changePresence(
                          userId,
                          transaction.getId(),
                          batch.getTargetTagId(),
                          batch.getMode() == BatchMode.ADD_TAG,
                          item.getExpectedVersion());
                  if (nextVersion < 0) {
                    item.markFailed(ErrorCode.BATCH_STALE);
                    itemRepository.save(item);
                    return ApplyOutcome.STALE;
                  }
                  item.markApplied(null, nextVersion);
                  itemRepository.save(item);
                  return ApplyOutcome.APPLIED;
                }
                if (batch.getMode() == BatchMode.SET_EXCLUDED) {
                  if (transaction.getStatus() == TransactionStatus.SOURCE_REMOVED) {
                    item.markFailed("SOURCE_REMOVED");
                    itemRepository.save(item);
                    return ApplyOutcome.FAILED;
                  }
                  boolean target = Boolean.TRUE.equals(batch.getTargetExcludedFromAnalysis());
                  boolean previous = transaction.isExcludedFromAnalysis();
                  if (previous == target) {
                    item.markApplied(null, transaction.getVersion());
                    itemRepository.save(item);
                    return ApplyOutcome.APPLIED;
                  }
                  transaction.setExcludedFromAnalysis(target);
                  transaction.markEdited("excludedFromAnalysis");
                  transactionRepository.saveAndFlush(transaction);
                  recordExcludedCorrection(
                      userId,
                      transaction.getId(),
                      previous,
                      target,
                      CorrectionOrigin.BATCH,
                      batch.getId());
                  item.markApplied(null, transaction.getVersion());
                  itemRepository.save(item);
                  return ApplyOutcome.APPLIED;
                }
                if (transaction.getStatus() == TransactionStatus.SOURCE_REMOVED) {
                  item.markFailed("SOURCE_REMOVED");
                  itemRepository.save(item);
                  return ApplyOutcome.FAILED;
                }
                categoryService.requireActiveForCategorization(userId, batch.getCategoryId());
                String description = description(userId, transaction);
                natureGuard.validateForTransaction(
                    userId, transaction, batch.getCategoryId(), description);
                UUID previousCategory = transaction.getCategoryId();
                CategorySource previousSource = transaction.getCategorySource();
                transaction.setCategoryId(batch.getCategoryId());
                if (batch.getMode() == BatchMode.RULE) {
                  transaction.applyCategoryProvenance(
                      CategorySource.USER_RULE,
                      batch.getRuleId(),
                      batch.getRuleDefinitionVersion());
                } else {
                  transaction.markEdited("category");
                  transaction.markUserOverride();
                }
                transactionRepository.saveAndFlush(transaction);
                recordCorrection(
                    userId,
                    transaction.getId(),
                    previousCategory,
                    batch.getCategoryId(),
                    previousSource,
                    batch.getMode() == BatchMode.RULE
                        ? CategorySource.USER_RULE
                        : CategorySource.USER_OVERRIDE,
                    CorrectionOrigin.BATCH,
                    batch.getMode() == BatchMode.RULE ? batch.getRuleId() : null,
                    batch.getId());
                eventPublisher.publishEvent(
                    new TransactionFinancialChangedEvent(userId, transaction.getId()));
                // O listener de fatura pode gravar a transação e incrementar a versão; capture o
                // valor final para o undo distinguir alterações posteriores.
                item.markApplied(batch.getCategoryId(), transaction.getVersion());
                itemRepository.save(item);
                return ApplyOutcome.APPLIED;
              });
      return outcome == null ? ApplyOutcome.FAILED : outcome;
    } catch (RuntimeException failure) {
      boolean optimistic = isOptimisticLock(failure);
      String code =
          optimistic
              ? ErrorCode.BATCH_STALE
              : failure instanceof ApiException apiException
                  ? apiException.code()
                  : "BATCH_ITEM_FAILED";
      markItemFailed(userId, originalItem.getId(), code);
      return optimistic ? ApplyOutcome.STALE : ApplyOutcome.FAILED;
    }
  }

  private void markExpired(UUID userId, UUID batchId) {
    batchTransaction.executeWithoutResult(
        status -> {
          CategorizationBatch current = requireBatch(userId, batchId);
          current.markExpired();
          batchRepository.save(current);
        });
  }

  private void markStale(UUID userId, UUID batchId, String reason) {
    batchTransaction.executeWithoutResult(
        status -> {
          CategorizationBatch current = requireBatch(userId, batchId);
          current.markStale();
          batchRepository.save(current);
          auditService.record(
              userId,
              AuditEventType.CATEGORIZATION_BATCH_STALE,
              "categorization_batch",
              batchId,
              Map.of("reason", reason));
        });
  }

  private void resetFailedItems(UUID userId, UUID batchId) {
    batchTransaction.executeWithoutResult(
        status -> {
          for (CategorizationBatchItem item :
              itemRepository.findByUserIdAndBatchIdOrderByTransactionIdAsc(userId, batchId)) {
            if (item.getResult() == BatchItemResult.FAILED) {
              item.markPending();
              itemRepository.save(item);
            }
          }
        });
  }

  private void markRemainingStale(UUID userId, UUID batchId) {
    batchTransaction.executeWithoutResult(
        status -> {
          for (CategorizationBatchItem item :
              itemRepository.findByUserIdAndBatchIdOrderByTransactionIdAsc(userId, batchId)) {
            if (item.getResult() == BatchItemResult.PENDING) {
              item.markFailed(ErrorCode.BATCH_STALE);
              itemRepository.save(item);
            }
          }
        });
  }

  private void markItemFailed(UUID userId, UUID itemId, String code) {
    itemTransaction.executeWithoutResult(
        status ->
            itemRepository
                .findByIdAndUserId(itemId, userId)
                .ifPresent(
                    item -> {
                      item.markFailed(code);
                      itemRepository.save(item);
                    }));
  }

  private ApplySummary finishApply(UUID userId, UUID batchId, Instant now) {
    ApplySummary summary =
        batchTransaction.execute(
            status -> {
              CategorizationBatch current = requireBatch(userId, batchId);
              List<CategorizationBatchItem> items =
                  itemRepository.findByUserIdAndBatchIdOrderByTransactionIdAsc(userId, batchId);
              int applied =
                  (int)
                      items.stream()
                          .filter(item -> item.getResult() == BatchItemResult.APPLIED)
                          .count();
              int failed =
                  (int)
                      items.stream()
                          .filter(item -> item.getResult() == BatchItemResult.FAILED)
                          .count();
              current.markApplied(applied, failed, now, now.plus(properties.getUndoWindow()));
              batchRepository.save(current);
              return new ApplySummary(applied, failed);
            });
    return summary == null ? new ApplySummary(0, 0) : summary;
  }

  private static boolean isOptimisticLock(Throwable failure) {
    Throwable current = failure;
    while (current != null) {
      if (current instanceof OptimisticLockingFailureException
          || current instanceof jakarta.persistence.OptimisticLockException) {
        return true;
      }
      current = current.getCause();
    }
    return false;
  }

  private enum ApplyOutcome {
    APPLIED,
    FAILED,
    STALE
  }

  private record ApplySummary(int applied, int failed) {}

  @Transactional(noRollbackFor = ConflictException.class)
  public CategoryBatchView undo(UUID userId, UUID batchId) {
    requireEnabled();
    CategorizationBatch batch = requireBatch(userId, batchId);
    if (batch.getStatus() != BatchStatus.APPLIED && batch.getStatus() != BatchStatus.PARTIAL) {
      throw new ConflictException(
          ErrorCode.BATCH_UNDO_CONFLICT, "Somente um lote aplicado pode ser desfeito.");
    }
    Instant now = clock.now();
    if (batch.getUndoExpiresAt() == null || !now.isBefore(batch.getUndoExpiresAt())) {
      throw new ConflictException(ErrorCode.BATCH_UNDO_EXPIRED, "A janela de desfazer expirou.");
    }
    List<CategorizationBatchItem> items =
        itemRepository.findByUserIdAndBatchIdOrderByTransactionIdAsc(userId, batchId);
    Map<UUID, Transaction> transactions = load(userId, items);
    int reverted = 0;
    int skipped = 0;
    for (CategorizationBatchItem item : items) {
      if (item.getResult() != BatchItemResult.APPLIED) {
        continue;
      }
      Transaction transaction = transactions.get(item.getTransactionId());
      boolean versionChanged =
          transaction != null
              && item.getAppliedVersion() != null
              && !item.getAppliedVersion().equals(transaction.getVersion());
      if (batch.getMode() == BatchMode.ADD_TAG || batch.getMode() == BatchMode.REMOVE_TAG) {
        boolean desired = batch.getMode() == BatchMode.ADD_TAG;
        boolean current =
            transaction != null
                && transactionTagService.hasTag(
                    userId, transaction.getId(), batch.getTargetTagId());
        boolean stillApplied = transaction != null && !versionChanged && current == desired;
        if (!stillApplied) {
          item.markUndoSkipped(versionChanged ? "TRANSACTION_CHANGED" : "TAG_CHANGED");
          skipped++;
          itemRepository.save(item);
          continue;
        }
        boolean previous = Boolean.TRUE.equals(item.getPreviousTagPresent());
        if (previous) {
          try {
            tagService.requireOwned(userId, batch.getTargetTagId());
          } catch (com.deltafinance.shared.errors.ApiException missing) {
            // Nunca recriar uma tag removida; o vínculo não pode ser restaurado.
            item.markUndoSkipped("TAG_REMOVED");
            skipped++;
            itemRepository.save(item);
            continue;
          }
        }
        transactionTagService.restorePresence(
            userId, transaction.getId(), batch.getTargetTagId(), previous);
        item.markReverted();
        reverted++;
        itemRepository.save(item);
        continue;
      }
      if (batch.getMode() == BatchMode.SET_EXCLUDED) {
        boolean target = Boolean.TRUE.equals(batch.getTargetExcludedFromAnalysis());
        boolean stillApplied =
            transaction != null
                && !versionChanged
                && transaction.isExcludedFromAnalysis() == target;
        if (!stillApplied) {
          item.markUndoSkipped(versionChanged ? "TRANSACTION_CHANGED" : "ANALYSIS_CHANGED");
          skipped++;
          itemRepository.save(item);
          continue;
        }
        boolean previous = Boolean.TRUE.equals(item.getPreviousExcludedFromAnalysis());
        transaction.setExcludedFromAnalysis(previous);
        transaction.markEdited("excludedFromAnalysis");
        transactionRepository.saveAndFlush(transaction);
        recordExcludedCorrection(
            userId, transaction.getId(), target, previous, CorrectionOrigin.BATCH_UNDO, batchId);
        item.markReverted();
        reverted++;
        itemRepository.save(item);
        continue;
      }
      CategorySource appliedSource =
          batch.getMode() == BatchMode.RULE
              ? CategorySource.USER_RULE
              : CategorySource.USER_OVERRIDE;
      boolean stillApplied =
          transaction != null
              && !versionChanged
              && batch.getCategoryId().equals(transaction.getCategoryId())
              && transaction.getCategorySource() == appliedSource
              && (batch.getMode() != BatchMode.RULE
                  || (batch.getRuleId() != null
                      && batch.getRuleId().equals(transaction.getCategoryRuleId())
                      && java.util.Objects.equals(
                          batch.getRuleDefinitionVersion(), transaction.getCategoryRuleVersion())));
      if (!stillApplied) {
        item.markUndoSkipped(versionChanged ? "TRANSACTION_CHANGED" : "CATEGORY_CHANGED");
        skipped++;
        itemRepository.save(item);
        continue;
      }
      UUID previousCategory = item.getPreviousCategoryId();
      CategorySource previousSource = item.getPreviousCategorySource();
      transaction.setCategoryId(previousCategory);
      if (previousSource == CategorySource.USER_RULE) {
        if (item.getPreviousRuleId() == null || item.getPreviousRuleVersion() == null) {
          transaction.markUserOverride();
        } else {
          transaction.applyCategoryProvenance(
              CategorySource.USER_RULE, item.getPreviousRuleId(), item.getPreviousRuleVersion());
        }
      } else if (previousSource == null) {
        transaction.applyCategoryProvenance(null, null, null);
      } else {
        transaction.applyCategoryProvenance(previousSource, null, null);
      }
      // Um lote RULE é automático: desfazê-lo não deve converter a transação em override manual.
      if (batch.getMode() != BatchMode.RULE && previousSource != CategorySource.USER_RULE) {
        transaction.markEdited("category");
      }
      transactionRepository.saveAndFlush(transaction);
      recordCorrection(
          userId,
          transaction.getId(),
          batch.getCategoryId(),
          previousCategory,
          appliedSource,
          previousSource,
          CorrectionOrigin.BATCH_UNDO,
          previousSource == CategorySource.USER_RULE ? item.getPreviousRuleId() : null,
          batchId);
      item.markReverted();
      reverted++;
      itemRepository.save(item);
      eventPublisher.publishEvent(
          new TransactionFinancialChangedEvent(userId, transaction.getId()));
    }
    batch.markReverted(reverted, skipped, now);
    batchRepository.save(batch);
    auditService.record(
        userId,
        AuditEventType.CATEGORIZATION_BATCH_UNDONE,
        "categorization_batch",
        batchId,
        Map.of("reverted", reverted, "skipped", skipped));
    return view(batch, items, userId, List.of());
  }

  public CategoryBatchView get(UUID userId, UUID batchId) {
    CategorizationBatch batch = requireBatch(userId, batchId);
    return view(
        batch,
        itemRepository.findByUserIdAndBatchIdOrderByTransactionIdAsc(userId, batchId),
        userId,
        List.of());
  }

  public CursorPage<CategoryBatchView.Item> items(
      UUID userId, UUID batchId, com.deltafinance.shared.pagination.PageRequest pageRequest) {
    requireBatch(userId, batchId);
    List<CategorizationBatchItem> all =
        itemRepository.findByUserIdAndBatchIdOrderByTransactionIdAsc(userId, batchId);
    UUID cursor = decodeCursor(pageRequest.cursor());
    List<CategorizationBatchItem> filtered =
        all.stream()
            .filter(item -> cursor == null || item.getTransactionId().compareTo(cursor) > 0)
            .limit(pageRequest.limit() + 1L)
            .toList();
    boolean hasMore = filtered.size() > pageRequest.limit();
    List<CategorizationBatchItem> page =
        hasMore ? filtered.subList(0, pageRequest.limit()) : filtered;
    Map<UUID, Transaction> transactions = load(userId, page);
    Map<UUID, String> previousCategoryNames = loadCategoryNamesForItems(userId, page);
    List<CategoryBatchView.Item> items =
        page.stream()
            .map(
                item ->
                    itemView(
                        userId,
                        item,
                        transactions.get(item.getTransactionId()),
                        previousCategoryNames))
            .toList();
    String nextCursor =
        hasMore && !page.isEmpty() ? encodeCursor(page.getLast().getTransactionId()) : null;
    return hasMore ? CursorPage.of(items, nextCursor) : CursorPage.last(items);
  }

  private List<Transaction> candidates(
      UUID userId, BatchMode mode, CategoryBatchPreviewRequest request) {
    return switch (mode) {
      case SELECTION -> selection(userId, request);
      case ALL_FILTER -> filter(userId, request);
      case SIMILAR -> similar(userId, request);
      case RULE -> byRule(userId, request);
      case SET_EXCLUDED -> excludedCandidates(userId, request);
      case ADD_TAG, REMOVE_TAG -> tagCandidates(userId, request);
    };
  }

  private static boolean usesFilterSelection(BatchMode mode, CategoryBatchPreviewRequest request) {
    if (mode == BatchMode.ALL_FILTER) {
      return true;
    }
    return (mode == BatchMode.ADD_TAG || mode == BatchMode.REMOVE_TAG)
        && "ALL_FILTER".equals(selectionMode(request.selectionMode()));
  }

  private static String selectionMode(String value) {
    return value == null ? null : value.strip().toUpperCase(java.util.Locale.ROOT);
  }

  private void validateTagPreview(UUID userId, CategoryBatchPreviewRequest request) {
    if (request.targetTagId() == null) {
      throw new ValidationException("targetTagId", "Informe a tag-alvo do lote.");
    }
    if (request.categoryId() != null
        || request.ruleId() != null
        || request.referenceTransactionId() != null
        || request.targetExcludedFromAnalysis() != null) {
      throw new ValidationException(
          "mode", "Os modos de tag não aceitam categoria, regra, referência ou alvo de análise.");
    }
    String mode = selectionMode(request.selectionMode());
    if (!"SELECTION".equals(mode) && !"ALL_FILTER".equals(mode)) {
      throw new ValidationException("selectionMode", "Use SELECTION ou ALL_FILTER.");
    }
    if ("SELECTION".equals(mode)) {
      if (request.transactionIds() == null || request.transactionIds().isEmpty()) {
        throw new ValidationException("transactionIds", "Selecione ao menos uma transação.");
      }
      if (request.excludedTransactionIds() != null && !request.excludedTransactionIds().isEmpty()) {
        throw new ValidationException(
            "excludedTransactionIds", "Exceções só valem para toda a lista filtrada.");
      }
    } else if (request.transactionIds() != null && !request.transactionIds().isEmpty()) {
      throw new ValidationException(
          "transactionIds", "Selecione por IDs ou por filtro, não ambos.");
    }
  }

  private void validateTagTarget(UUID userId, BatchMode mode, UUID targetTagId) {
    if (mode == BatchMode.ADD_TAG) {
      // Acrescentar exige tag ativa; remover um vínculo de tag arquivada continua permitido.
      tagService.requireActive(userId, targetTagId);
    } else {
      tagService.requireOwned(userId, targetTagId);
    }
  }

  private void validateBatchTag(UUID userId, CategorizationBatch batch) {
    try {
      validateTagTarget(userId, batch.getMode(), batch.getTargetTagId());
    } catch (com.deltafinance.shared.errors.ApiException invalid) {
      markStale(userId, batch.getId(), "TAG_CHANGED");
      throw new ConflictException(
          ErrorCode.BATCH_STALE,
          "A tag-alvo mudou desde o preview. Gere outro preview antes de aplicar.");
    }
  }

  private List<Transaction> tagCandidates(UUID userId, CategoryBatchPreviewRequest request) {
    if ("SELECTION".equals(selectionMode(request.selectionMode()))) {
      List<UUID> ids = request.transactionIds().stream().distinct().toList();
      List<Transaction> all = transactionRepository.findByUserIdAndIdIn(userId, ids);
      if (all.size() != ids.size()) {
        // ID inexistente e ID de outro titular produzem a mesma resposta.
        throw new NotFoundException();
      }
      return all.stream()
          .filter(transaction -> transaction.getStatus() != TransactionStatus.SOURCE_REMOVED)
          .toList();
    }
    return filter(userId, request);
  }

  private void validateExcludedPreview(UUID userId, CategoryBatchPreviewRequest request) {
    if (request.targetExcludedFromAnalysis() == null) {
      throw new ValidationException(
          "targetExcludedFromAnalysis", "Informe o estado pretendido nas análises.");
    }
    if (request.categoryId() != null
        || request.ruleId() != null
        || request.referenceTransactionId() != null) {
      throw new ValidationException(
          "mode", "O modo SET_EXCLUDED não aceita categoria, regra ou transação de referência.");
    }
    String selectionMode = request.selectionMode();
    if (selectionMode == null || selectionMode.isBlank()) {
      throw new ValidationException("selectionMode", "Informe SELECTION ou ALL_FILTER.");
    }
    String normalized = selectionMode.strip().toUpperCase(java.util.Locale.ROOT);
    if (!"SELECTION".equals(normalized) && !"ALL_FILTER".equals(normalized)) {
      throw new ValidationException("selectionMode", "Use SELECTION ou ALL_FILTER.");
    }
    if ("SELECTION".equals(normalized)) {
      if (request.transactionIds() == null || request.transactionIds().isEmpty()) {
        throw new ValidationException("transactionIds", "Selecione ao menos uma transação.");
      }
      if (request.excludedTransactionIds() != null && !request.excludedTransactionIds().isEmpty()) {
        throw new ValidationException(
            "excludedTransactionIds", "Exceções só valem para toda a lista filtrada.");
      }
    } else if (request.transactionIds() != null && !request.transactionIds().isEmpty()) {
      throw new ValidationException(
          "transactionIds", "Selecione por IDs ou por filtro, não ambos.");
    }
  }

  private List<Transaction> excludedCandidates(UUID userId, CategoryBatchPreviewRequest request) {
    String selectionMode = request.selectionMode().strip().toUpperCase(java.util.Locale.ROOT);
    if ("SELECTION".equals(selectionMode)) {
      List<UUID> ids = request.transactionIds().stream().distinct().toList();
      List<Transaction> all = transactionRepository.findByUserIdAndIdIn(userId, ids);
      if (all.size() != ids.size()) {
        // ID inexistente e ID de outro titular produzem a mesma resposta.
        throw new NotFoundException();
      }
      return all.stream()
          .filter(transaction -> transaction.getStatus() != TransactionStatus.SOURCE_REMOVED)
          .toList();
    }
    return filter(userId, request);
  }

  private List<Transaction> byRule(UUID userId, CategoryBatchPreviewRequest request) {
    com.deltafinance.transactions.domain.CategorizationRule rule =
        ruleRepository
            .findByIdAndUserId(request.ruleId(), userId)
            .orElseThrow(NotFoundException::new);
    List<Transaction> all = transactionRepository.findByUserIdOrderByCreatedAtDesc(userId);
    List<Transaction> matches = new ArrayList<>();
    for (Transaction transaction : all) {
      if (matches.size() > properties.getBatchMaxCandidates()) {
        break;
      }
      if (transaction.getStatus() == TransactionStatus.SOURCE_REMOVED) {
        continue;
      }
      String description = description(userId, transaction);
      if (localCategorization.matches(userId, rule, transaction, description)) {
        matches.add(transaction);
      }
    }
    return matches;
  }

  private List<Transaction> selection(UUID userId, CategoryBatchPreviewRequest request) {
    if (request.transactionIds() == null || request.transactionIds().isEmpty()) {
      throw new ValidationException("transactionIds", "Selecione ao menos uma transação.");
    }
    return transactionRepository
        .findByUserIdAndIdIn(userId, request.transactionIds().stream().distinct().toList())
        .stream()
        .filter(transaction -> transaction.getStatus() != TransactionStatus.SOURCE_REMOVED)
        .toList();
  }

  private List<Transaction> filter(UUID userId, CategoryBatchPreviewRequest request) {
    if (request.q() != null && !request.q().isBlank()) {
      // O preview com termo executa a mesma consulta HMAC da busca; aplicar o mesmo limite de
      // frequência impede que o endpoint de lote contorne o limite da busca.
      searchRateLimiter.check(userId);
    }
    if (request.minAmount() != null
        && request.maxAmount() != null
        && request.minAmount().compareTo(request.maxAmount()) > 0) {
      throw new ValidationException(
          "minAmount", "O valor mínimo não pode ser maior que o valor máximo.");
    }
    boolean uncategorized = Boolean.TRUE.equals(request.uncategorized());
    String currency =
        searchQueryParser.validateFilters(
            uncategorized, request.categoryFilterId(), request.currency());
    StringBuilder sql =
        new StringBuilder("select t.id, t.posted_on from transaction t where t.user_id = ?");
    List<Object> args = new ArrayList<>();
    args.add(userId);
    sql.append(" and t.status <> 'SOURCE_REMOVED'");
    if (request.tagId() != null) {
      sql.append(
          " and exists (select 1 from transaction_tag tt"
              + " where tt.user_id = t.user_id and tt.transaction_id = t.id and tt.tag_id = ?)");
      args.add(request.tagId());
    }
    if (request.accountId() != null) {
      sql.append(" and t.account_id = ?");
      args.add(request.accountId());
    }
    if (uncategorized) {
      sql.append(" and t.category_id is null");
    } else if (request.categoryFilterId() != null) {
      sql.append(" and t.category_id = ?");
      args.add(request.categoryFilterId());
    }
    if (request.type() != null && !request.type().isBlank()) {
      sql.append(" and t.type = ?");
      args.add(parse(TransactionType.class, request.type(), "type").name());
    }
    if (request.status() != null && !request.status().isBlank()) {
      sql.append(" and t.status = ?");
      args.add(parse(TransactionStatus.class, request.status(), "status").name());
    }
    if (request.origin() != null && !request.origin().isBlank()) {
      sql.append(" and t.source = ?");
      args.add(parse(TransactionSource.class, request.origin(), "origin").name());
    }
    LocalDate from = request.from() == null ? LocalDate.of(1, 1, 1) : request.from();
    LocalDate to = request.to() == null ? LocalDate.of(9999, 12, 31) : request.to();
    sql.append(" and " + TransactionRepository.SQL_LIST_DATE + " between ? and ?");
    args.add(from);
    args.add(to);
    if (currency != null) {
      sql.append(" and t.currency = ?");
      args.add(currency);
    }
    if (request.excludedFromAnalysis() != null) {
      sql.append(" and t.excluded_from_analysis = ?");
      args.add(request.excludedFromAnalysis());
    }
    List<UUID> excluded =
        request.excludedTransactionIds() == null
            ? List.of()
            : request.excludedTransactionIds().stream()
                .filter(java.util.Objects::nonNull)
                .distinct()
                .toList();
    if (!excluded.isEmpty()) {
      sql.append(" and t.id not in (")
          .append(String.join(",", java.util.Collections.nCopies(excluded.size(), "?")))
          .append(")");
      args.addAll(excluded);
    }
    if (request.q() != null && !request.q().isBlank()) {
      SearchQueryParser.ParsedQuery parsed = searchQueryParser.parse(request.q(), request.prefix());
      List<Integer> versions =
          hmacService.availableIndexVersions(searchProperties.getMaxIndexVersions());
      if (versions.isEmpty()) {
        throw new ApiException(
            HttpStatus.SERVICE_UNAVAILABLE,
            ErrorCode.SEARCH_INDEX_UNAVAILABLE,
            "O índice de busca está indisponível.");
      }
      for (String term : parsed.terms()) {
        appendTerm(sql, args, userId, versions, term, parsed.prefix());
      }
    }

    boolean amountRange = request.minAmount() != null || request.maxAmount() != null;
    if (!amountRange) {
      StringBuilder pageSql = new StringBuilder(sql);
      List<Object> pageArgs = new ArrayList<>(args);
      pageSql.append(" order by t.posted_on desc, t.id desc limit ?");
      pageArgs.add(properties.getBatchMaxCandidates() + 1);
      List<UUID> ids = queryIds(pageSql.toString(), pageArgs);
      return transactionRepository.findByUserIdAndIdIn(userId, ids).stream().toList();
    }

    List<Transaction> matches = new ArrayList<>();
    Cursor scan = null;
    while (true) {
      StringBuilder pageSql = new StringBuilder(sql);
      List<Object> pageArgs = new ArrayList<>(args);
      if (scan != null) {
        pageSql.append(" and (t.posted_on < ? or (t.posted_on = ? and t.id < ?))");
        pageArgs.add(scan.postedOn());
        pageArgs.add(scan.postedOn());
        pageArgs.add(scan.id());
      }
      pageSql.append(" order by t.posted_on desc, t.id desc limit ?");
      pageArgs.add(SCAN_BATCH);
      List<IdRow> rows = queryIdRows(pageSql.toString(), pageArgs);
      if (rows.isEmpty()) {
        break;
      }
      Map<UUID, Transaction> loaded = loadByIds(userId, rows.stream().map(IdRow::id).toList());
      for (IdRow row : rows) {
        Transaction transaction = loaded.get(row.id());
        if (transaction == null) {
          continue;
        }
        BigDecimal amount =
            encryptedValueReader.readMoney(
                userId,
                "transaction",
                "amount_effective",
                transaction.getId(),
                transaction.getAmountEffectiveEnc());
        if (withinRange(amount, request.minAmount(), request.maxAmount())) {
          matches.add(transaction);
          if (matches.size() > properties.getBatchMaxCandidates()) {
            throw new ApiException(
                HttpStatus.UNPROCESSABLE_ENTITY,
                ErrorCode.BATCH_TOO_LARGE,
                "O lote excede "
                    + properties.getBatchMaxCandidates()
                    + " candidatos. Refine os filtros.");
          }
        }
      }
      if (rows.size() < SCAN_BATCH) {
        break;
      }
      IdRow last = rows.getLast();
      scan = new Cursor(last.postedOn(), last.id());
    }
    return matches;
  }

  private void appendTerm(
      StringBuilder sql,
      List<Object> args,
      UUID userId,
      List<Integer> versions,
      String term,
      boolean prefix) {
    boolean prefixable =
        prefix
            && term.length() >= SearchTextNormalizer.MIN_PREFIX_LENGTH
            && term.length() <= searchProperties.getMaxPrefixLength();
    sql.append(
        " and exists (select 1 from transaction_search_token st"
            + " where st.user_id = t.user_id and st.transaction_id = t.id and (");
    boolean needsOr = false;
    for (int version : versions) {
      byte[] exact = hmacService.searchToken(userId, version, term);
      if (needsOr) {
        sql.append(" or ");
      }
      needsOr = true;
      sql.append("(st.key_version = ? and st.token_kind = 'EXACT' and st.token_hmac = ?)");
      args.add(version);
      args.add(exact);
      if (prefixable) {
        sql.append(" or (st.key_version = ? and st.token_kind = 'PREFIX' and st.token_hmac = ?)");
        args.add(version);
        args.add(exact);
      }
    }
    sql.append("))");
  }

  private List<UUID> queryIds(String sql, List<Object> args) {
    return jdbcTemplate.query(sql, (rs, rowNum) -> rs.getObject("id", UUID.class), args.toArray());
  }

  private List<IdRow> queryIdRows(String sql, List<Object> args) {
    return jdbcTemplate.query(
        sql,
        (rs, rowNum) ->
            new IdRow(rs.getObject("id", UUID.class), rs.getObject("posted_on", LocalDate.class)),
        args.toArray());
  }

  private static boolean withinRange(BigDecimal value, BigDecimal min, BigDecimal max) {
    BigDecimal magnitude = value.abs();
    if (min != null && magnitude.compareTo(min.abs()) < 0) {
      return false;
    }
    return max == null || magnitude.compareTo(max.abs()) <= 0;
  }

  private record Cursor(LocalDate postedOn, UUID id) {}

  private record IdRow(UUID id, LocalDate postedOn) {}

  private String similarityCriterion(UUID userId, CategoryBatchPreviewRequest request) {
    if (request.referenceTransactionId() == null) {
      return null;
    }
    Transaction reference =
        transactionRepository
            .findByIdAndUserId(request.referenceTransactionId(), userId)
            .orElseThrow(NotFoundException::new);
    String description = description(userId, reference);
    String merchantPhrase = SearchTextNormalizer.merchantFromRaw(description);
    String normalized =
        merchantPhrase.isBlank()
            ? SearchTextNormalizer.normalize(description)
            : SearchTextNormalizer.normalize(merchantPhrase);
    return "Mesmo estabelecimento/descrição normalizada \""
        + normalized
        + "\", mesma conta e tipo "
        + reference.getType().name();
  }

  private List<Transaction> similar(UUID userId, CategoryBatchPreviewRequest request) {
    if (request.referenceTransactionId() == null) {
      throw new ValidationException("referenceTransactionId", "Informe a transação de referência.");
    }
    Transaction reference =
        transactionRepository
            .findByIdAndUserId(request.referenceTransactionId(), userId)
            .orElseThrow(NotFoundException::new);
    String phrase = SearchTextNormalizer.merchantFromRaw(description(userId, reference));
    String normalizedReference = SearchTextNormalizer.normalize(description(userId, reference));
    String normalizedPhrase =
        phrase.isBlank() ? normalizedReference : SearchTextNormalizer.normalize(phrase);
    List<Transaction> matches = new ArrayList<>();
    Cursor scan = null;
    while (true) {
      StringBuilder sql =
          new StringBuilder(
              "select id, posted_on from transaction where user_id = ? and account_id = ?"
                  + " and type = ? and status <> 'SOURCE_REMOVED' and id <> ?");
      List<Object> args = new ArrayList<>();
      args.add(userId);
      args.add(reference.getAccountId());
      args.add(reference.getType().name());
      args.add(reference.getId());
      if (scan != null) {
        sql.append(" and (posted_on < ? or (posted_on = ? and id < ?))");
        args.add(scan.postedOn());
        args.add(scan.postedOn());
        args.add(scan.id());
      }
      sql.append(" order by posted_on desc, id desc limit ?");
      args.add(SCAN_BATCH);
      List<IdRow> rows = queryIdRows(sql.toString(), args);
      if (rows.isEmpty()) {
        break;
      }
      Map<UUID, Transaction> loaded = loadByIds(userId, rows.stream().map(IdRow::id).toList());
      for (IdRow row : rows) {
        Transaction candidate = loaded.get(row.id());
        if (candidate == null) {
          continue;
        }
        String description = description(userId, candidate);
        String normalized = SearchTextNormalizer.normalize(description);
        String candidatePhrase = SearchTextNormalizer.merchant(normalized);
        if (containsPhrase(normalized, normalizedPhrase)
            || containsPhrase(candidatePhrase, normalizedPhrase)) {
          matches.add(candidate);
          if (matches.size() > properties.getBatchMaxCandidates()) {
            throw new ApiException(
                HttpStatus.UNPROCESSABLE_ENTITY,
                ErrorCode.BATCH_TOO_LARGE,
                "O lote excede "
                    + properties.getBatchMaxCandidates()
                    + " candidatos. Refine os filtros.");
          }
        }
      }
      if (rows.size() < SCAN_BATCH) {
        break;
      }
      IdRow last = rows.getLast();
      scan = new Cursor(last.postedOn(), last.id());
    }
    return matches;
  }

  private static boolean containsPhrase(String haystack, String phrase) {
    if (phrase == null || phrase.isBlank()) {
      return false;
    }
    String[] haystackTokens = haystack.split(" ");
    String[] phraseTokens = phrase.split(" ");
    outer:
    for (int start = 0; start + phraseTokens.length <= haystackTokens.length; start++) {
      for (int offset = 0; offset < phraseTokens.length; offset++) {
        if (!haystackTokens[start + offset].equals(phraseTokens[offset])) {
          continue outer;
        }
      }
      return true;
    }
    return false;
  }

  private Map<UUID, Transaction> load(UUID userId, List<CategorizationBatchItem> items) {
    List<UUID> ids = items.stream().map(CategorizationBatchItem::getTransactionId).toList();
    Map<UUID, Transaction> map = new HashMap<>();
    for (Transaction transaction : transactionRepository.findByUserIdAndIdIn(userId, ids)) {
      map.put(transaction.getId(), transaction);
    }
    return map;
  }

  private Map<UUID, Transaction> loadByIds(UUID userId, List<UUID> ids) {
    Map<UUID, Transaction> map = new HashMap<>();
    if (ids.isEmpty()) {
      return map;
    }
    for (Transaction transaction : transactionRepository.findByUserIdAndIdIn(userId, ids)) {
      map.put(transaction.getId(), transaction);
    }
    return map;
  }

  private Map<UUID, String> loadCategoryNamesForItems(
      UUID userId, List<CategorizationBatchItem> items) {
    List<UUID> categoryIds =
        items.stream()
            .map(CategorizationBatchItem::getPreviousCategoryId)
            .filter(java.util.Objects::nonNull)
            .distinct()
            .toList();
    if (categoryIds.isEmpty()) {
      return Map.of();
    }
    Map<UUID, String> names = new HashMap<>();
    for (Category category : categoryRepository.findByUserIdAndIdIn(userId, categoryIds)) {
      encryptedValueReader
          .tryRead(userId, "category", "name", category.getId(), category.getNameEnc())
          .ifPresent(name -> names.put(category.getId(), name));
    }
    return names;
  }

  private static boolean alreadyApplied(
      Transaction transaction, UUID categoryId, UUID ruleId, Integer ruleVersion) {
    return transaction != null
        && categoryId.equals(transaction.getCategoryId())
        && transaction.getCategorySource() == CategorySource.USER_RULE
        && java.util.Objects.equals(ruleId, transaction.getCategoryRuleId())
        && java.util.Objects.equals(ruleVersion, transaction.getCategoryRuleVersion());
  }

  private void recordCorrection(
      UUID userId,
      UUID transactionId,
      UUID previousCategory,
      UUID nextCategory,
      CategorySource sourceBefore,
      CategorySource sourceAfter,
      CorrectionOrigin origin,
      UUID ruleId,
      UUID batchId) {
    UUID correctionId = UUID.randomUUID();
    TransactionCorrection correction =
        new TransactionCorrection(
            correctionId,
            userId,
            transactionId,
            "category",
            previousCategory == null
                ? null
                : cryptoService.encrypt(
                    previousCategory.toString(),
                    new CryptoContext(userId, CORRECTION_TABLE, "old_value", correctionId)),
            nextCategory == null
                ? null
                : cryptoService.encrypt(
                    nextCategory.toString(),
                    new CryptoContext(userId, CORRECTION_TABLE, "new_value", correctionId)),
            clock.now());
    correction.withCategoryProvenance(
        origin, previousCategory, nextCategory, sourceBefore, sourceAfter, ruleId, batchId);
    correctionRepository.save(correction);
  }

  private void recordExcludedCorrection(
      UUID userId,
      UUID transactionId,
      boolean previous,
      boolean next,
      CorrectionOrigin origin,
      UUID batchId) {
    UUID correctionId = UUID.randomUUID();
    TransactionCorrection correction =
        new TransactionCorrection(
            correctionId,
            userId,
            transactionId,
            "excludedFromAnalysis",
            encryptCorrectionValue(correctionId, userId, "old_value", Boolean.toString(previous)),
            encryptCorrectionValue(correctionId, userId, "new_value", Boolean.toString(next)),
            clock.now());
    correction.withOriginAndBatch(origin, batchId);
    correctionRepository.save(correction);
  }

  private byte[] encryptCorrectionValue(
      UUID correctionId, UUID userId, String column, String value) {
    return cryptoService.encrypt(
        value, new CryptoContext(userId, CORRECTION_TABLE, column, correctionId));
  }

  private CategoryBatchView view(
      CategorizationBatch batch,
      List<CategorizationBatchItem> items,
      UUID userId,
      List<CategoryBatchView.Conflict> conflicts) {
    return view(batch, items, userId, conflicts, null, null, null, null, null, null);
  }

  private CategoryBatchView view(
      CategorizationBatch batch,
      List<CategorizationBatchItem> items,
      UUID userId,
      List<CategoryBatchView.Conflict> conflicts,
      Map<UUID, Transaction> knownTransactions,
      List<CategoryBatchView.Group> precomputedCurrencies,
      List<CategoryBatchView.Group> precomputedStatuses,
      List<CategoryBatchView.Group> precomputedTypes,
      String similarityCriterion,
      SearchCoverage coverage) {
    Map<UUID, Transaction> transactions =
        knownTransactions != null ? knownTransactions : load(userId, items);
    List<CategorizationBatchItem> sampleItems = items.stream().limit(50).toList();
    Map<UUID, String> previousCategoryNames = loadCategoryNamesForItems(userId, sampleItems);
    List<CategoryBatchView.Item> sample =
        sampleItems.stream()
            .map(
                item ->
                    itemView(
                        userId,
                        item,
                        transactions.get(item.getTransactionId()),
                        previousCategoryNames))
            .toList();
    Map<String, BigDecimal> currencyTotals = new HashMap<>();
    Map<String, Integer> currencyCounts = new HashMap<>();
    Map<String, Integer> statusCounts = new HashMap<>();
    Map<String, Integer> typeCounts = new HashMap<>();
    Map<String, Integer> natureCounts = new HashMap<>();
    java.util.Set<UUID> natureCategoryIds =
        items.stream()
            .map(CategorizationBatchItem::getPreviousCategoryId)
            .filter(java.util.Objects::nonNull)
            .collect(java.util.stream.Collectors.toSet());
    Map<UUID, CategoryKind> natureKinds = new HashMap<>();
    if (!natureCategoryIds.isEmpty()) {
      for (Category category : categoryRepository.findByUserIdAndIdIn(userId, natureCategoryIds)) {
        natureKinds.put(category.getId(), category.getKind());
      }
    }
    for (CategorizationBatchItem item : items) {
      CategoryKind kind =
          item.getPreviousCategoryId() == null
              ? null
              : natureKinds.get(item.getPreviousCategoryId());
      natureCounts.merge(kind == null ? "SEM_CATEGORIA" : kind.name(), 1, Integer::sum);
    }
    int overrideCount = 0;
    int incompatibleCount = 0;
    for (CategorizationBatchItem item : items) {
      if (item.getPreviousCategorySource() == CategorySource.USER_OVERRIDE) {
        overrideCount++;
      }
      if (ErrorCode.CATEGORY_NATURE_CONFLICT.equals(item.getErrorCode())
          || "RULE_CONFLICT".equals(item.getErrorCode())) {
        incompatibleCount++;
      }
      if (precomputedCurrencies != null) {
        continue;
      }
      Transaction transaction = transactions.get(item.getTransactionId());
      if (transaction == null) {
        continue;
      }
      String currency = transaction.getCurrency();
      if (currency != null) {
        currencyCounts.merge(currency, 1, Integer::sum);
        encryptedValueReader
            .tryReadMoney(
                userId,
                "transaction",
                "amount_effective",
                transaction.getId(),
                transaction.getAmountEffectiveEnc())
            .ifPresent(
                amount ->
                    currencyTotals.merge(currency, amount.abs(), (left, right) -> left.add(right)));
      }
      statusCounts.merge(transaction.getStatus().name(), 1, Integer::sum);
      typeCounts.merge(transaction.getType().name(), 1, Integer::sum);
    }
    List<CategoryBatchView.Group> currencies =
        precomputedCurrencies != null
            ? precomputedCurrencies
            : groupList(currencyCounts, currencyTotals);
    List<CategoryBatchView.Group> statuses =
        precomputedStatuses != null ? precomputedStatuses : groupList(statusCounts, Map.of());
    List<CategoryBatchView.Group> types =
        precomputedTypes != null ? precomputedTypes : groupList(typeCounts, Map.of());
    Category category =
        batch.getCategoryId() == null
            ? null
            : categoryRepository.findByIdAndUserId(batch.getCategoryId(), userId).orElse(null);
    String categoryName =
        category == null
            ? null
            : encryptedValueReader
                .tryRead(userId, "category", "name", category.getId(), category.getNameEnc())
                .orElse(null);
    return new CategoryBatchView(
        batch.getId(),
        batch.getMode().name(),
        batch.getStatus().name(),
        batch.getCategoryId(),
        categoryName,
        batch.getRuleId(),
        batch.getRuleDefinitionVersion(),
        batch.getCandidateCount(),
        batch.getAffectedCount(),
        batch.getProtectedCount(),
        overrideCount,
        incompatibleCount,
        batch.getMode() == BatchMode.RULE
            ? List.of("category", "categorySource", "categoryRuleId", "categoryRuleVersion")
            : batch.getMode() == BatchMode.SET_EXCLUDED
                ? List.of("excludedFromAnalysis")
                : batch.getMode() == BatchMode.ADD_TAG || batch.getMode() == BatchMode.REMOVE_TAG
                    ? List.of("tags")
                    : List.of("category", "categorySource"),
        batch.getAppliedCount(),
        batch.getFailedCount(),
        batch.getCreatedAt(),
        batch.getPreviewExpiresAt(),
        batch.getAppliedAt(),
        batch.getUndoExpiresAt(),
        batch.getRevertedAt(),
        similarityCriterion,
        coverage,
        currencies,
        statuses,
        types,
        groupList(natureCounts, Map.of()),
        conflicts,
        sample,
        batch.getTargetExcludedFromAnalysis(),
        batch.getTargetTagId());
  }

  private CategoryBatchView.Item itemView(
      UUID userId,
      CategorizationBatchItem item,
      Transaction transaction,
      Map<UUID, String> previousCategoryNames) {
    String description = null;
    String amount = null;
    String currency = null;
    String status = null;
    String type = null;
    String postedOn = null;
    String accountName = null;
    if (transaction != null) {
      description = description(userId, transaction);
      amount =
          encryptedValueReader
              .tryReadMoney(
                  userId,
                  "transaction",
                  "amount_effective",
                  transaction.getId(),
                  transaction.getAmountEffectiveEnc())
              .map(BigDecimal::toPlainString)
              .orElse(null);
      currency = transaction.getCurrency();
      status = transaction.getStatus().name();
      type = transaction.getType().name();
      postedOn = transaction.getPostedOn().toString();
      FinancialAccount account =
          accountRepository.findByIdAndUserId(transaction.getAccountId(), userId).orElse(null);
      accountName =
          account == null
              ? null
              : encryptedValueReader
                  .tryRead(
                      userId, "financial_account", "alias", account.getId(), account.getAliasEnc())
                  .orElse(null);
    }
    return new CategoryBatchView.Item(
        item.getTransactionId(),
        item.getPreviousCategoryId(),
        item.getPreviousCategoryId() == null
            ? null
            : previousCategoryNames.get(item.getPreviousCategoryId()),
        item.getPreviousCategorySource() == null ? null : item.getPreviousCategorySource().name(),
        item.getPreviousRuleId(),
        item.getPreviousRuleVersion(),
        item.getExpectedVersion(),
        item.getAppliedCategoryId(),
        item.getResult().name(),
        item.getErrorCode(),
        description,
        accountName,
        amount,
        currency,
        status,
        type,
        postedOn,
        item.getPreviousExcludedFromAnalysis(),
        item.getPreviousTagPresent());
  }

  private String description(UUID userId, Transaction transaction) {
    return encryptedValueReader.read(
        userId,
        "transaction",
        "description_effective",
        transaction.getId(),
        transaction.getDescriptionEffectiveEnc());
  }

  private CategorizationBatch requireBatch(UUID userId, UUID batchId) {
    return batchRepository.findByIdAndUserId(batchId, userId).orElseThrow(NotFoundException::new);
  }

  private void requireEnabled() {
    if (!properties.isEnabled()) {
      throw new ApiException(
          HttpStatus.SERVICE_UNAVAILABLE,
          ErrorCode.CONFLICT,
          "A categorização em lote está desabilitada.");
    }
  }

  private static BatchMode parseMode(String value) {
    if (value == null || value.isBlank()) {
      throw new ValidationException("mode", "Informe o modo do lote.");
    }
    try {
      return BatchMode.valueOf(value.strip().toUpperCase(java.util.Locale.ROOT));
    } catch (IllegalArgumentException exception) {
      throw new ValidationException("mode", "Modo de lote inválido.");
    }
  }

  private static <E extends Enum<E>> E parse(Class<E> type, String value, String field) {
    try {
      return Enum.valueOf(type, value.strip().toUpperCase(java.util.Locale.ROOT));
    } catch (IllegalArgumentException exception) {
      throw new ValidationException(field, "Valor inválido para " + field + ".");
    }
  }

  private static UUID decodeCursor(String cursor) {
    if (cursor == null || cursor.isBlank()) {
      return null;
    }
    try {
      return UUID.fromString(
          new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8));
    } catch (RuntimeException exception) {
      throw new ValidationException("cursor", "Cursor inválido.");
    }
  }

  private static String encodeCursor(UUID transactionId) {
    return Base64.getUrlEncoder()
        .withoutPadding()
        .encodeToString(transactionId.toString().getBytes(StandardCharsets.UTF_8));
  }
}
