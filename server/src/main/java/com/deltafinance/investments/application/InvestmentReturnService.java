package com.deltafinance.investments.application;

import com.deltafinance.investments.application.InvestmentReturnSnapshotReader.Observation;
import com.deltafinance.investments.application.InvestmentReturnSnapshotReader.Position;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.time.Clock;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Série mensal de rendimento da carteira em BRL.
 *
 * <p>Uma leitura por consulta: fechamentos em lote, fluxos de principal uma vez, livro de proventos
 * uma vez e posições atuais uma vez. A função de cálculo é pura. Nenhum valor ausente é convertido
 * em zero: a cobertura e o motivo acompanham o mês.
 */
@Service
public class InvestmentReturnService {

  private static final String BRL = "BRL";
  private static final int MAX_MONTHS = 36;
  private static final Set<String> KNOWN_CLASSES =
      Set.of(
          "FII",
          "ACAO",
          "BDR",
          "DERIVATIVO",
          "RENDA_FIXA",
          "FUNDO",
          "ETF",
          "TITULO",
          "COE",
          "OUTRO");
  private static final String NO_OPENING_VALUE = "NO_OPENING_VALUE";
  private static final String MISSING_SNAPSHOT = "MISSING_SNAPSHOT";
  private static final String PARTIAL_PERIOD = "PARTIAL_PERIOD";
  private static final String POSITION_UNAVAILABLE = "POSITION_UNAVAILABLE";
  private static final String FOREIGN_CURRENCY = "FOREIGN_CURRENCY";
  private static final String INCOMPLETE_FLOWS = "INCOMPLETE_FLOWS";
  private static final String CLASS_UNATTRIBUTED = "CLASS_UNATTRIBUTED";
  private static final String STALE_POSITION = "STALE_POSITION";

  private final InvestmentReturnSnapshotReader snapshotReader;
  private final InvestmentFlowService flowService;
  private final InvestmentIncomeAggregationService incomeAggregation;
  private final InvestmentQueryService queryService;
  private final InvestmentPreferenceService preferenceService;
  private final Clock clock;

  public InvestmentReturnService(
      InvestmentReturnSnapshotReader snapshotReader,
      InvestmentFlowService flowService,
      InvestmentIncomeAggregationService incomeAggregation,
      InvestmentQueryService queryService,
      InvestmentPreferenceService preferenceService,
      Clock clock) {
    this.snapshotReader = snapshotReader;
    this.flowService = flowService;
    this.incomeAggregation = incomeAggregation;
    this.queryService = queryService;
    this.preferenceService = preferenceService;
    this.clock = clock;
  }

