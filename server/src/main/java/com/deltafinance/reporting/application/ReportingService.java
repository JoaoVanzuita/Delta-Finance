package com.deltafinance.reporting.application;

import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.connections.application.ConnectionQualityService;
import com.deltafinance.connections.application.ConnectionQualitySummary;
import com.deltafinance.connections.application.SyncQueryService;
import com.deltafinance.investments.application.InvestmentContributionService;
import com.deltafinance.investments.application.InvestmentContributionView;
import com.deltafinance.invoices.application.CardDebtService;
import com.deltafinance.invoices.application.InvoiceQueryService;
import com.deltafinance.invoices.application.InvoiceView;
import com.deltafinance.reconciliation.application.InternalMatchService;
import com.deltafinance.reporting.application.ReportEntry.Direction;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.application.TransactionQueryService;
import com.deltafinance.transactions.application.TransactionView;
import com.deltafinance.transactions.domain.TransactionStatus;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Dashboard e relatórios consolidados.
 *
 * <p>Resolução de filtros, montagem das entradas e agregação por categoria ficam em componentes
 * próprios. Este serviço compõe o resumo, as categorias, a série temporal e os blocos auxiliares
 * (pendentes, saldo, cartão e sincronização).
 */
@Service
public class ReportingService {

  public static final UUID UNCATEGORIZED_ID = ReportQueryResolver.UNCATEGORIZED_ID;
  public static final String UNCATEGORIZED_NAME = ReportQueryResolver.UNCATEGORIZED_NAME;

  private static final List<TransactionStatus> PENDING_STATUSES =
      List.of(TransactionStatus.PENDING);
  private static final Set<String> BALANCE_TYPES = Set.of("BANK", "CASH", "WALLET");
  private static final Duration FRESHNESS_LIMIT = Duration.ofHours(24);
  private static final int INVOICE_HORIZON_DAYS = 7;
  private static final DateTimeFormatter MONTH_LABEL =
      DateTimeFormatter.ofPattern("MMM/yyyy", Locale.forLanguageTag("pt-BR"));

  private final TransactionQueryService transactionQueryService;
  private final CardDebtService cardDebtService;
  private final SyncQueryService syncQueryService;
  private final InternalMatchService internalMatchService;
  private final InvestmentContributionService investmentContributionService;
  private final ConnectionQualityService connectionQualityService;
  private final InvoiceQueryService invoiceQueryService;
  private final ReportQueryResolver queryResolver;
  private final ReportEntryAssembler entryAssembler;
  private final ReportCategoryAggregator categoryAggregator;
  private final SpendingProjectionService spendingProjectionService;
  private final Clock clock;

  public ReportingService(
      TransactionQueryService transactionQueryService,
      CardDebtService cardDebtService,
      SyncQueryService syncQueryService,
      InternalMatchService internalMatchService,
      InvestmentContributionService investmentContributionService,
      ConnectionQualityService connectionQualityService,
      InvoiceQueryService invoiceQueryService,
      ReportQueryResolver queryResolver,
      ReportEntryAssembler entryAssembler,
      ReportCategoryAggregator categoryAggregator,
      SpendingProjectionService spendingProjectionService,
      Clock clock) {
    this.transactionQueryService = transactionQueryService;
    this.cardDebtService = cardDebtService;
    this.syncQueryService = syncQueryService;
    this.internalMatchService = internalMatchService;
    this.investmentContributionService = investmentContributionService;
    this.connectionQualityService = connectionQualityService;
    this.invoiceQueryService = invoiceQueryService;
    this.queryResolver = queryResolver;
    this.entryAssembler = entryAssembler;
    this.categoryAggregator = categoryAggregator;
    this.spendingProjectionService = spendingProjectionService;
    this.clock = clock;
  }

  public DashboardSummaryView summary(UUID userId, ReportQuery query) {
    return summaryWithRevision(userId, query).summary();
  }

