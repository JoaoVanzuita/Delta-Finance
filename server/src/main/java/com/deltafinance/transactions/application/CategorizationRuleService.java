package com.deltafinance.transactions.application;

import com.deltafinance.accounts.domain.FinancialAccount;
import com.deltafinance.accounts.domain.FinancialAccountRepository;
import com.deltafinance.categories.application.CategoryService;
import com.deltafinance.categories.domain.Category;
import com.deltafinance.categories.domain.CategoryRepository;
import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.shared.errors.ConflictException;
import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.api.CategorizationRuleRequest;
import com.deltafinance.transactions.api.CategorizationRuleView;
import com.deltafinance.transactions.config.CategorizationProperties;
import com.deltafinance.transactions.domain.CategorizationRule;
import com.deltafinance.transactions.domain.CategorizationRuleRepository;
import com.deltafinance.transactions.domain.CategorySource;
import com.deltafinance.transactions.domain.CorrectionOrigin;
import com.deltafinance.transactions.domain.RuleMatcherKind;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionCorrection;
import com.deltafinance.transactions.domain.TransactionCorrectionRepository;
import com.deltafinance.transactions.domain.TransactionRepository;
import com.deltafinance.transactions.domain.TransactionType;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * CRUD lógico, preview e reversão de regras locais.
 *
 * <p>Nome e condição são cifrados; a regra é escopada ao usuário. Exclusão é lógica e mantém a
 * classificação existente explicável. Aplicação retroativa só ocorre via lote confirmado.
 */
@Service
public class CategorizationRuleService {

  private static final String TABLE = "categorization_rule";

  private final CategorizationRuleRepository ruleRepository;
  private final CategoryService categoryService;
  private final CategoryNatureGuard natureGuard;
  private final CategoryRepository categoryRepository;
  private final CryptoService cryptoService;
  private final EncryptedValueReader encryptedValueReader;
  private final AuditService auditService;
  private final CategorizationProperties properties;
  private final TransactionRepository transactionRepository;
  private final TransactionCorrectionRepository correctionRepository;
  private final JdbcTemplate jdbcTemplate;
  private final Clock clock;
  private final CategoryBatchService batchService;
  private final FinancialAccountRepository accountRepository;
  private final ImportCategoryResolver categoryResolver;
  private final ApplicationEventPublisher eventPublisher;

  public CategorizationRuleService(
      CategorizationRuleRepository ruleRepository,
      CategoryService categoryService,
      CategoryNatureGuard natureGuard,
      CategoryRepository categoryRepository,
      CryptoService cryptoService,
      EncryptedValueReader encryptedValueReader,
      AuditService auditService,
      CategorizationProperties properties,
      TransactionRepository transactionRepository,
      TransactionCorrectionRepository correctionRepository,
      JdbcTemplate jdbcTemplate,
      CategoryBatchService batchService,
      FinancialAccountRepository accountRepository,
      ImportCategoryResolver categoryResolver,
      ApplicationEventPublisher eventPublisher,
      Clock clock) {
    this.ruleRepository = ruleRepository;
    this.categoryService = categoryService;
    this.natureGuard = natureGuard;
    this.categoryRepository = categoryRepository;
    this.cryptoService = cryptoService;
    this.encryptedValueReader = encryptedValueReader;
    this.auditService = auditService;
    this.properties = properties;
    this.transactionRepository = transactionRepository;
    this.correctionRepository = correctionRepository;
    this.jdbcTemplate = jdbcTemplate;
    this.batchService = batchService;
    this.accountRepository = accountRepository;
    this.categoryResolver = categoryResolver;
    this.eventPublisher = eventPublisher;
    this.clock = clock;
  }

  @Transactional
  public CategorizationRuleView create(UUID userId, CategorizationRuleRequest request) {
    requireEnabled();
    boolean active = request.active() == null || request.active();
    if (active
        && ruleRepository.countByUserIdAndActiveTrueAndDeletedAtIsNull(userId)
            >= properties.getMaxActiveRules()) {
      throw new ConflictException(
          ErrorCode.RULE_TOO_MANY,
          "O limite de " + properties.getMaxActiveRules() + " regras ativas foi atingido.");
    }
    ValidatedRule validated = validate(userId, request);
    UUID id = UUID.randomUUID();
    CategorizationRule rule =
        new CategorizationRule(
            id,
            userId,
            encrypt(userId, id, "name", validated.name()),
            validated.matcherKind(),
            validated.matcherValue() == null
                ? null
                : encrypt(userId, id, "matcher_value", validated.matcherValue()),
            validated.categoryId(),
            validated.accountId(),
            validated.transactionType(),
            validated.priority());
    if (!active) {
      rule.deactivate();
    }
    ruleRepository.save(rule);
    auditService.record(userId, AuditEventType.CATEGORIZATION_RULE_CREATED, TABLE, id);
    return view(userId, rule);
  }