  public InvestmentReturnView returns(UUID userId, String from, String to, String assetClass) {
    LocalDate today = clock.today();
    YearMonth current = YearMonth.from(today);
    YearMonth requestedTo = to == null || to.isBlank() ? current : month(to, "to");
    if (requestedTo.isAfter(current)) {
      throw new ValidationException("to", "O mês consultado não pode ser futuro.");
    }
    YearMonth requestedFrom = from == null || from.isBlank() ? null : month(from, "from");
    if (requestedFrom != null) {
      if (requestedFrom.isAfter(requestedTo)) {
        throw new ValidationException("from", "O mês inicial deve ser anterior ou igual ao final.");
      }
      if (ChronoUnit.MONTHS.between(requestedFrom, requestedTo) + 1 > MAX_MONTHS) {
        throw new ValidationException(
            "from", "A série mensal aceita no máximo " + MAX_MONTHS + " meses por consulta.");
      }
    }

    List<InvestmentHoldingView> holdings = queryService.currentHoldings(userId);
    Map<UUID, String> classByInvestment = new HashMap<>();
    Set<String> knownClasses = new LinkedHashSet<>(KNOWN_CLASSES);
    for (InvestmentHoldingView holding : holdings) {
      if (holding.assetClass() != null && !holding.assetClass().isBlank()) {
        classByInvestment.put(holding.id(), holding.assetClass());
        knownClasses.add(holding.assetClass());
      }
    }
    String filter = normalizeClass(assetClass);

    YearMonth windowStart = requestedTo.minusMonths(MAX_MONTHS - 1);
    YearMonth searchFrom = requestedFrom == null ? windowStart : requestedFrom;
    LocalDate searchStart = searchFrom.atDay(1).minusDays(1);
    LocalDate searchEnd = requestedTo.equals(current) ? today : requestedTo.atEndOfMonth();
    List<Observation> observations = snapshotReader.observations(userId, searchStart, searchEnd);
    Map<LocalDate, Observation> byDate = new LinkedHashMap<>();
    for (Observation observation : observations) {
      byDate.put(observation.referenceDate(), observation);
      for (Position position : observation.positions()) {
        if (position.assetClass() != null && !position.assetClass().isBlank()) {
          knownClasses.add(position.assetClass());
          if (position.investmentId() != null) {
            classByInvestment.putIfAbsent(position.investmentId(), position.assetClass());
          }
        }
      }
    }
    if (filter != null && !knownClasses.contains(filter)) {
      throw new ValidationException("assetClass", "Classe de ativo desconhecida para o titular.");
    }
    InvestmentFlowService.FlowSet flowSet = flowService.assetFlows(userId, searchStart, searchEnd);
    ResolvedIncomeLedger ledger = incomeAggregation.ledger(userId);
    InvestmentPreferenceService.InvestmentPreferenceView preference =
        preferenceService.find(userId).orElse(null);
    BigDecimal reference =
        preference == null || preference.referenceMonthlyRate() == null
            ? null
            : new BigDecimal(preference.referenceMonthlyRate());

    YearMonth effectiveFrom =
        requestedFrom == null
            ? firstCalculable(observations, windowStart, requestedTo, current)
            : requestedFrom;

    List<InvestmentReturnCalculator.MonthResult> results = new ArrayList<>();
    for (YearMonth month = effectiveFrom;
        !month.isAfter(requestedTo);
        month = month.plusMonths(1)) {
      results.add(
          month(
              month, current, today, byDate, flowSet, ledger, holdings, classByInvestment, filter));
    }
    InvestmentReturnCalculator.Accumulated accumulated =
        InvestmentReturnCalculator.accumulated(results, effectiveFrom, requestedTo);
    return view(effectiveFrom, requestedTo, filter, preference, results, accumulated);
  }

