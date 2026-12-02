package com.deltafinance.budgets.application;

import com.deltafinance.budgets.domain.BudgetProgress;
import com.deltafinance.budgets.domain.MonthlyBudgetLimit;
import com.deltafinance.budgets.domain.MonthlyBudgetLimitRepository;
import com.deltafinance.budgets.infrastructure.persistence.BudgetCreationIntentStore;
import com.deltafinance.categories.application.CategoryService;
import com.deltafinance.categories.application.CategoryView;
import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.ConflictException;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.time.Clock;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Configuração dos limites mensais.
 *
 * <p>Criar/editar exige categoria EXPENSE ativa; remover aceita categoria própria inclusive inativa
 * ou com natureza alterada. A precondição de escrita distingue intenção de criação e token da
 * configuração observada, sem confiar em versão apenas.
 */
@Service
public class BudgetLimitService {

  private static final String TABLE = "monthly_budget_limit";
  private static final String COLUMN = "limit_amount";
  private static final Pattern DECIMAL = Pattern.compile("(0|[1-9][0-9]{0,11})(\\.[0-9]{1,2})?");
  private static final BigDecimal MAX_LIMIT = new BigDecimal("999999999999.99");
  private static final String BRL = "BRL";

  private final MonthlyBudgetLimitRepository repository;
  private final BudgetCreationIntentStore intentStore;
  private final CategoryService categoryService;
  private final CryptoService cryptoService;
  private final EncryptedValueReader encryptedValueReader;
  private final BudgetTokenService tokenService;
  private final AuditService auditService;
  private final JdbcTemplate jdbcTemplate;
  private final Clock clock;

  public BudgetLimitService(
      MonthlyBudgetLimitRepository repository,
      BudgetCreationIntentStore intentStore,
      CategoryService categoryService,
      CryptoService cryptoService,
      EncryptedValueReader encryptedValueReader,
      BudgetTokenService tokenService,
      AuditService auditService,
      JdbcTemplate jdbcTemplate,
      Clock clock) {
    this.repository = repository;
    this.intentStore = intentStore;
    this.categoryService = categoryService;
    this.cryptoService = cryptoService;
    this.encryptedValueReader = encryptedValueReader;
    this.tokenService = tokenService;
    this.auditService = auditService;
    this.jdbcTemplate = jdbcTemplate;
    this.clock = clock;
  }

  public BudgetLimitListView limits(UUID userId, YearMonth month) {
    List<MonthlyBudgetLimit> rows = repository.findByUserIdAndMonthStart(userId, month.atDay(1));
    Map<UUID, String> names = categoryNames(userId);
    List<BudgetLimitView> items =
        rows.stream()
            .sorted(
                Comparator.comparing((MonthlyBudgetLimit limit) -> limit.getCategoryId() != null)
                    .thenComparing(
                        limit ->
                            limit.getCategoryId() == null
                                ? ""
                                : names.getOrDefault(limit.getCategoryId(), "")))
            .map(limit -> toView(userId, month, limit))
            .toList();
    return new BudgetLimitListView(month.toString(), BRL, items);
  }

  public BudgetLimitView get(UUID userId, YearMonth month, BudgetTarget target) {
    return repository
        .findByUserMonthGeneral(userId, month.atDay(1))
        .filter(limit -> target.scope() == BudgetTarget.Scope.GENERAL)
        .or(() -> findTarget(userId, month, target))
        .map(limit -> toView(userId, month, limit))
        .orElse(null);
  }

  @Transactional
  public BudgetLimitView put(
      UUID userId,
      YearMonth month,
      BudgetTarget target,
      String limitValue,
      String currency,
      String preconditionHeader) {
    BigDecimal amount = parseAmount(limitValue);
    if (currency == null || !BRL.equals(currency.trim().toUpperCase(java.util.Locale.ROOT))) {
      throw new ValidationException("currency", "A moeda do orçamento deve ser BRL.");
    }
    BudgetPrecondition precondition =
        BudgetPrecondition.parse(preconditionHeader, tokenService, userId, true);
    if (target.scope() == BudgetTarget.Scope.CATEGORY) {
      categoryService.requireExpenseCategoryForBudget(userId, target.categoryId());
    }
    if (precondition.isCreate()) {
      return createOrReplay(userId, month, target, amount, precondition.createIntent());
    }
    return edit(userId, month, target, amount, precondition.token());
  }

