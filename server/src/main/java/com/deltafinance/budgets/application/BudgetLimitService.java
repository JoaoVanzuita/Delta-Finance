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
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.dao.DataIntegrityViolationException;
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
    BudgetLimitTimeline timeline = BudgetLimitTimeline.resolve(repository, userId, month);
    Map<UUID, String> names = categoryNames(userId);
    List<BudgetLimitView> items = new ArrayList<>();
    if (timeline.generalIsDerived()) {
      BigDecimal sum = BigDecimal.ZERO;
      LocalDate from = null;
      for (MonthlyBudgetLimit limit : timeline.categories().values()) {
        sum = sum.add(decrypt(userId, limit));
        from =
            from == null || limit.getEffectiveFrom().isAfter(from)
                ? limit.getEffectiveFrom()
                : from;
      }
      items.add(derivedGeneral(month, sum, from));
    } else if (timeline.ownGeneral() != null) {
      items.add(toView(userId, month, timeline.ownGeneral()));
    }
    timeline.categories().values().stream()
        .sorted(Comparator.comparing(limit -> names.getOrDefault(limit.getCategoryId(), "")))
        .forEach(limit -> items.add(toView(userId, month, limit)));
    return new BudgetLimitListView(month.toString(), BRL, items);
  }

  @Transactional
  public BudgetLimitView put(
      UUID userId,
      YearMonth month,
      BudgetTarget target,
      String limitValue,
      String currency,
      String preconditionHeader,
      Scope scope) {
    BigDecimal amount = parseAmount(limitValue);
    if (currency == null || !BRL.equals(currency.trim().toUpperCase(java.util.Locale.ROOT))) {
      throw new ValidationException("currency", "A moeda do orçamento deve ser BRL.");
    }
    BudgetPrecondition precondition =
        BudgetPrecondition.parse(preconditionHeader, tokenService, userId, true);
    if (target.scope() == BudgetTarget.Scope.CATEGORY) {
      categoryService.requireExpenseCategoryForBudget(userId, target.categoryId());
    }
    BudgetLimitTimeline timeline = BudgetLimitTimeline.resolve(repository, userId, month);
    if (target.scope() == BudgetTarget.Scope.GENERAL && timeline.generalIsDerived()) {
      throw new ConflictException(
          "BUDGET_GENERAL_DERIVED",
          "O limite geral é a soma dos limites por categoria. Altere as categorias.");
    }
    if (precondition.isCreate()) {
      return createOrReplay(
          userId, month, target, amount, precondition.createIntent(), scope, timeline);
    }
    return edit(userId, month, target, amount, precondition.token(), scope, timeline);
  }

  @Transactional
  public void delete(
      UUID userId, YearMonth month, BudgetTarget target, String preconditionHeader, Scope scope) {
    BudgetPrecondition precondition =
        BudgetPrecondition.parse(preconditionHeader, tokenService, userId, false);
    if (target.scope() == BudgetTarget.Scope.CATEGORY) {
      categoryService.requireOwnedCategoryForBudget(userId, target.categoryId());
    }
    BudgetTokenService.TokenClaims claims = precondition.token();
    BudgetLimitTimeline timeline = BudgetLimitTimeline.resolve(repository, userId, month);
    MonthlyBudgetLimit current = timeline.of(target);
    if (current == null) {
      tokenService.requireTarget(userId, claims, month, target);
      return;
    }
    requireClaims(claims, month, target, current);
    try {
      write(userId, month, target, null, scope, current);
    } catch (OptimisticLockingFailureException exception) {
      throw conflict();
    }
    auditService.record(
        userId,
        AuditEventType.BUDGET_LIMIT_DELETED,
        TABLE,
        current.getId(),
        metadata(target, month));
  }

  private BudgetLimitView createOrReplay(
      UUID userId,
      YearMonth month,
      BudgetTarget target,
      BigDecimal amount,
      UUID intentId,
      Scope scope,
      BudgetLimitTimeline timeline) {
    Optional<UUID> bound = intentStore.findLimitId(userId, intentId);
    MonthlyBudgetLimit current = timeline.of(target);
    if (bound.isPresent()) {
      if (current == null || !current.getId().equals(bound.get())) {
        throw conflict();
      }
      if (decrypt(userId, current).compareTo(amount) != 0) {
        throw conflict();
      }
      return toView(userId, month, current);
    }
    if (current != null) {
      if (decrypt(userId, current).compareTo(amount) != 0) {
        throw conflict();
      }
      intentStore.bind(userId, intentId, current.getId());
      requireIntentBoundTo(userId, intentId, current.getId());
      return toView(userId, month, current);
    }
    UUID limitId;
    try {
      limitId = write(userId, month, target, amount, scope, null);
    } catch (DataIntegrityViolationException raced) {
      MonthlyBudgetLimit winner = BudgetLimitTimeline.resolve(repository, userId, month).of(target);
      if (winner == null || decrypt(userId, winner).compareTo(amount) != 0) {
        throw conflict();
      }
      limitId = winner.getId();
    }
    intentStore.bind(userId, intentId, limitId);
    requireIntentBoundTo(userId, intentId, limitId);
    auditService.record(
        userId, AuditEventType.BUDGET_LIMIT_CREATED, TABLE, limitId, metadata(target, month));
    MonthlyBudgetLimit created =
        repository.findByIdAndUserId(limitId, userId).orElseThrow(NotFoundException::new);
    return toView(userId, month, created);
  }

  private BudgetLimitView edit(
      UUID userId,
      YearMonth month,
      BudgetTarget target,
      BigDecimal amount,
      BudgetTokenService.TokenClaims claims,
      Scope scope,
      BudgetLimitTimeline timeline) {
    MonthlyBudgetLimit current = timeline.of(target);
    if (current == null) {
      throw conflict();
    }
    requireClaims(claims, month, target, current);
    if (decrypt(userId, current).compareTo(amount) == 0) {
      return toView(userId, month, current);
    }
    UUID id;
    try {
      id = write(userId, month, target, amount, scope, current);
    } catch (OptimisticLockingFailureException exception) {
      throw conflict();
    }
    auditService.record(
        userId,
        AuditEventType.BUDGET_LIMIT_UPDATED,
        TABLE,
        current.getId(),
        metadata(target, month));
    return toView(
        userId,
        month,
        repository.findByIdAndUserId(id, userId).orElseThrow(NotFoundException::new));
  }

  /**
   * Grava o valor (ou a remoção, quando {@code amount} é nulo) a partir do mês. Com {@link
   * Scope#ONLY_THIS_MONTH}, o valor anterior volta no mês seguinte, salvo se ele já tiver registro
   * próprio. Devolve o id do registro do mês, ou nulo quando a remoção não deixa registro.
   */
  private UUID write(
      UUID userId,
      YearMonth month,
      BudgetTarget target,
      BigDecimal amount,
      Scope scope,
      MonthlyBudgetLimit previous) {
    BigDecimal previousAmount = previous == null ? null : decrypt(userId, previous);
    LocalDate start = month.atDay(1);
    List<MonthlyBudgetLimit> rows =
        target.scope() == BudgetTarget.Scope.GENERAL
            ? repository.findGeneralRows(userId)
            : repository.findCategoryRows(userId, target.categoryId());
    MonthlyBudgetLimit exact =
        rows.stream().filter(row -> row.getEffectiveFrom().equals(start)).findFirst().orElse(null);
    boolean hasEarlierValue =
        rows.stream()
            .filter(row -> row.getEffectiveFrom().isBefore(start))
            .reduce((first, second) -> second)
            .map(row -> !row.isRemoval())
            .orElse(false);
    UUID resultId = null;
    if (exact != null && amount != null && !exact.isRemoval()) {
      exact.updateEncryptedAmount(encrypt(userId, exact.getId(), amount));
      repository.saveAndFlush(exact);
      resultId = exact.getId();
    } else {
      if (exact != null) {
        repository.delete(exact);
        repository.flush();
      }
      if (amount != null) {
        resultId = insert(userId, start, target, amount);
      } else if (hasEarlierValue) {
        insertRemoval(userId, start, target);
      }
    }
    if (scope == Scope.ONLY_THIS_MONTH) {
      LocalDate next = month.plusMonths(1).atDay(1);
      boolean nextHasRecord = rows.stream().anyMatch(row -> row.getEffectiveFrom().equals(next));
      if (!nextHasRecord) {
        if (previousAmount != null) {
          insert(userId, next, target, previousAmount);
        } else {
          insertRemoval(userId, next, target);
        }
      }
    }
    return resultId;
  }

  private UUID insert(UUID userId, LocalDate start, BudgetTarget target, BigDecimal amount) {
    UUID id = UUID.randomUUID();
    insertRow(userId, id, start, target, encrypt(userId, id, amount));
    return id;
  }

  private void insertRemoval(UUID userId, LocalDate start, BudgetTarget target) {
    insertRow(userId, UUID.randomUUID(), start, target, null);
  }

  private void insertRow(
      UUID userId, UUID id, LocalDate start, BudgetTarget target, byte[] encrypted) {
    Timestamp now = Timestamp.from(clock.now());
    jdbcTemplate.update(
        """
        insert into monthly_budget_limit
          (id, user_id, month_start, effective_from, category_id, currency, limit_amount_enc,
           version, created_at, updated_at)
        values (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
        """,
        id,
        userId,
        start,
        start,
        target.categoryId(),
        BRL,
        encrypted,
        now,
        now);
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
        tokenService.issue(userId, month, target, limit.getId(), limit.logicalVersion()),
        YearMonth.from(limit.getEffectiveFrom()).toString(),
        false);
  }

  private static BudgetLimitView derivedGeneral(YearMonth month, BigDecimal sum, LocalDate from) {
    return new BudgetLimitView(
        BudgetTarget.Scope.GENERAL.name(),
        null,
        month.toString(),
        BRL,
        Money.plain(sum),
        1,
        null,
        YearMonth.from(from).toString(),
        true);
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

  /** Alcance da edição de um limite: daqui em diante (padrão) ou só o mês pedido. */
  public enum Scope {
    FROM_HERE,
    ONLY_THIS_MONTH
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