  @Transactional
  public CategorizationRuleView update(
      UUID userId, UUID ruleId, CategorizationRuleRequest request) {
    requireEnabled();
    CategorizationRule rule = requireRule(userId, ruleId);
    if (rule.getDeletedAt() != null) {
      throw new NotFoundException();
    }
    if (Boolean.TRUE.equals(request.active()) && !rule.isActive()) {
      ensureActiveLimit(userId);
    }
    boolean allowInactiveCategory =
        Boolean.FALSE.equals(request.active())
            && request.categoryId() != null
            && request.categoryId().equals(rule.getCategoryId());
    ValidatedRule validated = validate(userId, request, allowInactiveCategory);
    String previousMatcherValue =
        rule.getMatcherKind() == null
            ? null
            : encryptedValueReader
                .tryRead(userId, TABLE, "matcher_value", rule.getId(), rule.getMatcherValueEnc())
                .orElse(null);
    boolean matcherValueChanged =
        !java.util.Objects.equals(previousMatcherValue, validated.matcherValue());
    rule.updateDefinition(
        encrypt(userId, rule.getId(), "name", validated.name()),
        validated.matcherKind(),
        validated.matcherValue() == null
            ? null
            : encrypt(userId, rule.getId(), "matcher_value", validated.matcherValue()),
        matcherValueChanged,
        validated.categoryId(),
        validated.accountId(),
        validated.transactionType(),
        validated.priority());
    if (request.active() != null) {
      if (request.active()) {
        rule.activate();
      } else {
        rule.deactivate();
      }
    }
    ruleRepository.save(rule);
    auditService.record(userId, AuditEventType.CATEGORIZATION_RULE_UPDATED, TABLE, ruleId);
    return view(userId, rule);
  }

  public List<CategorizationRuleView> list(UUID userId) {
    return ruleRepository.findByUserIdOrderByPriorityDescCreatedAtAscIdAsc(userId).stream()
        .filter(rule -> rule.getDeletedAt() == null)
        .map(rule -> view(userId, rule))
        .toList();
  }

  public CategorizationRuleView get(UUID userId, UUID ruleId) {
    return view(userId, requireRule(userId, ruleId));
  }

  @Transactional
  public CategorizationRuleView deactivate(UUID userId, UUID ruleId) {
    requireEnabled();
    CategorizationRule rule = requireRule(userId, ruleId);
    rule.deactivate();
    ruleRepository.save(rule);
    auditService.record(userId, AuditEventType.CATEGORIZATION_RULE_DEACTIVATED, TABLE, ruleId);
    return view(userId, rule);
  }

  @Transactional
  public CategorizationRuleView activate(UUID userId, UUID ruleId) {
    requireEnabled();
    CategorizationRule rule = requireRule(userId, ruleId);
    if (!rule.isActive()) {
      ensureActiveLimit(userId);
      validateForActivation(userId, rule);
    }
    rule.activate();
    ruleRepository.save(rule);
    auditService.record(userId, AuditEventType.CATEGORIZATION_RULE_REACTIVATED, TABLE, ruleId);
    return view(userId, rule);
  }

  @Transactional
  public void delete(UUID userId, UUID ruleId) {
    requireEnabled();
    CategorizationRule rule = requireRule(userId, ruleId);
    rule.deleteLogically();
    ruleRepository.save(rule);
    auditService.record(userId, AuditEventType.CATEGORIZATION_RULE_DEACTIVATED, TABLE, ruleId);
  }