  public SummaryResult summaryWithRevision(UUID userId, ReportQuery query) {
    ResolvedReportQuery resolved = queryResolver.resolve(userId, query);
    ReportEntryAssembler.Analysis analysis = entryAssembler.analyze(userId, resolved);
    List<ReportEntry> entries = analysis.entries();
    // Cada sugestão pendente é uma unidade por débito; o card usa a mesma contagem do legado sem
    // uma consulta adicional. A lista de Transações recalcula o recorte por filtro.
    long pendingMatches = internalMatchService.countPending(userId);
    long toConfirmCount = pendingMatches;
    SpendingProjection spending =
        query.categoryId() == null
            ? spendingProjectionService.allocate(resolved, entries, analysis.exclusions())
            : spendingProjectionService.projectionForDestination(userId, query, query.categoryId());
    BigDecimal income = categoryAggregator.incomeOf(entries);
    BigDecimal expenses = spending.total();
    BigDecimal periodResult = income.subtract(expenses);
    Pending pending = pending(userId, resolved);
    Balance balance = currentBalance(resolved);
    BigDecimal cardOutstanding = cardOutstanding(userId, resolved);
    InvestmentContributionView investments =
        investmentContributionService.contributions(userId, resolved.from(), resolved.to(), null);
    DashboardBalanceQualityView balanceQuality =
        balanceQuality(userId, resolved, balance.referenceAt());
    ExpenseQualityContext expenseContext = expenseQualityContext(userId, resolved);
    DashboardExpenseQualityView expenseQuality =
        expenseQuality(expenseContext, !spending.lines().isEmpty());
    DashboardInvoiceAttentionView nextInvoice = nextInvoice(userId, resolved);
    List<DashboardOpenInvoiceView> openInvoices = openInvoices(userId, resolved);

    return new SummaryResult(
        new DashboardSummaryView(
            resolved.from(),
            resolved.to(),
            MoneyAggregator.format(periodResult),
            MoneyAggregator.format(balance.amount()),
            balance.referenceAt(),
            MoneyAggregator.format(income),
            MoneyAggregator.format(expenses),
            pending.count(),
            MoneyAggregator.format(pending.income()),
            MoneyAggregator.format(pending.expenses()),
            pendingMatches,
            toConfirmCount,
            lastSuccessfulSync(userId, resolved),
            MoneyAggregator.format(cardOutstanding),
            investments.contributions(),
            investments.withdrawals(),
            investments.netContributions(),
            investments.trackingAvailable(),
            balanceQuality,
            expenseQuality,
            nextInvoice,
            openInvoices),
        spending.revision());
  }

  public List<DashboardCategoryView> categories(
      UUID userId, ReportQuery query, boolean incomeOnly) {
    return categoriesWithRevision(userId, query, incomeOnly).categories();
  }

  public CategoriesResult categoriesWithRevision(
      UUID userId, ReportQuery query, boolean incomeOnly) {
    ResolvedReportQuery resolved = queryResolver.resolve(userId, query);
    ReportEntryAssembler.Analysis analysis = entryAssembler.analyze(userId, resolved);
    List<ReportEntry> entries = analysis.entries();
    if (!incomeOnly) {
      SpendingProjection spending =
          query.categoryId() == null
              ? spendingProjectionService.allocate(resolved, entries, analysis.exclusions())
              : spendingProjectionService.projectionForDestination(
                  userId, query, query.categoryId());
      Map<UUID, Integer> counts = new HashMap<>();
      for (SpendingLine line : spending.lines()) {
        counts.merge(line.allocatedCategoryId(), 1, Integer::sum);
      }
      return new CategoriesResult(
          spending.totalsByCategory().entrySet().stream()
              .filter(entry -> entry.getValue().signum() > 0)
              .sorted(
                  Map.Entry.<UUID, BigDecimal>comparingByValue()
                      .reversed()
                      .thenComparing(entry -> categoryName(resolved, entry.getKey())))
              .map(
                  entry ->
                      new DashboardCategoryView(
                          entry.getKey(),
                          categoryName(resolved, entry.getKey()),
                          MoneyAggregator.format(entry.getValue()),
                          counts.getOrDefault(entry.getKey(), 0)))
              .toList(),
          spending.revision());
    }
    Map<UUID, CategoryAggregate> aggregates =
        categoryAggregator.categoriesOf(entries, true, resolved);
    return new CategoriesResult(
        aggregates.entrySet().stream()
            .filter(entry -> entry.getValue().count > 0)
            .sorted(
                Map.Entry.<UUID, CategoryAggregate>comparingByValue(
                        Comparator.comparing((CategoryAggregate aggregate) -> aggregate.amount))
                    .reversed()
                    .thenComparing(entry -> categoryName(resolved, entry.getKey())))
            .map(
                entry ->
                    new DashboardCategoryView(
                        entry.getKey(),
                        categoryName(resolved, entry.getKey()),
                        MoneyAggregator.format(entry.getValue().amount),
                        entry.getValue().count))
            .toList(),
        spendingProjectionService.allocate(resolved, entries).revision());
  }

