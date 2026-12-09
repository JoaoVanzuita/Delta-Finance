package com.deltafinance.reporting.application;

import com.deltafinance.reporting.application.ReportEntry.Direction;
import com.deltafinance.reporting.application.TransactionSummaryExclusionView.Reason;
import com.deltafinance.reporting.application.TransactionSummaryView.Scope;
import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.application.SearchCoverage;
import com.deltafinance.transactions.application.SearchCriteria;
import com.deltafinance.transactions.application.TransactionMatchingService;
import com.deltafinance.transactions.application.TransactionQueryService;
import com.deltafinance.transactions.application.TransactionSearchQueryService;
import com.deltafinance.transactions.config.SearchProperties;
import com.deltafinance.transactions.domain.TransactionStatus;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.function.Predicate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Totais do filtro de Transações (ADR-0017).
 *
 * <p>Os números vêm da mesma montagem de entradas e do mesmo rateio do Dashboard; este serviço só
 * traduz os filtros da lista e recorta a projeção. Texto e status, que a projeção não conhece, são
 * aplicados pelo conjunto de IDs de lançamento. Somas são feitas depois da decifragem.
 */
@Service
public class TransactionSummaryService {

  private static final int SERIES_MONTHS = 12;
  private static final int MAX_PERIOD_DAYS = 366;
  private static final String BRL = "BRL";

  private final ReportQueryResolver queryResolver;
  private final ReportEntryAssembler entryAssembler;
  private final SpendingProjectionService spendingProjectionService;
  private final ReportCategoryAggregator categoryAggregator;
  private final TransactionSearchQueryService searchQueryService;
  private final TransactionQueryService transactionQueryService;
  private final TransactionMatchingService matchingService;
  private final SearchProperties searchProperties;
  private final Clock clock;

  public TransactionSummaryService(
      ReportQueryResolver queryResolver,
      ReportEntryAssembler entryAssembler,
      SpendingProjectionService spendingProjectionService,
      ReportCategoryAggregator categoryAggregator,
      TransactionSearchQueryService searchQueryService,
      TransactionQueryService transactionQueryService,
      TransactionMatchingService matchingService,
      SearchProperties searchProperties,
      Clock clock) {
    this.queryResolver = queryResolver;
    this.entryAssembler = entryAssembler;
    this.spendingProjectionService = spendingProjectionService;
    this.categoryAggregator = categoryAggregator;
    this.searchQueryService = searchQueryService;
    this.transactionQueryService = transactionQueryService;
    this.matchingService = matchingService;
    this.searchProperties = searchProperties;
    this.clock = clock;
  }

  /** Totais e revisão produzidos pela mesma leitura. */
  public record SummaryResult(TransactionSummaryView summary, String revision) {}

  /** {@code criteria.terms()} vazio significa lista sem busca textual. */
  public SummaryResult summary(UUID userId, SearchCriteria criteria) {
    return summary(userId, criteria, false);
  }

