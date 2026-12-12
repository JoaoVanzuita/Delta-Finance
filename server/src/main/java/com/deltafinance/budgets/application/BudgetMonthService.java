package com.deltafinance.budgets.application;

import com.deltafinance.accounts.application.AccountQueryService;
import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.budgets.domain.BudgetProgress;
import com.deltafinance.budgets.domain.MonthlyBudgetLimit;
import com.deltafinance.budgets.domain.MonthlyBudgetLimitRepository;
import com.deltafinance.categories.application.CategoryService;
import com.deltafinance.categories.application.CategoryView;
import com.deltafinance.categories.domain.CategoryKind;
import com.deltafinance.connections.application.ConnectionQualityService;
import com.deltafinance.connections.application.ConnectionQualitySummary;
import com.deltafinance.reporting.application.SpendingCategories;
import com.deltafinance.reporting.application.SpendingExclusion;
import com.deltafinance.reporting.application.SpendingProjection;
import com.deltafinance.reporting.application.SpendingProjectionService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.money.Money;
import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Monta a leitura mensal única usada pela página de orçamento. */
@Service
public class BudgetMonthService {

  private static final String TABLE = "monthly_budget_limit";
  private static final String COLUMN = "limit_amount";
  private static final UUID UNCATEGORIZED = SpendingCategories.UNCATEGORIZED_ID;

  private final MonthlyBudgetLimitRepository limitRepository;
  private final CategoryService categoryService;
  private final AccountQueryService accountQueryService;
  private final ConnectionQualityService connectionQualityService;
  private final SpendingProjectionService spendingProjectionService;
  private final EncryptedValueReader encryptedValueReader;
  private final BudgetTokenService tokenService;