  public List<DashboardBucketView> timeseries(UUID userId, ReportQuery query) {
    return timeseries(userId, query, null);
  }

  /**
   * Série temporal. Sem {@code bucket}, preserva a granularidade legada; com {@code bucket=MONTH},
   * devolve um ponto por mês civil completo usando a mesma projeção e a mesma qualidade do resumo.
   */
  public List<DashboardBucketView> timeseries(UUID userId, ReportQuery query, String bucket) {
    if (bucket == null || bucket.isBlank()) {
      return legacyTimeseries(userId, query);
    }
    return monthlyTimeseries(userId, query, bucket);
  }

  private List<DashboardBucketView> legacyTimeseries(UUID userId, ReportQuery query) {
    ResolvedReportQuery resolved = queryResolver.resolve(userId, query);
    List<ReportEntry> entries = entryAssembler.entries(userId, resolved);
    List<Bucket> buckets = queryResolver.buckets(resolved);
    Map<LocalDate, BucketAggregate> aggregates = new HashMap<>();
    for (ReportEntry entry : entries) {
      LocalDate date = queryResolver.bucketStartFor(entry.analysisDate(), resolved.period());
      if (date == null) {
        continue;
      }
      BucketAggregate aggregate =
          aggregates.computeIfAbsent(date, ignored -> new BucketAggregate());
      if (entry.direction() == Direction.INCOME) {
        aggregate.income = aggregate.income.add(entry.amount());
      } else if (entry.direction() == Direction.EXPENSE) {
        aggregate.grossExpenses = aggregate.grossExpenses.add(entry.amount().abs());
      } else {
        aggregate.expenseReductions = aggregate.expenseReductions.add(entry.amount().abs());
      }
    }
    List<BucketNet> nets = new ArrayList<>();
    for (Bucket bucket : buckets) {
      BucketAggregate aggregate = aggregates.getOrDefault(bucket.start(), new BucketAggregate());
      nets.add(
          new BucketNet(
              bucket,
              aggregate.income,
              aggregate.grossExpenses.subtract(aggregate.expenseReductions)));
    }
    // Redução sem despesa no mesmo dia é aplicada ao próximo dia com despesa; o que sobra no fim
    // volta para os últimos dias. Nenhum ponto fica negativo e a soma da série continua igual ao
    // total de despesas.
    BigDecimal carry = BigDecimal.ZERO;
    for (BucketNet net : nets) {
      BigDecimal expenses = net.expenses.subtract(carry);
      if (expenses.signum() < 0) {
        carry = expenses.negate();
        net.expenses = BigDecimal.ZERO;
      } else {
        carry = BigDecimal.ZERO;
        net.expenses = expenses;
      }
    }
    for (int index = nets.size() - 1; index >= 0 && carry.signum() > 0; index--) {
      BucketNet net = nets.get(index);
      BigDecimal applied = carry.min(net.expenses);
      net.expenses = net.expenses.subtract(applied);
      carry = carry.subtract(applied);
    }
    return nets.stream()
        .map(
            net ->
                new DashboardBucketView(
                    net.bucket.label(),
                    net.bucket.start(),
                    net.bucket.end(),
                    MoneyAggregator.format(net.income),
                    MoneyAggregator.format(net.expenses),
                    MoneyAggregator.format(net.income.subtract(net.expenses))))
        .toList();
  }

