package com.deltafinance.recurring.application;

import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.recurring.application.RecurringViews.Agenda;
import com.deltafinance.recurring.application.RecurringViews.Coverage;
import com.deltafinance.recurring.application.RecurringViews.Extract;
import com.deltafinance.recurring.application.RecurringViews.History;
import com.deltafinance.recurring.application.RecurringViews.HistoryEntry;
import com.deltafinance.recurring.application.RecurringViews.HistoryTransaction;
import com.deltafinance.recurring.application.RecurringViews.MatchIdentity;
import com.deltafinance.recurring.application.RecurringViews.OccurrenceDetail;
import com.deltafinance.recurring.application.RecurringViews.Summary;
import com.deltafinance.recurring.application.RecurringViews.SummaryGroup;
import com.deltafinance.recurring.application.RecurringViews.Terms;
import com.deltafinance.recurring.application.RecurringViews.TransactionSummary;
import com.deltafinance.recurring.domain.Direction;
import com.deltafinance.recurring.domain.OccurrenceState;
import com.deltafinance.recurring.domain.RecurringMatch;
import com.deltafinance.recurring.domain.RecurringOccurrence;
import com.deltafinance.recurring.infrastructure.persistence.RecurringStore;
import com.deltafinance.security.OwnershipGuard;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.application.TransactionFact;
import com.deltafinance.transactions.application.TransactionFactService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

/** Agenda, detalhe, resumo e histórico, sempre depois de completar a janela e revalidar. */
@Service
public class RecurringAgendaQuery {

  private static final int MAX_RANGE_DAYS = 366;

  private final RecurringStore store;
  private final RecurringReferences references;
  private final RecurringProjection projection;
  private final OccurrenceGenerationService generation;
  private final RecurringMatchRevalidation revalidation;
  private final RecurringCursorService cursors;
  private final RecurringRuleService ruleService;
  private final TransactionFactService factService;
  private final OwnershipGuard ownershipGuard;
  private final JsonMapper jsonMapper;
  private final Clock clock;

  RecurringAgendaQuery(
      RecurringStore store,
      RecurringReferences references,
      RecurringProjection projection,
      OccurrenceGenerationService generation,
      RecurringMatchRevalidation revalidation,
      RecurringCursorService cursors,
      RecurringRuleService ruleService,
      TransactionFactService factService,
      OwnershipGuard ownershipGuard,
      JsonMapper jsonMapper,
      Clock clock) {
    this.store = store;
    this.references = references;
    this.projection = projection;
    this.generation = generation;
    this.revalidation = revalidation;
    this.cursors = cursors;
    this.ruleService = ruleService;
    this.factService = factService;
    this.ownershipGuard = ownershipGuard;
    this.jsonMapper = jsonMapper;
    this.clock = clock;
  }

  public record AgendaRequest(
      LocalDate from,
      LocalDate to,
      UUID accountId,
      UUID categoryId,
      String direction,
      String currency,
      String state,
      String cursor,
      int pageSize) {}

  public Agenda agenda(UUID userId, AgendaRequest request) {
    requireRange(request.from(), request.to());
    if (request.pageSize() < 1 || request.pageSize() > 100) {
      throw new ValidationException("pageSize", "Use de 1 a 100 itens por página.");
    }
    Direction direction = parse(Direction.class, request.direction(), "direction");
    OccurrenceState state = parse(OccurrenceState.class, request.state(), "state");
    refresh(userId);
    RecurringReferences.Snapshot snapshot = references.load(userId);
    RecurringRuleService.requireOwned(snapshot, request.accountId(), request.categoryId());

    LocalDate today = clock.today();
    LocalDate windowEnd = generation.windowEnd(userId, today);
    // O futuro é limitado ao horizonte; o histórico segue o intervalo pedido.
    LocalDate to = request.to().isAfter(windowEnd) ? windowEnd : request.to();
    String filters =
        String.join(
            "|",
            request.from().toString(),
            request.to().toString(),
            Objects.toString(request.accountId()),
            Objects.toString(request.categoryId()),
            Objects.toString(direction),
            Objects.toString(request.currency()),
            Objects.toString(state));
    String position = cursors.decode(userId, filters, request.cursor());
    LocalDate afterDate = position == null ? null : LocalDate.parse(position.split("/")[0]);
    UUID afterId = position == null ? null : UUID.fromString(position.split("/")[1]);

    List<RecurringOccurrence> rows =
        to.isBefore(request.from())
            ? List.of()
            : store.agenda(
                userId,
                new RecurringStore.AgendaFilter(
                    request.from(),
                    to,
                    request.accountId(),
                    request.categoryId(),
                    direction,
                    request.currency(),
                    state),
                today,
                afterDate,
                afterId,
                request.pageSize() + 1);
    boolean more = rows.size() > request.pageSize();
    List<RecurringOccurrence> page = more ? rows.subList(0, request.pageSize()) : rows;
    String next =
        more
            ? cursors.encode(
                userId, filters, page.getLast().expectedOn() + "/" + page.getLast().id())
            : null;
    var preference = store.findPreference(userId).orElse(null);
    Coverage coverage =
        preference == null
                || preference.gapFrom() == null
                || preference.gapTo().isBefore(request.from())
                || preference.gapFrom().isAfter(request.to())
            ? new Coverage(true, null, null)
            : new Coverage(false, preference.gapFrom(), preference.gapTo());
    return new Agenda(
        page.stream().map(occurrence -> projection.view(snapshot, occurrence)).toList(),
        next,
        today,
        clock.zone().getId(),
        to,
        coverage);
  }