  public BudgetMonthService(
      MonthlyBudgetLimitRepository limitRepository,
      CategoryService categoryService,
      AccountQueryService accountQueryService,
      ConnectionQualityService connectionQualityService,
      SpendingProjectionService spendingProjectionService,
      EncryptedValueReader encryptedValueReader,
      BudgetTokenService tokenService) {
    this.limitRepository = limitRepository;
    this.categoryService = categoryService;
    this.accountQueryService = accountQueryService;
    this.connectionQualityService = connectionQualityService;
    this.spendingProjectionService = spendingProjectionService;
    this.encryptedValueReader = encryptedValueReader;
    this.tokenService = tokenService;
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public BudgetMonthView month(UUID userId, YearMonth month) {
    return monthWithRevision(userId, month).view();
  }

  /** Devolve o resumo e a revisão da mesma leitura, para o cabeçalho Spending-Revision. */
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public MonthResult monthWithRevision(UUID userId, YearMonth month) {
    return build(userId, month, spendingProjectionService.month(userId, month));
  }

  private MonthResult build(UUID userId, YearMonth month, SpendingProjection projection) {
    BudgetLimitTimeline timeline = BudgetLimitTimeline.resolve(limitRepository, userId, month);
    Map<UUID, MonthlyBudgetLimit> limitsByCategory = timeline.categories();
    MonthlyBudgetLimit generalLimit = timeline.ownGeneral();
    Map<UUID, CategoryView> categories = new HashMap<>();
    for (CategoryView category : categoryService.listExisting(userId)) {
      categories.put(category.id(), category);
    }
    BudgetQualityView quality = quality(userId, projection);
    BigDecimal generalSpent = quality.coverage().equals("UNKNOWN") ? null : projection.total();

    // Geral derivado (R16): o limite é a soma das categorias com limite, então só o gasto delas
    // pode ser comparado; o gasto do mês todo continua em `spent`.
    BigDecimal limitedSpent = null;
    if (timeline.generalIsDerived() && generalSpent != null) {
      limitedSpent = BigDecimal.ZERO;
      for (UUID id : limitsByCategory.keySet()) {
        limitedSpent =
            limitedSpent.add(projection.totalsByCategory().getOrDefault(id, BigDecimal.ZERO));
      }
    }

    BudgetGroupView general =
        group(
            "GENERAL",
            null,
            "Mês inteiro",
            true,
            generalLimit,
            timeline.generalIsDerived() ? timeline : null,
            month,
            generalSpent,
            limitedSpent,
            projection,
            quality,
            countExclusions(projection, null));
    List<BudgetGroupView> groups = new ArrayList<>();
    Set<UUID> categoryIds = new LinkedHashSet<>();
    categoryIds.addAll(limitsByCategory.keySet());
    for (UUID id : projection.totalsByCategory().keySet()) {
      if (!UNCATEGORIZED.equals(id)) {
        categoryIds.add(id);
      }
    }
    // Exclusões (transferências, aportes, entradas, pagamentos de fatura) só trazem a categoria se
    // ela for de despesa: Rendimentos, "Entre minhas contas" e Investimentos não são gasto e não
    // têm lugar numa lista de gastos. O detalhe de exclusões continua mostrando esses lançamentos.
    for (SpendingExclusion exclusion : projection.exclusions()) {
      UUID allocated = exclusion.allocatedCategoryId();
      if (allocated != null
          && !UNCATEGORIZED.equals(allocated)
          && isExpenseCategory(categories.get(allocated))) {
        categoryIds.add(allocated);
      }
    }
    List<UUID> sorted = new ArrayList<>(categoryIds);
    sorted.sort(
        Comparator.comparing(
            (UUID id) ->
                categories.containsKey(id)
                    ? categories.get(id).name()
                    : SpendingCategories.CARD_UNDETAILED_ID.equals(id)
                        ? SpendingCategories.CARD_UNDETAILED_NAME
                        : "Categoria sem nome",
            String.CASE_INSENSITIVE_ORDER));
    for (UUID id : sorted) {
      CategoryView category = categories.get(id);
      boolean eligible = isExpenseCategory(category);
      BigDecimal spent = projection.totalsByCategory().getOrDefault(id, BigDecimal.ZERO);
      if (quality.coverage().equals("UNKNOWN")) {
        spent = null;
      }
      String name =
          SpendingCategories.CARD_UNDETAILED_ID.equals(id)
              ? SpendingCategories.CARD_UNDETAILED_NAME
              : category == null ? "Categoria sem nome" : category.name();
      groups.add(
          group(
              "CATEGORY",
              id,
              name,
              eligible,
              limitsByCategory.get(id),
              null,
              month,
              spent,
              null,
              projection,
              quality,
              countExclusions(projection, id)));
    }
    // "Sem categoria" só aparece com gasto de fato; pagamentos de fatura e outras exclusões sem
    // categoria não criam a linha.
    boolean hasUncategorized = projection.totalsByCategory().containsKey(UNCATEGORIZED);
    if (hasUncategorized) {
      BigDecimal spent =
          quality.coverage().equals("UNKNOWN")
              ? null
              : projection.totalsByCategory().getOrDefault(UNCATEGORIZED, BigDecimal.ZERO);
      groups.add(
          group(
              "UNCATEGORIZED",
              null,
              SpendingCategories.UNCATEGORIZED_NAME,
              false,
              null,
              null,
              month,
              spent,
              null,
              projection,
              quality,
              countExclusions(projection, UNCATEGORIZED)));
    }
    return new MonthResult(
        new BudgetMonthView(
            month.toString(),
            month.atDay(1),
            month.atEndOfMonth(),
            "America/Sao_Paulo",
            "BRL",
            general,
            List.copyOf(groups),
            quality),
        projection.revision());
  }

  private BudgetGroupView group(
      String scope,
      UUID categoryId,
      String name,
      boolean canSetLimit,
      MonthlyBudgetLimit limit,
      BudgetLimitTimeline derivedTimeline,
      YearMonth month,
      BigDecimal spent,
      BigDecimal limitedSpent,
      SpendingProjection projection,
      BudgetQualityView quality,
      int excludedCount) {
    BigDecimal limitAmount = null;
    Long version = null;
    String writeToken = null;
    String effectiveFrom = null;
    if (derivedTimeline != null) {
      BigDecimal sum = BigDecimal.ZERO;
      for (MonthlyBudgetLimit part : derivedTimeline.categories().values()) {
        sum =
            sum.add(
                encryptedValueReader.readMoney(
                    part.getUserId(), TABLE, COLUMN, part.getId(), part.getLimitAmountEnc()));
        String partFrom = YearMonth.from(part.getEffectiveFrom()).toString();
        if (effectiveFrom == null || partFrom.compareTo(effectiveFrom) > 0) {
          effectiveFrom = partFrom;
        }
      }
      limitAmount = sum;
    } else if (limit != null) {
      effectiveFrom = YearMonth.from(limit.getEffectiveFrom()).toString();
      limitAmount =
          encryptedValueReader.readMoney(
              limit.getUserId(), TABLE, COLUMN, limit.getId(), limit.getLimitAmountEnc());
      version = limit.logicalVersion();
      writeToken =
          tokenService.issue(
              limit.getUserId(),
              month,
              limit.getCategoryId() == null
                  ? BudgetTarget.general()
                  : BudgetTarget.category(limit.getCategoryId()),
              limit.getId(),
              limit.logicalVersion());
    }
    BigDecimal compared = derivedTimeline != null ? limitedSpent : spent;
    BudgetProgress progress =
        limitAmount != null && compared != null ? BudgetProgress.of(limitAmount, compared) : null;
    Integer exclusions = quality.coverage().equals("UNKNOWN") ? null : excludedCount;
    return new BudgetGroupView(
        scope,
        categoryId,
        name,
        canSetLimit,
        version,
        writeToken,
        spent == null ? null : Money.plain(spent),
        limitAmount == null ? null : Money.plain(limitAmount),
        progress == null ? null : Money.plain(progress.remaining()),
        progress == null || progress.percentage() == null
            ? null
            : progress.percentage().stripTrailingZeros().toPlainString(),
        progress == null || progress.band() == null ? null : progress.band().name(),
        exclusions,
        effectiveFrom,
        derivedTimeline != null,
        limitedSpent == null ? null : Money.plain(limitedSpent));
  }

  private static boolean isExpenseCategory(CategoryView category) {
    return category != null
        && category.active()
        && CategoryKind.valueOf(category.kind()) == CategoryKind.EXPENSE;
  }

  private int countExclusions(SpendingProjection projection, UUID categoryId) {
    if (categoryId == null) {
      return projection.exclusions().size();
    }
    return (int)
        projection.exclusions().stream()
            .filter(exclusion -> categoryId.equals(exclusion.allocatedCategoryId()))
            .count();
  }

  private BudgetQualityView quality(UUID userId, SpendingProjection projection) {
    List<AccountView> accounts = accountQueryService.list(userId);
    if (accounts.isEmpty()) {
      return new BudgetQualityView("UNKNOWN", "UNKNOWN", "NO_ACCOUNTS", List.of());
    }
    Set<UUID> connectionIds = new HashSet<>();
    Map<UUID, String> connectionLabel = new HashMap<>();
    Map<UUID, UUID> connectionIdByAccount = accountQueryService.connectionIdsByAccount(userId);
    int manualAccounts = 0;
    for (AccountView account : accounts) {
      UUID connectionId =
          account.origin() != null && !"MANUAL".equals(account.origin())
              ? connectionIdByAccount.get(account.id())
              : null;
      if (connectionId == null) {
        manualAccounts++;
      } else {
        connectionIds.add(connectionId);
        connectionLabel.putIfAbsent(connectionId, safeLabel(account));
      }
    }
    Map<UUID, ConnectionQualitySummary> summaries =
        connectionQualityService.summariesFor(userId, connectionIds);
    List<BudgetQualityView.BudgetQualitySourceView> sources = new ArrayList<>();
    if (manualAccounts > 0) {
      sources.add(
          new BudgetQualityView.BudgetQualitySourceView(
              "Lançamentos manuais", "MANUAL", "MANUAL", "COMPLETE", null, null, null, null, null));
    }
    boolean complete = true;
    boolean partial = false;
    boolean unknown = false;
    boolean possiblyOutdated = false;
    for (Map.Entry<UUID, ConnectionQualitySummary> entry : summaries.entrySet()) {
      ConnectionQualitySummary summary = entry.getValue();
      String coverage = summary.coverageState();
      if ("COMPLETE".equals(coverage)) {
        // completo para esta conexão
      } else if ("PARTIAL".equals(coverage)) {
        partial = true;
        complete = false;
      } else {
        unknown = true;
        complete = false;
      }
      if ("POSSIBLY_OUTDATED".equals(summary.state())) {
        possiblyOutdated = true;
      }
      sources.add(
          new BudgetQualityView.BudgetQualitySourceView(
              connectionLabel.getOrDefault(entry.getKey(), "Conexão bancária"),
              "TRANSACTIONS",
              summary.lastImportCompletedStatus() == null
                  ? summary.state()
                  : summary.lastImportCompletedStatus(),
              coverage == null ? "UNKNOWN" : coverage,
              null,
              null,
              summary.lastImportCompletedAt(),
              summary.lastImportAttemptAt(),
              summary.providerLastUpdatedAt()));
    }
    String coverage;
    if (connectionIds.isEmpty()) {
      coverage = "COMPLETE";
    } else if (partial) {
      coverage = "PARTIAL";
    } else if (unknown) {
      coverage = projection.lines().isEmpty() ? "UNKNOWN" : "PARTIAL";
    } else if (complete) {
      coverage = "COMPLETE";
    } else {
      coverage = "UNKNOWN";
    }
    String freshness;
    if (connectionIds.isEmpty()) {
      freshness = "NOT_APPLICABLE";
    } else if (possiblyOutdated) {
      freshness = "POSSIBLY_OUTDATED";
    } else if (summaries.isEmpty()) {
      freshness = "UNKNOWN";
    } else {
      freshness = "CURRENT";
    }
    return new BudgetQualityView(
        coverage,
        freshness,
        "UNKNOWN".equals(coverage) ? "NO_PROVEN_COVERAGE" : null,
        List.copyOf(sources));
  }

  private static String safeLabel(AccountView account) {
    if (account.alias() != null && !account.alias().isBlank()) {
      return account.alias();
    }
    if (account.institutionName() != null && !account.institutionName().isBlank()) {
      return account.institutionName();
    }
    return "Conexão bancária";
  }

  /** Exposto para o controller documentar o cabeçalho de revisão. */
  public String revision(UUID userId, YearMonth month) {
    return spendingProjectionService.month(userId, month).revision();
  }

  /** Resumo e revisão produzidos pela mesma leitura. */
  public record MonthResult(BudgetMonthView view, String revision) {}
}