  private List<DashboardBucketView> monthlyTimeseries(
      UUID userId, ReportQuery query, String bucket) {
    validateMonthlyBucket(query, bucket);
    ResolvedReportQuery window = queryResolver.resolve(userId, query.withoutCategory());
    List<ReportEntry> entries = entryAssembler.monthlyEntries(userId, window);
    Map<YearMonth, List<ReportEntry>> byMonth = new LinkedHashMap<>();
    for (ReportEntry entry : entries) {
      byMonth
          .computeIfAbsent(YearMonth.from(entry.analysisDate()), ignored -> new ArrayList<>())
          .add(entry);
    }
    ExpenseQualityContext expenseContext = expenseQualityContext(userId, window);
    YearMonth last = YearMonth.from(window.to());
    List<DashboardBucketView> series = new ArrayList<>();
    for (YearMonth month = YearMonth.from(window.from());
        !month.isAfter(last);
        month = month.plusMonths(1)) {
      List<ReportEntry> monthEntries = byMonth.getOrDefault(month, List.of());
      SpendingProjection spending =
          spendingProjectionService.allocate(window, monthEntries, List.of());
      List<SpendingLine> lines =
          query.categoryId() == null
              ? spending.lines()
              : spending.lines().stream()
                  .filter(line -> query.categoryId().equals(line.allocatedCategoryId()))
                  .toList();
      BigDecimal expenses =
          lines.stream()
              .map(SpendingLine::contribution)
              .reduce(MoneyAggregator.zero(), MoneyAggregator::sum);
      BigDecimal income = incomeOf(monthEntries, query.categoryId());
      DashboardExpenseQualityView quality = expenseQuality(expenseContext, !lines.isEmpty());
      series.add(
          new DashboardBucketView(
              month.format(MONTH_LABEL),
              month.atDay(1),
              month.plusMonths(1).atDay(1),
              MoneyAggregator.format(income),
              MoneyAggregator.format(expenses),
              MoneyAggregator.format(income.subtract(expenses)),
              quality.coverage()));
    }
    return series;
  }

  static void validateMonthlyBucket(ReportQuery query, String bucket) {
    if (!"MONTH".equalsIgnoreCase(bucket.trim())) {
      throw new ValidationException("bucket", "Valor inválido para bucket. Use MONTH.");
    }
    if (query.period() == null || !"MONTH".equalsIgnoreCase(query.period().trim())) {
      throw new ValidationException("period", "O modo mensal explícito exige period=MONTH.");
    }
    if (query.from() == null) {
      throw new ValidationException("from", "Informe o primeiro dia do mês inicial.");
    }
    if (query.to() == null) {
      throw new ValidationException("to", "Informe o último dia do mês final.");
    }
    if (!query.from().equals(query.from().withDayOfMonth(1))) {
      throw new ValidationException("from", "O modo mensal exige o primeiro dia de um mês civil.");
    }
    if (!query.to().equals(query.to().withDayOfMonth(query.to().lengthOfMonth()))) {
      throw new ValidationException("to", "O modo mensal exige o último dia de um mês civil.");
    }
  }

  private static BigDecimal incomeOf(List<ReportEntry> entries, UUID categoryId) {
    BigDecimal income = BigDecimal.ZERO;
    for (ReportEntry entry : entries) {
      if (entry.direction() != Direction.INCOME) {
        continue;
      }
      UUID entryCategory =
          entry.categoryId() == null ? ReportQueryResolver.UNCATEGORIZED_ID : entry.categoryId();
      if (categoryId != null && !categoryId.equals(entryCategory)) {
        continue;
      }
      income = income.add(entry.amount());
    }
    return income.max(BigDecimal.ZERO);
  }

  /** Revisão opaca da projeção de despesas que produziu o indicador. */
  public String expenseRevision(UUID userId, ReportQuery query) {
    ResolvedReportQuery resolved = queryResolver.resolve(userId, query);
    return spendingProjectionService
        .allocate(resolved, entryAssembler.entries(userId, resolved))
        .revision();
  }

  /** Entradas que compõem os totais, na mesma projeção usada pelo drill-down. */
  public List<ReportEntry> entries(UUID userId, ReportQuery query) {
    return entryAssembler.entries(userId, queryResolver.resolve(userId, query));
  }