  private InvestmentReturnCalculator.MonthResult month(
      YearMonth month,
      YearMonth current,
      LocalDate today,
      Map<LocalDate, Observation> byDate,
      InvestmentFlowService.FlowSet flowSet,
      ResolvedIncomeLedger ledger,
      List<InvestmentHoldingView> holdings,
      Map<UUID, String> classByInvestment,
      String filter) {
    boolean throughToday = month.equals(current);
    LocalDate openingBoundary = month.atDay(1).minusDays(1);
    LocalDate closingBoundary = throughToday ? today : month.atEndOfMonth();
    Set<String> reasons = new LinkedHashSet<>();

    Observation opening = byDate.get(openingBoundary);
    Map<UUID, Line> startLines = null;
    LocalDate startDate = null;
    if (opening != null && opening.hasInvestmentEvidence()) {
      startLines = lines(opening.positions());
      startDate = opening.referenceDate();
    } else if (throughToday) {
      // Uma captura intramês pode servir de base apenas para a prévia do mês corrente.
      Observation preview = latestIntramonth(byDate, month, today);
      if (preview != null) {
        opening = preview;
        startLines = lines(preview.positions());
        startDate = preview.referenceDate();
        reasons.add(PARTIAL_PERIOD);
      }
    }
    if (startLines == null) {
      reasons.add(NO_OPENING_VALUE);
    }

    Map<UUID, Line> endLines;
    if (throughToday) {
      endLines = currentLines(holdings);
      for (InvestmentHoldingView holding : holdings) {
        if (!BRL.equalsIgnoreCase(holding.currency())) {
          reasons.add(FOREIGN_CURRENCY);
        }
        if (holding.stale()) {
          reasons.add(STALE_POSITION);
        }
      }
      reasons.add(PARTIAL_PERIOD);
    } else {
      Observation closing = byDate.get(closingBoundary);
      if (closing != null && closing.hasInvestmentEvidence()) {
        endLines = lines(closing.positions());
      } else {
        endLines = null;
        reasons.add(MISSING_SNAPSHOT);
      }
    }

    if (opening != null) {
      inspect(opening.positions(), reasons);
    }
    if (!throughToday) {
      Observation closing = byDate.get(closingBoundary);
      if (closing != null) {
        inspect(closing.positions(), reasons);
      }
    }
    if (!flowSet.complete()) {
      reasons.add(INCOMPLETE_FLOWS);
    }

    Map<UUID, Line> startEligible = eligible(startLines, filter);
    Map<UUID, Line> endEligible = eligible(endLines, filter);
    Set<UUID> comparable =
        comparable(
            startEligible, endEligible, flowSet.flows(), startDate, closingBoundary, reasons);
    LocalDate flowStart = startDate == null ? openingBoundary : startDate;

    BigDecimal startValue = startLines == null ? null : sum(startEligible, comparable);
    BigDecimal endValue = endLines == null ? null : sum(endEligible, comparable);

    List<InvestmentReturnCalculator.Flow> flows = new ArrayList<>();
    BigDecimal netApplied = BigDecimal.ZERO;
    boolean restrictFlows = startEligible != null && endEligible != null;
    for (InvestmentFlowService.Flow flow : flowSet.flows()) {
      if (flow.date() == null || !flow.date().isAfter(flowStart)) {
        continue;
      }
      if (throughToday && flow.date().isAfter(today)) {
        continue;
      }
      if (!flow.date().isAfter(closingBoundary)) {
        if (!BRL.equalsIgnoreCase(flow.currency())) {
          reasons.add(FOREIGN_CURRENCY);
          continue;
        }
        if (restrictFlows && !comparable.contains(flow.investmentId())) {
          continue;
        }
        flows.add(new InvestmentReturnCalculator.Flow(flow.date(), flow.signedAmount()));
        netApplied = netApplied.add(flow.signedAmount());
      }
    }

    BigDecimal income = BigDecimal.ZERO;
    boolean unattributed = false;
    for (ResolvedIncomeLedger.Entry entry : ledger.entriesForPeriod(flowStart, closingBoundary)) {
      if (!BRL.equalsIgnoreCase(entry.currency())) {
        reasons.add(FOREIGN_CURRENCY);
        continue;
      }
      BigDecimal amount = decimal(entry.item().amount());
      if (amount == null) {
        continue;
      }
      if (filter != null) {
        UUID investmentId = entry.item().investmentId();
        if (investmentId == null) {
          unattributed = true;
          continue;
        }
        String entryClass = classByInvestment.get(investmentId);
        if (entryClass == null) {
          unattributed = true;
          continue;
        }
        if (!filter.equals(entryClass)) {
          continue;
        }
      }
      income = income.add(amount);
    }
    if (unattributed) {
      reasons.add(CLASS_UNATTRIBUTED);
    }

    boolean evidenceComplete =
        !throughToday && startValue != null && endValue != null && flowSet.complete();
    InvestmentReturnCalculator.MonthInput input =
        new InvestmentReturnCalculator.MonthInput(
            month,
            startDate,
            closingBoundary,
            throughToday,
            startValue,
            endValue,
            netApplied,
            income,
            flows,
            reasons,
            evidenceComplete);
    return InvestmentReturnCalculator.month(input);
  }