  /** Com {@code toConfirm}, aplica o mesmo recorte de lançamentos revisáveis antes da projeção. */
  public SummaryResult summary(UUID userId, SearchCriteria criteria, boolean toConfirm) {
    Period period = period(criteria);
    UUID category =
        criteria.uncategorized() ? SpendingCategories.UNCATEGORIZED_ID : criteria.categoryId();
    Matches matches = matches(userId, criteria);
    ResolvedReportQuery resolved;
    try {
      resolved = queryResolver.resolve(userId, query(criteria, period.from(), period.to(), null));
      if (category != null) {
        queryResolver.resolve(userId, query(criteria, period.from(), period.to(), category));
      }
    } catch (NotFoundException foreign) {
      // Conta ou categoria alheia responde como a lista: nada encontrado, sem revelar existência.
      return new SummaryResult(empty(period, matches.coverage()), "");
    }

    ReportEntryAssembler.Analysis analysis = entryAssembler.analyze(userId, resolved);
    List<ReportEntry> entries = analysis.entries();
    List<SpendingExclusion> exclusions = analysis.exclusions();
    boolean ignoredOnly = Boolean.TRUE.equals(criteria.excludedFromAnalysis());
    boolean includedOnly = Boolean.FALSE.equals(criteria.excludedFromAnalysis());
    if (ignoredOnly) {
      // O recorte "Ignoradas" apresenta apenas origens marcadas, com contribuição zero.
      entries = List.of();
      exclusions =
          exclusions.stream()
              .filter(exclusion -> "IGNORED_BY_USER".equals(exclusion.reasonCode()))
              .toList();
    } else if (includedOnly) {
      exclusions =
          exclusions.stream()
              .filter(exclusion -> !"IGNORED_BY_USER".equals(exclusion.reasonCode()))
              .toList();
    }
    if (criteria.status() == null || criteria.status().isBlank()) {
      // R4: sem status, removidas na origem não aparecem na lista nem no resumo de exclusões.
      exclusions =
          exclusions.stream()
              .filter(exclusion -> !"SOURCE_REMOVED".equals(exclusion.reasonCode()))
              .toList();
    }
    if (toConfirm) {
      Set<UUID> reviewable = matchingService.reviewableTransactionIds(userId);
      entries =
          entries.stream()
              .filter(
                  entry ->
                      entry.transactionId() != null && reviewable.contains(entry.transactionId()))
              .toList();
      exclusions =
          exclusions.stream()
              .filter(
                  exclusion ->
                      exclusion.transactionId() != null
                          && reviewable.contains(exclusion.transactionId()))
              .toList();
    }
    if (criteria.terms().isEmpty()
        && entries.size() + exclusions.size() > searchProperties.getMaxAmountScan()) {
      throw tooLarge();
    }
    List<ReportEntry> selected = select(entries, criteria, matches);
    SpendingProjection spending =
        spendingProjectionService.allocate(
            resolved, selected, selectExclusions(exclusions, criteria, matches));
    List<SpendingLine> lines = destination(spending.lines(), category);
    List<SpendingExclusion> outside =
        category == null
            ? spending.exclusions()
            : spending.exclusions().stream()
                .filter(exclusion -> category.equals(exclusion.allocatedCategoryId()))
                .toList();

    // Como no Dashboard, as entradas usam o filtro de categoria na origem.
    List<ReportEntry> incomeEntries =
        ignoredOnly
            ? List.of()
            : category == null
                ? selected
                : select(
                    entryAssembler.entries(
                        userId,
                        queryResolver.resolve(
                            userId, query(criteria, period.from(), period.to(), category))),
                    criteria,
                    matches);
    BigDecimal income = categoryAggregator.incomeOf(incomeEntries);
    BigDecimal expenses = total(lines);

    Set<UUID> counted = new HashSet<>();
    lines.stream()
        .filter(line -> line.contribution().signum() != 0)
        .forEach(line -> counted.add(line.sourceId()));
    incomeEntries.stream()
        .filter(entry -> entry.direction() == Direction.INCOME)
        .forEach(entry -> counted.add(entry.sourceId()));

    TransactionSummaryView view =
        new TransactionSummaryView(
            period.scope(),
            period.from(),
            period.to(),
            MoneyAggregator.format(income),
            MoneyAggregator.format(expenses),
            MoneyAggregator.format(income.subtract(expenses)),
            counted.size(),
            excluded(outside),
            otherCurrencies(outside),
            carriedInstallments(userId, lines, period.from()),
            months(userId, criteria, period.to(), category, matches, ignoredOnly),
            matches.coverage());
    return new SummaryResult(view, spending.revision());
  }