  /**
   * Reverte somente transações ainda classificadas por esta regra/versão. Overrides e decisões
   * posteriores permanecem intactos; cada reversão é auditada.
   */
  @Transactional
  public int revert(UUID userId, UUID ruleId) {
    requireEnabled();
    CategorizationRule rule = requireRule(userId, ruleId);
    List<Transaction> candidates =
        transactionRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
            .filter(
                transaction ->
                    transaction.getCategorySource() == CategorySource.USER_RULE
                        && ruleId.equals(transaction.getCategoryRuleId())
                        && transaction.getCategoryRuleVersion() != null
                        && transaction.getCategoryRuleVersion() == rule.getDefinitionVersion())
            .toList();
    Map<String, UUID> categoryCache = new HashMap<>();
    int reverted = 0;
    for (Transaction transaction : candidates) {
      UUID previous = transaction.getCategoryId();
      RestoredClassification restored = previousFromBatch(userId, transaction.getId(), ruleId);
      if (restored == null) {
        CategoryResolution fallback = previousClassification(userId, transaction, categoryCache);
        restored =
            new RestoredClassification(
                fallback.categoryId(), fallback.source(), fallback.ruleId(), null);
      }
      UUID nextCategory = restored.categoryId();
      CategorySource nextSource = restored.source();
      UUID nextRuleId = restored.ruleId();
      Integer nextRuleVersion = restored.ruleVersion();
      if (nextSource == CategorySource.USER_RULE
          && (nextRuleId == null || nextRuleVersion == null)) {
        nextSource = null;
        nextRuleId = null;
        nextRuleVersion = null;
      }
      if (nextCategory != null
          && categoryRepository
              .findByIdAndUserId(nextCategory, userId)
              .map(category -> !category.isActive())
              .orElse(true)) {
        nextCategory = null;
        nextSource = null;
        nextRuleId = null;
        nextRuleVersion = null;
      }
      transaction.setCategoryId(nextCategory);
      if (nextSource == null) {
        transaction.applyCategoryProvenance(null, null, null);
        transaction.markEdited("category");
      } else {
        transaction.applyCategoryProvenance(nextSource, nextRuleId, nextRuleVersion);
      }
      transactionRepository.saveAndFlush(transaction);
      UUID correctionId = UUID.randomUUID();
      TransactionCorrection correction =
          new TransactionCorrection(
              correctionId,
              userId,
              transaction.getId(),
              "category",
              previous == null
                  ? null
                  : cryptoService.encrypt(
                      previous.toString(),
                      new CryptoContext(
                          userId, "transaction_correction", "old_value", correctionId)),
              nextCategory == null
                  ? null
                  : cryptoService.encrypt(
                      nextCategory.toString(),
                      new CryptoContext(
                          userId, "transaction_correction", "new_value", correctionId)),
              clock.now());
      correction.withCategoryProvenance(
          CorrectionOrigin.RULE_REVERT,
          previous,
          nextCategory,
          CategorySource.USER_RULE,
          nextSource,
          ruleId,
          null);
      correctionRepository.save(correction);
      eventPublisher.publishEvent(
          new TransactionFinancialChangedEvent(userId, transaction.getId()));
      reverted++;
    }
    auditService.record(
        userId,
        AuditEventType.CATEGORIZATION_RULE_REVERTED,
        TABLE,
        ruleId,
        Map.of("reverted", reverted));
    return reverted;
  }

  /**
   * Recupera a classificação anterior exata de uma aplicação retroativa da regra. O item de lote
   * guarda categoria/origem/regra/versão anteriores e é a fonte de verdade para reverter sem perder
   * um override ou outra regra.
   */
  private RestoredClassification previousFromBatch(UUID userId, UUID transactionId, UUID ruleId) {
    List<RestoredClassification> rows =
        jdbcTemplate.query(
            """
            select i.previous_category_id, i.previous_category_source, i.previous_rule_id,
                   i.previous_rule_version
              from categorization_batch_item i
              join categorization_batch b
                on b.id = i.batch_id and b.user_id = i.user_id
             where i.user_id = ? and i.transaction_id = ? and i.result = 'APPLIED'
               and b.mode = 'RULE' and b.rule_id = ?
               and b.status in ('APPLIED', 'PARTIAL', 'REVERTED', 'PARTIAL_REVERTED')
             order by b.applied_at desc nulls last, i.updated_at desc, i.id desc
             limit 1
            """,
            (rs, rowNum) -> {
              String source = rs.getString("previous_category_source");
              return new RestoredClassification(
                  rs.getObject("previous_category_id", UUID.class),
                  source == null ? null : CategorySource.valueOf(source),
                  rs.getObject("previous_rule_id", UUID.class),
                  rs.getObject("previous_rule_version", Integer.class));
            },
            userId,
            transactionId,
            ruleId);
    return rows.isEmpty() ? null : rows.getFirst();
  }