  @Transactional
  public void delete(UUID userId, YearMonth month, BudgetTarget target, String preconditionHeader) {
    BudgetPrecondition precondition =
        BudgetPrecondition.parse(preconditionHeader, tokenService, userId, false);
    if (target.scope() == BudgetTarget.Scope.CATEGORY) {
      categoryService.requireOwnedCategoryForBudget(userId, target.categoryId());
    }
    BudgetTokenService.TokenClaims claims = precondition.token();
    Optional<MonthlyBudgetLimit> current = findTarget(userId, month, target);
    if (current.isEmpty()) {
      tokenService.requireTarget(userId, claims, month, target);
      return;
    }
    MonthlyBudgetLimit limit = current.get();
    requireClaims(claims, month, target, limit);
    try {
      repository.delete(limit);
      repository.flush();
    } catch (OptimisticLockingFailureException exception) {
      throw conflict();
    }
    auditService.record(
        userId, AuditEventType.BUDGET_LIMIT_DELETED, TABLE, limit.getId(), metadata(target, month));
  }

  private BudgetLimitView createOrReplay(
      UUID userId, YearMonth month, BudgetTarget target, BigDecimal amount, UUID intentId) {
    Optional<UUID> bound = intentStore.findLimitId(userId, intentId);
    Optional<MonthlyBudgetLimit> current = findTarget(userId, month, target);
    if (bound.isPresent()) {
      UUID boundLimitId = bound.get();
      if (current.isEmpty() || !current.get().getId().equals(boundLimitId)) {
        throw conflict();
      }
      MonthlyBudgetLimit limit = current.get();
      if (decrypt(userId, limit).compareTo(amount) != 0) {
        throw conflict();
      }
      return toView(userId, month, limit);
    }

    if (current.isPresent()) {
      MonthlyBudgetLimit limit = current.get();
      if (decrypt(userId, limit).compareTo(amount) != 0) {
        throw conflict();
      }
      intentStore.bind(userId, intentId, limit.getId());
      requireIntentBoundTo(userId, intentId, limit.getId());
      return toView(userId, month, limit);
    }

    UUID limitId = UUID.randomUUID();
    byte[] encrypted = encrypt(userId, limitId, amount);
    int inserted =
        jdbcTemplate.update(
            """
            insert into monthly_budget_limit
              (id, user_id, month_start, category_id, currency, limit_amount_enc,
               version, created_at, updated_at)
            values (?, ?, ?, ?, ?, ?, 0, ?, ?)
            on conflict do nothing
            """,
            limitId,
            userId,
            month.atDay(1),
            target.categoryId(),
            BRL,
            encrypted,
            Timestamp.from(clock.now()),
            Timestamp.from(clock.now()));
    if (inserted == 1) {
      intentStore.bind(userId, intentId, limitId);
      requireIntentBoundTo(userId, intentId, limitId);
      auditService.record(
          userId, AuditEventType.BUDGET_LIMIT_CREATED, TABLE, limitId, metadata(target, month));
      MonthlyBudgetLimit created =
          repository.findByIdAndUserId(limitId, userId).orElseThrow(NotFoundException::new);
      return toView(userId, month, created);
    }

    MonthlyBudgetLimit raced =
        findTarget(userId, month, target).orElseThrow(BudgetLimitService::conflict);
    if (decrypt(userId, raced).compareTo(amount) != 0) {
      throw conflict();
    }
    intentStore.bind(userId, intentId, raced.getId());
    requireIntentBoundTo(userId, intentId, raced.getId());
    return toView(userId, month, raced);
  }

  private BudgetLimitView edit(
      UUID userId,
      YearMonth month,
      BudgetTarget target,
      BigDecimal amount,
      BudgetTokenService.TokenClaims claims) {
    MonthlyBudgetLimit limit =
        repository
            .findByIdAndUserId(claims.limitId(), userId)
            .orElseThrow(BudgetLimitService::conflict);
    requireClaims(claims, month, target, limit);
    if (decrypt(userId, limit).compareTo(amount) == 0) {
      return toView(userId, month, limit);
    }
    try {
      limit.updateEncryptedAmount(encrypt(userId, limit.getId(), amount));
      repository.saveAndFlush(limit);
    } catch (OptimisticLockingFailureException exception) {
      throw conflict();
    }
    auditService.record(
        userId, AuditEventType.BUDGET_LIMIT_UPDATED, TABLE, limit.getId(), metadata(target, month));
    return toView(userId, month, limit);
  }