  /**
   * Parcelas somadas no período cuja compra aparece na lista de um período anterior. A nota explica
   * por que a soma visível na lista difere do total.
   */
  private TransactionSummaryAmountView carriedInstallments(
      UUID userId, List<SpendingLine> lines, LocalDate from) {
    List<SpendingLine> installments =
        lines.stream()
            .filter(line -> "INVOICE_ITEM".equals(line.sourceType()))
            .filter(line -> line.transactionId() != null && line.contribution().signum() > 0)
            .toList();
    Map<UUID, LocalDate> purchaseDates =
        transactionQueryService.listDates(
            userId, installments.stream().map(SpendingLine::transactionId).distinct().toList());
    List<SpendingLine> carried =
        installments.stream()
            .filter(
                line -> {
                  LocalDate date = purchaseDates.get(line.transactionId());
                  return date != null && date.isBefore(from);
                })
            .toList();
    return carried.isEmpty()
        ? null
        : new TransactionSummaryAmountView(carried.size(), MoneyAggregator.format(total(carried)));
  }

  /** Saídas dos 12 meses civis que terminam no mês de {@code to}, numa única coleta. */
  private List<TransactionSummaryMonthView> months(
      UUID userId, SearchCriteria criteria, LocalDate to, UUID category, Matches matches) {
    return months(userId, criteria, to, category, matches, false);
  }

  private List<TransactionSummaryMonthView> months(
      UUID userId,
      SearchCriteria criteria,
      LocalDate to,
      UUID category,
      Matches matches,
      boolean ignoredOnly) {
    YearMonth last = YearMonth.from(to);
    YearMonth first = last.minusMonths(SERIES_MONTHS - 1L);
    if (ignoredOnly) {
      List<TransactionSummaryMonthView> zeros = new ArrayList<>();
      for (YearMonth month = first; !month.isAfter(last); month = month.plusMonths(1)) {
        zeros.add(
            new TransactionSummaryMonthView(
                month.toString(), MoneyAggregator.format(MoneyAggregator.zero())));
      }
      return zeros;
    }
    ResolvedReportQuery window =
        queryResolver.resolve(userId, query(criteria, first.atDay(1), last.atEndOfMonth(), null));
    Map<YearMonth, List<ReportEntry>> byMonth = new LinkedHashMap<>();
    for (ReportEntry entry :
        select(entryAssembler.monthlyEntries(userId, window), criteria, matches)) {
      byMonth
          .computeIfAbsent(YearMonth.from(entry.analysisDate()), ignored -> new ArrayList<>())
          .add(entry);
    }
    List<TransactionSummaryMonthView> result = new ArrayList<>();
    for (YearMonth month = first; !month.isAfter(last); month = month.plusMonths(1)) {
      SpendingProjection spending =
          spendingProjectionService.allocate(
              window, byMonth.getOrDefault(month, List.of()), List.of());
      result.add(
          new TransactionSummaryMonthView(
              month.toString(),
              MoneyAggregator.format(total(destination(spending.lines(), category)))));
    }
    return result;
  }

  private Period period(SearchCriteria criteria) {
    LocalDate from = criteria.from();
    LocalDate to = criteria.to();
    Scope scope = from == null && to == null ? Scope.LAST_12_MONTHS : Scope.PERIOD;
    if (to == null) {
      LocalDate today = clock.today();
      to = from != null && from.isAfter(today) ? from : today;
    }
    if (from == null) {
      from = to.withDayOfMonth(1).minusMonths(SERIES_MONTHS - 1L);
    }
    if (from.isAfter(to)) {
      throw new ValidationException("from", "A data inicial deve ser anterior à data final.");
    }
    if (ChronoUnit.DAYS.between(from, to) >= MAX_PERIOD_DAYS) {
      throw tooLarge();
    }
    return new Period(scope, from, to);
  }