  private Pending pending(UUID userId, ResolvedReportQuery resolved) {
    UUID effectiveCategoryId =
        ReportQueryResolver.UNCATEGORIZED_ID.equals(resolved.categoryId())
            ? null
            : resolved.categoryId();
    Set<UUID> creditCardAccounts = new HashSet<>();
    for (AccountView account : resolved.accounts()) {
      if ("CREDIT".equals(account.type())) {
        creditCardAccounts.add(account.id());
      }
    }
    int count = 0;
    BigDecimal income = BigDecimal.ZERO;
    BigDecimal expenses = BigDecimal.ZERO;
    BigDecimal expenseReductions = BigDecimal.ZERO;
    List<TransactionView> pendingCandidates =
        resolved.tagId() == null
            ? transactionQueryService.listForReporting(
                userId,
                resolved.from(),
                resolved.toExclusive(),
                singleAccountId(resolved),
                effectiveCategoryId,
                resolved.type(),
                resolved.origin(),
                PENDING_STATUSES)
            : transactionQueryService.listForReporting(
                userId,
                resolved.from(),
                resolved.toExclusive(),
                singleAccountId(resolved),
                effectiveCategoryId,
                resolved.type(),
                resolved.origin(),
                PENDING_STATUSES,
                resolved.tagId());
    for (TransactionView transaction : pendingCandidates) {
      if (ReportEntryAssembler.countsWhilePending(transaction, creditCardAccounts)) {
        // Compra pendente de cartão já conta no resultado; não é "a pagar" à parte (R3).
        continue;
      }
      if (!entryAssembler.isTransactionIncluded(transaction, resolved)) {
        continue;
      }
      BigDecimal amount = MoneyAggregator.parse(transaction.amount());
      if (amount.signum() == 0) {
        continue;
      }
      count++;
      if (amount.signum() > 0) {
        if (creditCardAccounts.contains(transaction.accountId())) {
          // Entrada pendente em cartão é pagamento/estorno: reduz despesa e nunca vira receita.
          expenseReductions = expenseReductions.add(amount);
        } else {
          income = income.add(amount);
        }
      } else {
        expenses = expenses.add(amount.abs());
      }
    }
    return new Pending(count, income, expenses.subtract(expenseReductions).max(BigDecimal.ZERO));
  }

  private Balance currentBalance(ResolvedReportQuery resolved) {
    BigDecimal total = BigDecimal.ZERO;
    Instant reference = null;
    for (AccountView account : resolved.accounts()) {
      if (!balanceAccountIncluded(resolved, account)) {
        continue;
      }
      BigDecimal balance = MoneyAggregator.parse(account.currentBalance());
      total = total.add(balance);
      Instant accountReference = account.balanceReferenceAt();
      if (accountReference != null && (reference == null || accountReference.isBefore(reference))) {
        reference = accountReference;
      }
    }
    return new Balance(total, reference);
  }