  private void requireClaims(
      BudgetTokenService.TokenClaims claims,
      YearMonth month,
      BudgetTarget target,
      MonthlyBudgetLimit limit) {
    if (claims == null
        || !claims.month().equals(month)
        || !claims.target().equals(target)
        || !claims.limitId().equals(limit.getId())
        || claims.logicalVersion() != limit.logicalVersion()) {
      throw conflict();
    }
  }

  private void requireIntentBoundTo(UUID userId, UUID intentId, UUID limitId) {
    UUID stored = intentStore.findLimitId(userId, intentId).orElse(null);
    if (!limitId.equals(stored)) {
      throw conflict();
    }
  }

  private Optional<MonthlyBudgetLimit> findTarget(
      UUID userId, YearMonth month, BudgetTarget target) {
    if (target.scope() == BudgetTarget.Scope.GENERAL) {
      return repository.findByUserMonthGeneral(userId, month.atDay(1));
    }
    return repository.findByUserMonthAndCategory(userId, month.atDay(1), target.categoryId());
  }

  private BudgetLimitView toView(UUID userId, YearMonth month, MonthlyBudgetLimit limit) {
    BudgetTarget target =
        limit.getCategoryId() == null
            ? BudgetTarget.general()
            : BudgetTarget.category(limit.getCategoryId());
    return new BudgetLimitView(
        target.scope().name(),
        target.categoryId(),
        month.toString(),
        limit.getCurrency(),
        Money.plain(decrypt(userId, limit)),
        limit.logicalVersion(),
        tokenService.issue(userId, month, target, limit.getId(), limit.logicalVersion()));
  }

  private BigDecimal decrypt(UUID userId, MonthlyBudgetLimit limit) {
    BigDecimal value =
        encryptedValueReader.readMoney(
            userId, TABLE, COLUMN, limit.getId(), limit.getLimitAmountEnc());
    if (value == null) {
      throw new ValidationException("limit", "O limite armazenado está ilegível.");
    }
    return value;
  }

  private byte[] encrypt(UUID userId, UUID limitId, BigDecimal amount) {
    return cryptoService.encrypt(
        Money.plain(amount), new CryptoContext(userId, TABLE, COLUMN, limitId));
  }

  private Map<UUID, String> categoryNames(UUID userId) {
    Map<UUID, String> names = new HashMap<>();
    for (CategoryView category : categoryService.listExisting(userId)) {
      names.put(category.id(), category.name());
    }
    return names;
  }

  private static Map<String, ?> metadata(BudgetTarget target, YearMonth month) {
    Map<String, Object> metadata = new HashMap<>();
    metadata.put("scope", target.scope().name());
    metadata.put("month", month.toString());
    return metadata;
  }

  private static BigDecimal parseAmount(String value) {
    if (value == null || value.isBlank()) {
      throw new ValidationException(
          "limit", "Informe um valor maior que zero, com até duas casas decimais.");
    }
    String raw = value.strip();
    if (!DECIMAL.matcher(raw).matches()) {
      throw new ValidationException(
          "limit", "Informe um valor maior que zero, com até duas casas decimais.");
    }
    BigDecimal amount = new BigDecimal(raw);
    if (amount.signum() <= 0 || amount.compareTo(MAX_LIMIT) > 0) {
      throw new ValidationException(
          "limit", "Informe um valor maior que zero, com até duas casas decimais.");
    }
    return Money.scaled(amount);
  }

  private static ConflictException conflict() {
    return new ConflictException(
        "BUDGET_VERSION_CONFLICT", "O limite mudou. Confira o valor antes de salvar.");
  }

  /** Exposto para o resumo mensal reutilizar a mesma regra de faixa. */
  public static BudgetProgress progress(BigDecimal limit, BigDecimal spent) {
    return BudgetProgress.of(limit, spent);
  }

  /** Ordena itens de limite para leitura determinística em testes. */
  static List<BudgetLimitView> sorted(List<BudgetLimitView> views) {
    List<BudgetLimitView> copy = new ArrayList<>(views);
    copy.sort(Comparator.comparing(BudgetLimitView::scope));
    return copy;
  }
}