  /** Lançamentos permitidos pela busca e pelo status; {@code ids} nulo não restringe. */
  private Matches matches(UUID userId, SearchCriteria criteria) {
    Set<UUID> ids = null;
    SearchCoverage coverage = null;
    if (!criteria.terms().isEmpty()) {
      // Categoria, tipo e origem ficam com a projeção: um reembolso segue a compra original.
      TransactionSearchQueryService.MatchingIds found =
          searchQueryService.matchingIds(
              userId,
              new SearchCriteria(
                  criteria.terms(),
                  criteria.prefix(),
                  criteria.accountId(),
                  null,
                  false,
                  null,
                  null,
                  null,
                  null,
                  null,
                  null,
                  null,
                  null,
                  criteria.excludedFromAnalysis()),
              searchProperties.getMaxAmountScan());
      if (found.overCap()) {
        throw tooLarge();
      }
      ids = new HashSet<>(found.ids());
      coverage = found.coverage();
    }
    if (criteria.status() != null
        && !criteria.status().isBlank()
        && !"ALL".equals(criteria.status())) {
      Set<UUID> withStatus =
          transactionQueryService.idsWithStatus(userId, status(criteria.status()));
      if (ids == null) {
        ids = new HashSet<>(withStatus);
      } else {
        ids.retainAll(withStatus);
      }
    }
    return new Matches(ids, coverage);
  }

  /** Só há entradas em BRL: outra moeda escolhida zera o consolidado. */
  private static List<ReportEntry> select(
      List<ReportEntry> entries, SearchCriteria criteria, Matches matches) {
    if (criteria.currency() != null && !BRL.equalsIgnoreCase(criteria.currency())) {
      return List.of();
    }
    return entries.stream().filter(entry -> matches.allows(entry.transactionId())).toList();
  }

  private static List<SpendingExclusion> selectExclusions(
      List<SpendingExclusion> exclusions, SearchCriteria criteria, Matches matches) {
    Predicate<SpendingExclusion> currency =
        exclusion ->
            criteria.currency() == null
                || criteria.currency().equalsIgnoreCase(exclusion.originalCurrency());
    return exclusions.stream()
        .filter(currency)
        .filter(exclusion -> matches.allows(exclusion.transactionId()))
        .toList();
  }

  private static List<SpendingLine> destination(List<SpendingLine> lines, UUID category) {
    return category == null
        ? lines
        : lines.stream().filter(line -> category.equals(line.allocatedCategoryId())).toList();
  }

  private static BigDecimal total(List<SpendingLine> lines) {
    return lines.stream()
        .map(SpendingLine::contribution)
        .reduce(MoneyAggregator.zero(), MoneyAggregator::sum);
  }

  private static List<TransactionSummaryExclusionView> excluded(List<SpendingExclusion> outside) {
    Map<Reason, Integer> counts = new EnumMap<>(Reason.class);
    Map<Reason, BigDecimal> amounts = new EnumMap<>(Reason.class);
    Map<Reason, Set<UUID>> ignoredOrigins = new EnumMap<>(Reason.class);
    for (SpendingExclusion exclusion : outside) {
      Reason reason = reason(exclusion.reasonCode());
      if (reason == null) {
        continue;
      }
      if (reason == Reason.IGNORED_BY_USER) {
        // Uma origem marcada conta uma vez, mesmo que também conste de outro motivo.
        ignoredOrigins
            .computeIfAbsent(reason, ignored -> new HashSet<>())
            .add(exclusion.sourceId());
        continue;
      }
      counts.merge(reason, 1, Integer::sum);
      if (reason != Reason.FOREIGN_CURRENCY) {
        amounts.merge(reason, exclusion.originalAmount().abs(), MoneyAggregator::sum);
      }
    }
    for (Map.Entry<Reason, Set<UUID>> entry : ignoredOrigins.entrySet()) {
      counts.put(entry.getKey(), entry.getValue().size());
    }
    return counts.entrySet().stream()
        .map(
            entry ->
                new TransactionSummaryExclusionView(
                    entry.getKey(),
                    entry.getValue(),
                    amounts.containsKey(entry.getKey())
                        ? MoneyAggregator.format(amounts.get(entry.getKey()))
                        : null))
        .toList();
  }