  /**
   * Cobertura e frescor das conexões que efetivamente compõem o saldo filtrado. Conexões que só
   * possuem cartões não qualificam o saldo. Cobertura e frescor são estados independentes.
   */
  private DashboardBalanceQualityView balanceQuality(
      UUID userId, ResolvedReportQuery resolved, Instant referenceAt) {
    Set<UUID> connectionIds = new LinkedHashSet<>();
    int manualAccountCount = 0;
    for (AccountView account : resolved.accounts()) {
      if (!balanceAccountIncluded(resolved, account)) {
        continue;
      }
      UUID connectionId = resolved.connectionIdsByAccount().get(account.id());
      if (connectionId == null) {
        manualAccountCount++;
      } else {
        connectionIds.add(connectionId);
      }
    }

    Map<UUID, ConnectionQualitySummary> summaries =
        connectionQualityService.summariesFor(userId, connectionIds);
    int completeCount = 0;
    int partialCount = 0;
    int unknownCount = 0;
    int errorCount = 0;
    int actionRequiredCount = 0;
    int temporaryErrorCount = 0;
    boolean providerPossiblyOutdated = false;
    boolean freshnessUnknown = false;
    for (ConnectionQualitySummary summary : summaries.values()) {
      String coverage = summary.coverageState();
      if ("COMPLETE".equals(coverage)) {
        completeCount++;
      } else if ("PARTIAL".equals(coverage)) {
        partialCount++;
      } else if ("ERROR".equals(coverage)) {
        errorCount++;
      } else {
        unknownCount++;
      }
      if (summary.actionRequired()) {
        actionRequiredCount++;
      }
      if ("TEMPORARY_ERROR".equals(summary.state())) {
        temporaryErrorCount++;
      }
      if ("POSSIBLY_OUTDATED".equals(summary.state())) {
        providerPossiblyOutdated = true;
      }
      if ("UNKNOWN".equals(summary.state()) || "NO_DATA".equals(summary.state())) {
        freshnessUnknown = true;
      }
    }

    String coverageState;
    if (errorCount > 0) {
      coverageState = "ERROR";
    } else if (partialCount > 0) {
      coverageState = "PARTIAL";
    } else if (unknownCount > 0) {
      coverageState = "UNKNOWN";
    } else if (!summaries.isEmpty()) {
      coverageState = "COMPLETE";
    } else {
      coverageState = "NOT_APPLICABLE";
    }
    String coverageReason =
        switch (coverageState) {
          case "ERROR" -> "COVERAGE_ERROR";
          case "PARTIAL" -> "COVERAGE_PARTIAL";
          case "UNKNOWN" -> "COVERAGE_UNKNOWN";
          case "NOT_APPLICABLE" -> "NO_CONNECTED_ACCOUNTS";
          default -> null;
        };

    String freshnessState;
    String freshnessReason;
    boolean referenceStale =
        referenceAt != null && referenceAt.isBefore(clock.now().minus(FRESHNESS_LIMIT));
    if (referenceAt == null) {
      freshnessState = "UNKNOWN";
      freshnessReason = "REFERENCE_MISSING";
    } else if (referenceStale || providerPossiblyOutdated) {
      freshnessState = "POSSIBLY_OUTDATED";
      freshnessReason = referenceStale ? "REFERENCE_STALE" : "PROVIDER_SYNC_OUTDATED";
    } else if (freshnessUnknown) {
      freshnessState = "UNKNOWN";
      freshnessReason = "COVERAGE_UNKNOWN";
    } else {
      freshnessState = "CURRENT";
      freshnessReason = null;
    }

    return new DashboardBalanceQualityView(
        coverageState,
        coverageReason,
        summaries.size(),
        completeCount,
        partialCount,
        unknownCount,
        errorCount,
        actionRequiredCount,
        temporaryErrorCount,
        manualAccountCount,
        freshnessState,
        freshnessReason);
  }

  /** Cobertura das despesas: fontes manuais completas e conexões relevantes ao período. */
  private ExpenseQualityContext expenseQualityContext(UUID userId, ResolvedReportQuery resolved) {
    if (resolved.accounts().isEmpty()) {
      return ExpenseQualityContext.withoutAccounts();
    }
    Set<UUID> connectionIds = new LinkedHashSet<>();
    int manualAccounts = 0;
    for (AccountView account : resolved.accounts()) {
      UUID connectionId = resolved.connectionIdsByAccount().get(account.id());
      if (connectionId == null) {
        manualAccounts++;
      } else {
        connectionIds.add(connectionId);
      }
    }
    if (connectionIds.isEmpty()) {
      return ExpenseQualityContext.withoutConnections(manualAccounts);
    }
    Map<UUID, ConnectionQualitySummary> summaries =
        connectionQualityService.summariesFor(userId, connectionIds);
    int complete = 0;
    int partial = 0;
    int unknown = 0;
    boolean possiblyOutdated = false;
    for (UUID connectionId : connectionIds) {
      ConnectionQualitySummary summary = summaries.get(connectionId);
      if (summary == null) {
        unknown++;
        continue;
      }
      if ("COMPLETE".equals(summary.coverageState())) {
        complete++;
      } else if ("PARTIAL".equals(summary.coverageState())) {
        partial++;
      } else {
        unknown++;
      }
      if ("POSSIBLY_OUTDATED".equals(summary.state())) {
        possiblyOutdated = true;
      }
    }
    return new ExpenseQualityContext(
        false,
        false,
        complete,
        partial,
        unknown,
        possiblyOutdated,
        summaries.isEmpty(),
        manualAccounts);
  }