  private static Set<UUID> comparable(
      Map<UUID, Line> start,
      Map<UUID, Line> end,
      List<InvestmentFlowService.Flow> flows,
      LocalDate startDate,
      LocalDate closingBoundary,
      Set<String> reasons) {
    Set<UUID> comparable = new LinkedHashSet<>();
    if (start == null || end == null) {
      if (start != null) {
        comparable.addAll(start.keySet());
      }
      if (end != null) {
        comparable.addAll(end.keySet());
      }
      return comparable;
    }
    for (UUID id : start.keySet()) {
      if (end.containsKey(id)) {
        comparable.add(id);
      }
    }
    for (UUID id : end.keySet()) {
      if (start.containsKey(id)) {
        continue;
      }
      if (documented(flows, id, "BUY", startDate, closingBoundary)) {
        comparable.add(id);
      } else {
        reasons.add(POSITION_UNAVAILABLE);
      }
    }
    for (UUID id : start.keySet()) {
      if (end.containsKey(id)) {
        continue;
      }
      if (documented(flows, id, "SELL", startDate, closingBoundary)
          || documented(flows, id, "AMORTIZATION", startDate, closingBoundary)) {
        comparable.add(id);
      } else {
        reasons.add(POSITION_UNAVAILABLE);
      }
    }
    return comparable;
  }

  private static boolean documented(
      List<InvestmentFlowService.Flow> flows,
      UUID investmentId,
      String type,
      LocalDate startDate,
      LocalDate closingBoundary) {
    for (InvestmentFlowService.Flow flow : flows) {
      if (!investmentId.equals(flow.investmentId())
          || !type.equals(flow.type())
          || flow.date() == null
          || (startDate != null && !flow.date().isAfter(startDate))
          || flow.date().isAfter(closingBoundary)) {
        continue;
      }
      return true;
    }
    return false;
  }

  private static BigDecimal sum(Map<UUID, Line> lines, Set<UUID> ids) {
    if (lines == null) {
      return null;
    }
    BigDecimal total = BigDecimal.ZERO;
    for (UUID id : ids) {
      Line line = lines.get(id);
      if (line != null && line.value() != null) {
        total = total.add(line.value());
      }
    }
    return total;
  }

  private static void inspect(List<Position> positions, Set<String> reasons) {
    for (Position position : positions) {
      if (!BRL.equalsIgnoreCase(position.currency())) {
        reasons.add(FOREIGN_CURRENCY);
      }
      if (!position.included() || position.value() == null) {
        reasons.add(POSITION_UNAVAILABLE);
      }
      if (position.stale()) {
        reasons.add(STALE_POSITION);
      }
    }
  }

  private static Map<UUID, Line> lines(List<Position> positions) {
    Map<UUID, Line> lines = new LinkedHashMap<>();
    for (Position position : positions) {
      if (position.investmentId() == null) {
        continue;
      }
      lines.putIfAbsent(
          position.investmentId(),
          new Line(
              position.investmentId(),
              position.assetClass(),
              position.currency(),
              position.value(),
              position.included(),
              position.stale()));
    }
    return lines;
  }

  private static Map<UUID, Line> currentLines(List<InvestmentHoldingView> holdings) {
    Map<UUID, Line> lines = new LinkedHashMap<>();
    for (InvestmentHoldingView holding : holdings) {
      if (holding.unavailableAt() != null || "CLOSED".equals(holding.status())) {
        continue;
      }
      BigDecimal value = decimal(holding.balance());
      lines.put(
          holding.id(),
          new Line(
              holding.id(),
              holding.assetClass(),
              holding.currency(),
              value,
              value != null,
              holding.stale()));
    }
    return lines;
  }

  private static Map<UUID, Line> eligible(Map<UUID, Line> lines, String filter) {
    if (lines == null) {
      return null;
    }
    Map<UUID, Line> result = new LinkedHashMap<>();
    for (Line line : lines.values()) {
      if (!BRL.equalsIgnoreCase(line.currency())) {
        continue;
      }
      if (!line.included() || line.value() == null) {
        continue;
      }
      if (filter != null && !filter.equalsIgnoreCase(line.assetClass())) {
        continue;
      }
      result.put(line.id(), line);
    }
    return result;
  }

  private static Observation latestIntramonth(
      Map<LocalDate, Observation> byDate, YearMonth month, LocalDate today) {
    LocalDate first = month.atDay(1);
    Observation latest = null;
    for (Map.Entry<LocalDate, Observation> entry : byDate.entrySet()) {
      LocalDate date = entry.getKey();
      if (date.isBefore(first) || !date.isBefore(today)) {
        continue;
      }
      if (!entry.getValue().hasInvestmentEvidence()) {
        continue;
      }
      if (latest == null || date.isAfter(latest.referenceDate())) {
        latest = entry.getValue();
      }
    }
    return latest;
  }