  /** Totais do mês inteiro; conta e categoria da lista não restringem o resumo. */
  public Summary summary(
      UUID userId, LocalDate from, LocalDate to, String currency, String direction) {
    if (from == null || to == null || from.isAfter(to)) {
      throw new ValidationException("from", "Informe um período válido.");
    }
    if (!YearMonth.from(from).equals(YearMonth.from(to))) {
      throw new ValidationException("to", "O resumo usa um único mês-calendário.");
    }
    Direction wanted = parse(Direction.class, direction, "direction");
    refresh(userId);
    YearMonth month = YearMonth.from(from);
    LocalDate today = clock.today();
    LocalDate windowEnd = generation.windowEnd(userId, today);

    Map<String, List<BigDecimal>> groups = new TreeMap<>();
    for (RecurringOccurrence occurrence : projection.month(userId, month)) {
      if (wanted != null && occurrence.direction() != wanted
          || currency != null && !occurrence.currency().equals(currency)) {
        continue;
      }
      List<BigDecimal> open =
          groups.computeIfAbsent(
              occurrence.direction() + "/" + occurrence.currency(), key -> new ArrayList<>());
      if (occurrence.isOpenExpectation(today, windowEnd)) {
        open.add(occurrence.amount());
      }
    }
    List<SummaryGroup> result = new ArrayList<>();
    groups.forEach(
        (key, amounts) -> {
          var group = RecurringProjection.group(amounts);
          String[] parts = key.split("/");
          result.add(
              new SummaryGroup(
                  parts[0],
                  parts[1],
                  group.knownAmount(),
                  group.openCount(),
                  group.unknownCount(),
                  group.partial()));
        });
    return new Summary(RecurringProjection.SCOPE, month.toString(), today, result);
  }

  public OccurrenceDetail detail(UUID userId, UUID occurrenceId) {
    refresh(userId);
    RecurringOccurrence occurrence = require(userId, occurrenceId);
    RecurringReferences.Snapshot snapshot = references.load(userId);
    RecurringMatch match = occurrence.activeMatch();
    TransactionSummary transaction = null;
    if (match != null) {
      transaction =
          factService.byIds(userId, List.of(match.transactionId())).stream()
              .findFirst()
              .map(fact -> summarize(snapshot, fact))
              .orElse(null);
    }
    return new OccurrenceDetail(
        projection.view(snapshot, occurrence),
        match == null || transaction == null
            ? null
            : new MatchIdentity(match.id(), match.version(), match.transactionId()),
        transaction,
        projection.returnsToAgenda(userId, occurrence),
        extract(snapshot, occurrence.accountId()),
        entries(
            userId,
            store.history(userId, occurrence.ruleId(), occurrenceId, null, null, null, 100)));
  }