  private static DashboardExpenseQualityView expenseQuality(
      ExpenseQualityContext context, boolean hasExpenseFacts) {
    if (context.noAccounts()) {
      return new DashboardExpenseQualityView("UNKNOWN", "UNKNOWN", "NO_ACCOUNTS", 0);
    }
    if (context.noConnections()) {
      return new DashboardExpenseQualityView(
          "COMPLETE", "NOT_APPLICABLE", null, context.manualAccounts());
    }
    String coverage =
        context.partial() > 0 || (context.unknown() > 0 && hasExpenseFacts)
            ? "PARTIAL"
            : context.unknown() > 0 ? "UNKNOWN" : "COMPLETE";
    String freshness =
        context.possiblyOutdated()
            ? "POSSIBLY_OUTDATED"
            : context.summariesEmpty() ? "UNKNOWN" : "CURRENT";
    String reason =
        "UNKNOWN".equals(coverage)
            ? "NO_PROVEN_COVERAGE"
            : "PARTIAL".equals(coverage) ? "COVERAGE_PARTIAL" : null;
    return new DashboardExpenseQualityView(
        coverage,
        freshness,
        reason,
        context.complete()
            + context.partial()
            + context.unknown()
            + (context.manualAccounts() > 0 ? 1 : 0));
  }

  /** Fatura aberta de cada cartão incluído no recorte, pelo vencimento mais próximo (ADR-0016). */
  private List<DashboardOpenInvoiceView> openInvoices(UUID userId, ResolvedReportQuery resolved) {
    Map<UUID, AccountView> cards = new HashMap<>();
    for (AccountView account : resolved.accounts()) {
      if ("CREDIT".equals(account.type()) && accountIncluded(resolved, account.id())) {
        cards.put(account.id(), account);
      }
    }
    if (cards.isEmpty()) {
      return List.of();
    }
    return invoiceQueryService.openInvoices(userId, cards.keySet(), clock.today()).stream()
        .map(
            invoice -> {
              AccountView card = cards.get(invoice.cardAccountId());
              return new DashboardOpenInvoiceView(
                  invoice.id(),
                  invoice.cardAccountId(),
                  cardLabel(card),
                  MoneyAggregator.format(MoneyAggregator.parse(invoice.total())),
                  card.currency(),
                  invoice.dueDate());
            })
        .sorted(
            Comparator.comparing(DashboardOpenInvoiceView::dueDate)
                .thenComparing(DashboardOpenInvoiceView::cardLabel))
        .toList();
  }

  /** Próxima fatura não paga, com saldo em aberto e vencimento em até 7 dias ou vencida. */
  private DashboardInvoiceAttentionView nextInvoice(UUID userId, ResolvedReportQuery resolved) {
    Set<UUID> cardIds = new HashSet<>();
    Map<UUID, String> cardLabels = new HashMap<>();
    for (AccountView account : resolved.accounts()) {
      if (!"CREDIT".equals(account.type())) {
        continue;
      }
      if (!accountIncluded(resolved, account.id())) {
        continue;
      }
      if (!"BRL".equalsIgnoreCase(account.currency())) {
        continue;
      }
      cardIds.add(account.id());
      cardLabels.put(account.id(), cardLabel(account));
    }
    LocalDate today = clock.today();
    InvoiceView invoice =
        invoiceQueryService.nextDueInvoice(
            userId, cardIds, today, today.plusDays(INVOICE_HORIZON_DAYS));
    if (invoice == null || invoice.dueDate() == null) {
      return null;
    }
    int daysUntilDue = (int) ChronoUnit.DAYS.between(today, invoice.dueDate());
    return new DashboardInvoiceAttentionView(
        invoice.id(),
        invoice.cardAccountId(),
        cardLabels.getOrDefault(invoice.cardAccountId(), "Cartão"),
        invoice.dueDate(),
        MoneyAggregator.format(MoneyAggregator.parse(invoice.outstanding())),
        invoice.status(),
        invoice.dueDate().isBefore(today),
        daysUntilDue);
  }