  private static YearMonth firstCalculable(
      List<Observation> observations,
      YearMonth windowStart,
      YearMonth requestedTo,
      YearMonth current) {
    Map<LocalDate, Observation> byDate = new HashMap<>();
    for (Observation observation : observations) {
      byDate.put(observation.referenceDate(), observation);
    }
    for (YearMonth month = windowStart; !month.isAfter(requestedTo); month = month.plusMonths(1)) {
      Observation opening = byDate.get(month.atDay(1).minusDays(1));
      if (opening == null || !opening.hasInvestmentEvidence()) {
        continue;
      }
      if (month.equals(current)) {
        return month;
      }
      Observation closing = byDate.get(month.atEndOfMonth());
      if (closing != null && closing.hasInvestmentEvidence()) {
        return month;
      }
    }
    return requestedTo;
  }

  private static InvestmentReturnView view(
      YearMonth effectiveFrom,
      YearMonth to,
      String filter,
      InvestmentPreferenceService.InvestmentPreferenceView preference,
      List<InvestmentReturnCalculator.MonthResult> results,
      InvestmentReturnCalculator.Accumulated accumulated) {
    InvestmentReturnView.Preference preferenceView =
        preference == null
            ? null
            : new InvestmentReturnView.Preference(
                preference.referenceLabel(), preference.referenceMonthlyRate());
    BigDecimal reference =
        preference == null ? null : new BigDecimal(preference.referenceMonthlyRate());
    List<InvestmentReturnView.Month> months =
        results.stream()
            .map(
                result -> {
                  BigDecimal difference =
                      InvestmentReturnCalculator.difference(result.rate(), reference);
                  return new InvestmentReturnView.Month(
                      result.month().toString(),
                      result.startDate(),
                      result.endDate(),
                      result.throughToday(),
                      result.startValue() == null ? null : Money.plain(result.startValue()),
                      result.endValue() == null ? null : Money.plain(result.endValue()),
                      Money.plain(result.netApplied()),
                      Money.plain(result.income()),
                      result.appreciation() == null ? null : Money.plain(result.appreciation()),
                      result.gain() == null ? null : Money.plain(result.gain()),
                      result.rate() == null ? null : result.rate().toPlainString(),
                      reference == null
                          ? null
                          : reference.setScale(6, RoundingMode.HALF_EVEN).toPlainString(),
                      difference == null ? null : difference.toPlainString(),
                      result.quality(),
                      List.copyOf(result.reasons()));
                })
            .toList();
    InvestmentReturnView.Accumulated accumulatedView =
        new InvestmentReturnView.Accumulated(
            accumulated.from().toString(),
            accumulated.to().toString(),
            accumulated.rate() == null ? null : accumulated.rate().toPlainString(),
            accumulated.quality());
    return new InvestmentReturnView(
        effectiveFrom.toString(),
        to.toString(),
        filter,
        BRL,
        preferenceView,
        months,
        accumulatedView);
  }

  private static YearMonth month(String value, String field) {
    if (value == null || !value.matches("^[0-9]{4}-(0[1-9]|1[0-2])$")) {
      throw new ValidationException(field, "Informe o mês no formato AAAA-MM.");
    }
    return YearMonth.parse(value);
  }

  private static String normalizeClass(String value) {
    if (value == null || value.isBlank()) {
      return null;
    }
    return value.trim().toUpperCase(java.util.Locale.ROOT);
  }

  private static BigDecimal decimal(String value) {
    if (value == null || value.isBlank()) {
      return null;
    }
    try {
      return new BigDecimal(value);
    } catch (NumberFormatException exception) {
      return null;
    }
  }

  /** Linha observada em um limite, já com a evidência de inclusão. */
  private record Line(
      UUID id,
      String assetClass,
      String currency,
      BigDecimal value,
      boolean included,
      boolean stale) {}
}