  private CategoryResolution previousClassification(
      UUID userId, Transaction transaction, Map<String, UUID> categoryCache) {
    FinancialAccount account =
        accountRepository.findByIdAndUserId(transaction.getAccountId(), userId).orElse(null);
    if (account == null) {
      return CategoryResolution.legacy(null, null);
    }
    String description =
        encryptedValueReader
            .tryRead(
                userId,
                "transaction",
                "description_effective",
                transaction.getId(),
                transaction.getDescriptionEffectiveEnc())
            .orElse("");
    String providerCategory =
        encryptedValueReader
            .tryRead(
                userId,
                "transaction",
                "provider_category",
                transaction.getId(),
                transaction.getProviderCategoryEnc())
            .orElse(null);
    BigDecimal amount =
        encryptedValueReader
            .tryReadMoney(
                userId,
                "transaction",
                "amount_effective",
                transaction.getId(),
                transaction.getAmountEffectiveEnc())
            .orElse(BigDecimal.ZERO);
    return categoryResolver.resolve(
        userId,
        account,
        transaction.getType(),
        amount,
        providerCategory,
        description,
        null,
        categoryCache);
  }

  public CategorizationRule requireRule(UUID userId, UUID ruleId) {
    return ruleRepository.findByIdAndUserId(ruleId, userId).orElseThrow(NotFoundException::new);
  }

  private void ensureActiveLimit(UUID userId) {
    if (ruleRepository.countByUserIdAndActiveTrueAndDeletedAtIsNull(userId)
        >= properties.getMaxActiveRules()) {
      throw new ConflictException(
          ErrorCode.RULE_TOO_MANY,
          "O limite de " + properties.getMaxActiveRules() + " regras ativas foi atingido.");
    }
  }

  /** Executa o dry-run da regra via lote, sem alterar transações. */
  public com.deltafinance.transactions.api.CategoryBatchView previewRule(UUID userId, UUID ruleId) {
    requireEnabled();
    CategorizationRule rule = requireRule(userId, ruleId);
    return batchService.preview(
        userId,
        new com.deltafinance.transactions.api.CategoryBatchPreviewRequest(
            "RULE",
            rule.getCategoryId(),
            null,
            null,
            ruleId,
            rule.getAccountId(),
            null,
            null,
            rule.getTransactionType() == null ? null : rule.getTransactionType().name(),
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null));
  }

  private ValidatedRule validate(UUID userId, CategorizationRuleRequest request) {
    return validate(userId, request, false);
  }