  private static boolean balanceAccountIncluded(ResolvedReportQuery resolved, AccountView account) {
    return accountIncluded(resolved, account.id())
        && BALANCE_TYPES.contains(account.type())
        && "ACTIVE".equals(account.status())
        && "BRL".equalsIgnoreCase(account.currency());
  }

  private static String cardLabel(AccountView account) {
    if (account.alias() != null && !account.alias().isBlank()) {
      return account.alias();
    }
    if (account.institutionName() != null && !account.institutionName().isBlank()) {
      return account.institutionName();
    }
    return "Cartão";
  }

  private BigDecimal cardOutstanding(UUID userId, ResolvedReportQuery resolved) {
    Set<UUID> cardIds = new HashSet<>();
    for (AccountView account : resolved.accounts()) {
      if (!"CREDIT".equals(account.type())) {
        continue;
      }
      if (!accountIncluded(resolved, account.id())) {
        continue;
      }
      if (!"BRL".equalsIgnoreCase(account.currency())) {
        continue;
      }
      cardIds.add(account.id());
    }
    return cardDebtService.total(userId, cardIds);
  }

  private Instant lastSuccessfulSync(UUID userId, ResolvedReportQuery resolved) {
    Set<UUID> connectionIds = new HashSet<>();
    for (AccountView account : resolved.accounts()) {
      if (!accountIncluded(resolved, account.id())) {
        continue;
      }
      UUID connectionId = resolved.connectionIdsByAccount().get(account.id());
      if (connectionId != null) {
        connectionIds.add(connectionId);
      }
    }
    return syncQueryService.lastSuccessfulSyncAt(userId, connectionIds);
  }

  private String categoryName(ResolvedReportQuery resolved, UUID categoryId) {
    if (ReportQueryResolver.UNCATEGORIZED_ID.equals(categoryId)) {
      return ReportQueryResolver.UNCATEGORIZED_NAME;
    }
    if (SpendingCategories.CARD_UNDETAILED_ID.equals(categoryId)) {
      return SpendingCategories.CARD_UNDETAILED_NAME;
    }
    return resolved
        .categoryNames()
        .getOrDefault(categoryId, ReportQueryResolver.UNCATEGORIZED_NAME);
  }

  private static boolean accountIncluded(ResolvedReportQuery resolved, UUID accountId) {
    return resolved.accountIds().isEmpty() || resolved.accountIds().contains(accountId);
  }

  private static UUID singleAccountId(ResolvedReportQuery resolved) {
    return resolved.accountIds().size() == 1 ? resolved.accountIds().iterator().next() : null;
  }

  private static final class BucketNet {
    private final Bucket bucket;
    private final BigDecimal income;
    private BigDecimal expenses;

    private BucketNet(Bucket bucket, BigDecimal income, BigDecimal expenses) {
      this.bucket = bucket;
      this.income = income;
      this.expenses = expenses;
    }
  }

  private static final class BucketAggregate {
    private BigDecimal income = BigDecimal.ZERO;
    private BigDecimal grossExpenses = BigDecimal.ZERO;
    private BigDecimal expenseReductions = BigDecimal.ZERO;
  }

  private record Pending(int count, BigDecimal income, BigDecimal expenses) {}

  private record Balance(BigDecimal amount, Instant referenceAt) {}

  private record ExpenseQualityContext(
      boolean noAccounts,
      boolean noConnections,
      int complete,
      int partial,
      int unknown,
      boolean possiblyOutdated,
      boolean summariesEmpty,
      int manualAccounts) {

    static ExpenseQualityContext withoutAccounts() {
      return new ExpenseQualityContext(true, false, 0, 0, 0, false, false, 0);
    }

    static ExpenseQualityContext withoutConnections(int manualAccounts) {
      return new ExpenseQualityContext(false, true, 0, 0, 0, false, false, manualAccounts);
    }
  }

  public record SummaryResult(DashboardSummaryView summary, String revision) {}

  public record CategoriesResult(List<DashboardCategoryView> categories, String revision) {}
}