  /** Entradas não são "fora do resultado": elas somam em Entradas. */
  private static Reason reason(String code) {
    return switch (code) {
      case "INCOME" -> null;
      case "IGNORED_BY_USER" -> Reason.IGNORED_BY_USER;
      case "OWN_TRANSFER", "INVESTMENT_MOVEMENT" -> Reason.OWN_TRANSFER;
      case "INVOICE_PAYMENT" -> Reason.INVOICE_PAYMENT;
      case "PENDING_PURCHASE" -> Reason.PENDING;
      case "FOREIGN_CURRENCY" -> Reason.FOREIGN_CURRENCY;
      default -> Reason.OTHER;
    };
  }

  private static List<TransactionSummaryCurrencyView> otherCurrencies(
      List<SpendingExclusion> outside) {
    Map<String, List<BigDecimal>> byCurrency = new TreeMap<>();
    for (SpendingExclusion exclusion : outside) {
      if ("FOREIGN_CURRENCY".equals(exclusion.reasonCode())) {
        byCurrency
            .computeIfAbsent(exclusion.originalCurrency(), ignored -> new ArrayList<>())
            .add(exclusion.originalAmount());
      }
    }
    return byCurrency.entrySet().stream()
        .map(
            entry -> {
              BigDecimal income = MoneyAggregator.zero();
              BigDecimal expenses = MoneyAggregator.zero();
              for (BigDecimal amount : entry.getValue()) {
                if (amount.signum() > 0) {
                  income = MoneyAggregator.sum(income, amount);
                } else {
                  expenses = MoneyAggregator.sum(expenses, amount.abs());
                }
              }
              return new TransactionSummaryCurrencyView(
                  entry.getKey(),
                  entry.getValue().size(),
                  MoneyAggregator.format(income),
                  MoneyAggregator.format(expenses));
            })
        .toList();
  }

  private static TransactionSummaryView empty(Period period, SearchCoverage coverage) {
    String zero = MoneyAggregator.format(MoneyAggregator.zero());
    YearMonth last = YearMonth.from(period.to());
    List<TransactionSummaryMonthView> months = new ArrayList<>();
    for (YearMonth month = last.minusMonths(SERIES_MONTHS - 1L);
        !month.isAfter(last);
        month = month.plusMonths(1)) {
      months.add(new TransactionSummaryMonthView(month.toString(), zero));
    }
    return new TransactionSummaryView(
        period.scope(),
        period.from(),
        period.to(),
        zero,
        zero,
        zero,
        0,
        List.of(),
        List.of(),
        null,
        months,
        coverage);
  }

  private static ReportQuery query(
      SearchCriteria criteria, LocalDate from, LocalDate to, UUID category) {
    return new ReportQuery(
        from,
        to,
        "MONTH",
        criteria.accountId() == null ? null : List.of(criteria.accountId()),
        category,
        criteria.type(),
        criteria.origin(),
        criteria.minAmount() == null ? null : criteria.minAmount().toPlainString(),
        criteria.maxAmount() == null ? null : criteria.maxAmount().toPlainString(),
        null,
        criteria.tagId());
  }

  private static TransactionStatus status(String value) {
    try {
      return TransactionStatus.valueOf(value);
    } catch (IllegalArgumentException exception) {
      throw new ValidationException("status", "Valor inválido para status.");
    }
  }

  private static ApiException tooLarge() {
    return new ApiException(
        HttpStatus.CONFLICT,
        ErrorCode.SUMMARY_TOO_LARGE,
        "Há lançamentos demais para somar. Escolha um período menor.");
  }

  private record Period(Scope scope, LocalDate from, LocalDate to) {}

  private record Matches(Set<UUID> ids, SearchCoverage coverage) {
    boolean allows(UUID transactionId) {
      return ids == null || (transactionId != null && ids.contains(transactionId));
    }
  }
}