  public History history(
      UUID userId, UUID ruleId, LocalDate from, LocalDate to, String cursor, int pageSize) {
    if (pageSize < 1 || pageSize > 100) {
      throw new ValidationException("pageSize", "Use de 1 a 100 itens por página.");
    }
    if (from != null && to != null && from.isAfter(to)) {
      throw new ValidationException("from", "Informe um período válido.");
    }
    ruleService.require(userId, ruleId);
    refresh(userId);
    String filters = ruleId + "|" + from + "|" + to;
    String position = cursors.decode(userId, filters, cursor);
    List<RecurringStore.HistoryRow> rows =
        store.history(
            userId,
            ruleId,
            null,
            from == null ? null : from.atStartOfDay(clock.zone()).toInstant(),
            to == null ? null : to.plusDays(1).atStartOfDay(clock.zone()).toInstant(),
            position == null ? null : Long.valueOf(position),
            pageSize + 1);
    boolean more = rows.size() > pageSize;
    List<RecurringStore.HistoryRow> page = more ? rows.subList(0, pageSize) : rows;
    return new History(
        entries(userId, page),
        more ? cursors.encode(userId, filters, Long.toString(page.getLast().sequence())) : null);
  }

  void refresh(UUID userId) {
    generation.ensureWindow(userId);
    revalidation.revalidate(userId);
  }

  RecurringOccurrence require(UUID userId, UUID occurrenceId) {
    return ownershipGuard.require(
        userId,
        "recurring_occurrence",
        occurrenceId,
        () -> store.findOccurrence(userId, occurrenceId));
  }

  static TransactionSummary summarize(RecurringReferences.Snapshot snapshot, TransactionFact fact) {
    return new TransactionSummary(
        fact.id(),
        fact.status(),
        fact.postedOn(),
        Money.plain(fact.amount().abs()),
        fact.currency(),
        fact.amount().signum() > 0 ? "INCOME" : "EXPENSE",
        snapshot.account(fact.accountId()),
        snapshot.category(fact.categoryId()),
        fact.description(),
        fact.source());
  }

  /** Origem, atualização e cobertura conhecidas da conta; falha remota não apaga o extrato. */
  static Extract extract(RecurringReferences.Snapshot snapshot, UUID accountId) {
    AccountView account = snapshot.accounts().get(accountId);
    if (account == null) {
      return null;
    }
    String connection = account.connectionStatus();
    boolean failed =
        connection != null && !List.of("ACTIVE", "SYNCED", "SYNCING").contains(connection);
    return new Extract(
        account.origin(),
        account.lastSyncAt(),
        failed,
        "PARTIAL".equals(account.balanceCoverageState()));
  }

  private List<HistoryEntry> entries(UUID userId, List<RecurringStore.HistoryRow> rows) {
    List<UUID> ids =
        rows.stream()
            .map(RecurringStore.HistoryRow::transactionId)
            .filter(Objects::nonNull)
            .distinct()
            .toList();
    Map<UUID, TransactionFact> facts =
        factService.byIds(userId, ids).stream()
            .collect(Collectors.toMap(TransactionFact::id, Function.identity()));
    return rows.stream().map(row -> entry(row, facts)).toList();
  }

  private HistoryEntry entry(RecurringStore.HistoryRow row, Map<UUID, TransactionFact> facts) {
    HistoryTransaction transaction = null;
    if (row.transactionId() != null) {
      TransactionFact fact = facts.get(row.transactionId());
      transaction =
          new HistoryTransaction(
              row.transactionId(),
              row.observedPostedOn(),
              row.observedAmount() == null ? null : Money.plain(row.observedAmount().abs()),
              fact == null ? null : fact.description());
    }
    return new HistoryEntry(
        row.id(),
        row.occurredAt().truncatedTo(ChronoUnit.MILLIS),
        row.actor(),
        row.action(),
        row.version(),
        row.effectiveOn(),
        row.reason(),
        row.occurrenceId(),
        row.expectedOn(),
        transaction,
        row.details() == null ? null : jsonMapper.readValue(row.details(), Terms.class));
  }

  private static void requireRange(LocalDate from, LocalDate to) {
    if (from == null || to == null || from.isAfter(to)) {
      throw new ValidationException("from", "Informe um período válido.");
    }
    if (ChronoUnit.DAYS.between(from, to) >= MAX_RANGE_DAYS) {
      throw new ValidationException("to", "Consulte no máximo 366 dias por vez.");
    }
  }

  private static <E extends Enum<E>> E parse(Class<E> type, String value, String field) {
    if (value == null) {
      return null;
    }
    try {
      return Enum.valueOf(type, value);
    } catch (IllegalArgumentException exception) {
      throw new ValidationException(field, "Escolha uma opção válida.");
    }
  }
}