  private ValidatedRule validate(
      UUID userId, CategorizationRuleRequest request, boolean allowInactiveCategory) {
    String name = requireText(request.name(), "name", 120, "Informe o nome da regra.");
    RuleMatcherKind matcherKind = parseMatcher(request.matcherKind());
    String matcherValue = request.matcherValue() == null ? null : request.matcherValue().strip();
    if (matcherKind != null) {
      if (matcherValue == null || matcherValue.isBlank() || matcherValue.length() > 120) {
        throw new ValidationException(
            "matcherValue", "A condição deve ter entre 1 e 120 caracteres.");
      }
      matcherValue = SearchTextNormalizer.normalize(matcherValue);
      if (matcherValue.isBlank()) {
        throw new ValidationException("matcherValue", "A condição é inválida.");
      }
      if (matcherKind == RuleMatcherKind.TOKEN) {
        List<String> tokens = SearchTextNormalizer.tokens(matcherValue);
        if (tokens.size() != 1 || !tokens.getFirst().equals(matcherValue)) {
          throw new ApiException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCode.RULE_INVALID_MATCHER,
              "A condição de palavra exata deve ser um único token de 2 a 64 caracteres.");
        }
      }
    } else if (matcherValue != null && !matcherValue.isBlank()) {
      throw new ValidationException(
          "matcherKind", "Informe o tipo da condição para usar um valor.");
    }
    UUID categoryId = request.categoryId();
    if (categoryId == null) {
      throw new ValidationException("categoryId", "Informe a categoria de destino.");
    }
    TransactionType transactionType = parseType(request.transactionType());
    if (transactionType == TransactionType.TRANSFER) {
      if (!allowInactiveCategory) {
        try {
          natureGuard.validateForType(userId, transactionType, categoryId);
        } catch (ApiException conflict) {
          if (ErrorCode.CATEGORY_NATURE_CONFLICT.equals(conflict.code())) {
            throw new ApiException(
                HttpStatus.UNPROCESSABLE_ENTITY,
                ErrorCode.CATEGORY_NATURE_CONFLICT,
                "A categoria não é compatível com transferências.");
          }
          throw conflict;
        }
      } else {
        requireOwnedCategory(userId, categoryId);
      }
    } else if (!allowInactiveCategory) {
      categoryService.requireActiveForCategorization(userId, categoryId);
    } else {
      requireOwnedCategory(userId, categoryId);
    }
    if (request.accountId() != null) {
      Long accounts =
          jdbcTemplate.queryForObject(
              "select count(*) from financial_account where user_id = ? and id = ?",
              Long.class,
              userId,
              request.accountId());
      if (accounts == null || accounts == 0) {
        throw new NotFoundException();
      }
    }
    if (matcherKind == null && request.accountId() == null && transactionType == null) {
      throw new ConflictException(
          ErrorCode.RULE_NO_CONDITION, "A regra precisa de ao menos uma condição.");
    }
    int priority = request.priority() == null ? 500 : request.priority();
    if (priority < 0 || priority > 1000) {
      throw new ValidationException("priority", "A prioridade deve estar entre 0 e 1000.");
    }
    return new ValidatedRule(
        name,
        matcherKind,
        matcherValue,
        categoryId,
        request.accountId(),
        transactionType,
        priority);
  }

  private void validateForActivation(UUID userId, CategorizationRule rule) {
    Category category =
        categoryService.requireActiveForCategorization(userId, rule.getCategoryId());
    if (rule.getTransactionType() == TransactionType.TRANSFER
        && (category.getKind() == com.deltafinance.categories.domain.CategoryKind.INCOME
            || category.getKind() == com.deltafinance.categories.domain.CategoryKind.EXPENSE)) {
      throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCode.CATEGORY_NATURE_CONFLICT,
          "A categoria não é compatível com transferências.");
    }
  }

  private void requireOwnedCategory(UUID userId, UUID categoryId) {
    categoryRepository.findByIdAndUserId(categoryId, userId).orElseThrow(NotFoundException::new);
  }

  private CategorizationRuleView view(UUID userId, CategorizationRule rule) {
    String name =
        encryptedValueReader
            .tryRead(userId, TABLE, "name", rule.getId(), rule.getNameEnc())
            .orElse("Regra sem nome");
    String matcherValue =
        rule.getMatcherKind() == null
            ? null
            : encryptedValueReader
                .tryRead(userId, TABLE, "matcher_value", rule.getId(), rule.getMatcherValueEnc())
                .orElse(null);
    String categoryName =
        categoryRepository
            .findByIdAndUserId(rule.getCategoryId(), userId)
            .map(Category::getNameEnc)
            .flatMap(
                value ->
                    encryptedValueReader.tryRead(
                        userId, "category", "name", rule.getCategoryId(), value))
            .orElse(null);
    return new CategorizationRuleView(
        rule.getId(),
        name,
        rule.getMatcherKind() == null ? null : rule.getMatcherKind().name(),
        matcherValue,
        rule.getCategoryId(),
        categoryName,
        rule.getAccountId(),
        rule.getTransactionType() == null ? null : rule.getTransactionType().name(),
        rule.getPriority(),
        rule.getDefinitionVersion(),
        rule.isActive(),
        rule.getCreatedAt(),
        rule.getUpdatedAt());
  }

  private byte[] encrypt(UUID userId, UUID ruleId, String column, String value) {
    return cryptoService.encrypt(value, new CryptoContext(userId, TABLE, column, ruleId));
  }

  private static String requireText(String value, String field, int max, String missingMessage) {
    if (value == null || value.isBlank()) {
      throw new ValidationException(field, missingMessage);
    }
    String trimmed = value.strip();
    if (trimmed.length() > max) {
      throw new ValidationException(field, "O valor deve ter no máximo " + max + " caracteres.");
    }
    return trimmed;
  }

  private static RuleMatcherKind parseMatcher(String value) {
    if (value == null || value.isBlank()) {
      return null;
    }
    try {
      return RuleMatcherKind.valueOf(value.strip().toUpperCase(Locale.ROOT));
    } catch (IllegalArgumentException exception) {
      throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCode.RULE_INVALID_MATCHER,
          "Tipo de condição inválido.");
    }
  }

  private static TransactionType parseType(String value) {
    if (value == null || value.isBlank()) {
      return null;
    }
    try {
      return TransactionType.valueOf(value.strip().toUpperCase(Locale.ROOT));
    } catch (IllegalArgumentException exception) {
      throw new ValidationException("transactionType", "Tipo de transação inválido.");
    }
  }

  private void requireEnabled() {
    if (!properties.isEnabled()) {
      throw new ApiException(
          HttpStatus.SERVICE_UNAVAILABLE,
          ErrorCode.CONFLICT,
          "As regras locais estão desabilitadas.");
    }
  }

  private record RestoredClassification(
      UUID categoryId, CategorySource source, UUID ruleId, Integer ruleVersion) {}

  private record ValidatedRule(
      String name,
      RuleMatcherKind matcherKind,
      String matcherValue,
      UUID categoryId,
      UUID accountId,
      TransactionType transactionType,
      int priority) {}
}
