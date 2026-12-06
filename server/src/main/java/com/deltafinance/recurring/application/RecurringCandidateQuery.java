package com.deltafinance.recurring.application;

import com.deltafinance.recurring.application.RecurringViews.Candidate;
import com.deltafinance.recurring.application.RecurringViews.CandidatePage;
import com.deltafinance.recurring.domain.MatchOrigin;
import com.deltafinance.recurring.domain.RecurringMatchingPolicy;
import com.deltafinance.recurring.domain.RecurringOccurrence;
import com.deltafinance.recurring.infrastructure.persistence.RecurringStore;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.application.TransactionFact;
import com.deltafinance.transactions.application.TransactionFactService;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** Candidatos calculados sob demanda sobre o extrato local; nada é gravado nem pré-selecionado. */
@Service
public class RecurringCandidateQuery {

  private static final int MAX_RANGE_DAYS = 366;

  private final RecurringStore store;
  private final RecurringReferences references;
  private final RecurringFactClassifier classifier;
  private final RecurringAgendaQuery agendaQuery;
  private final RecurringCursorService cursors;
  private final TransactionFactService factService;
  private final Clock clock;

  RecurringCandidateQuery(
      RecurringStore store,
      RecurringReferences references,
      RecurringFactClassifier classifier,
      RecurringAgendaQuery agendaQuery,
      RecurringCursorService cursors,
      TransactionFactService factService,
      Clock clock) {
    this.store = store;
    this.references = references;
    this.classifier = classifier;
    this.agendaQuery = agendaQuery;
    this.cursors = cursors;
    this.factService = factService;
    this.clock = clock;
  }

  public CandidatePage candidates(
      UUID userId,
      UUID occurrenceId,
      String mode,
      LocalDate from,
      LocalDate to,
      String cursor,
      int pageSize) {
    MatchOrigin origin = mode(mode);
    if (pageSize < 1 || pageSize > 100) {
      throw new ValidationException("pageSize", "Use de 1 a 100 itens por página.");
    }
    agendaQuery.require(userId, occurrenceId);
    agendaQuery.refresh(userId);
    RecurringOccurrence occurrence = agendaQuery.require(userId, occurrenceId);

    LocalDate start;
    LocalDate end;
    if (origin == MatchOrigin.SUGGESTED) {
      start = occurrence.expectedOn().minusDays(RecurringMatchingPolicy.WINDOW_DAYS);
      end = occurrence.expectedOn().plusDays(RecurringMatchingPolicy.WINDOW_DAYS);
    } else {
      if (from == null || to == null || from.isAfter(to)) {
        throw new ValidationException("from", "Informe um período válido.");
      }
      if (ChronoUnit.DAYS.between(from, to) >= MAX_RANGE_DAYS) {
        throw new ValidationException("to", "Consulte no máximo 366 dias por vez.");
      }
      start = from;
      end = to;
    }
    RecurringReferences.Snapshot snapshot = references.load(userId);
    var extract = RecurringAgendaQuery.extract(snapshot, occurrence.accountId());
    // Associada ou pulada encerra a procura; sem valor previsto não há referência para sugerir.
    if (!occurrence.state(clock.today()).isOpen()
        || origin == MatchOrigin.SUGGESTED && occurrence.amount() == null
        || extract == null) {
      return new CandidatePage(List.of(), null, start, end, extract);
    }

    List<TransactionFact> facts =
        factService.effectiveInWindow(userId, occurrence.accountId(), start, end);
    Set<UUID> compatible = classifier.compatible(userId, snapshot, facts);
    Set<UUID> reserved = new HashSet<>(store.activeTransactionIds(userId));
    Set<UUID> ignored = new HashSet<>(store.ignoredTransactionIds(userId, occurrenceId));
    RecurringMatchingPolicy.Expectation expectation = expectation(occurrence);

    List<TransactionFact> eligible = new ArrayList<>();
    for (TransactionFact fact : facts) {
      RecurringMatchingPolicy.Entry entry = RecurringFactClassifier.entry(fact, compatible);
      boolean accepted =
          origin == MatchOrigin.MANUAL
              ? RecurringMatchingPolicy.selectable(expectation, entry)
              // A fonte atual não oferece contraparte estruturada: apenas valor exato.
              : !ignored.contains(fact.id())
                  && RecurringMatchingPolicy.suggestible(expectation, entry, false);
      if (accepted && !reserved.contains(fact.id())) {
        eligible.add(fact);
      }
    }
    eligible.sort(
        Comparator.comparing((TransactionFact fact) -> !exactAmount(occurrence, fact))
            .thenComparing(fact -> distance(occurrence, fact))
            .thenComparing(fact -> !sameCategory(occurrence, fact))
            .thenComparing(TransactionFact::id));

    String filters = occurrenceId + "|" + origin + "|" + start + "|" + end;
    String position = cursors.decode(userId, filters, cursor);
    int offset = position == null ? 0 : Integer.parseInt(position);
    int limit = Math.min(eligible.size(), offset + pageSize);
    List<Candidate> items = new ArrayList<>();
    for (int index = offset; index < limit; index++) {
      items.add(candidate(snapshot, occurrence, eligible.get(index), ignored));
    }
    return new CandidatePage(
        items,
        limit < eligible.size() ? cursors.encode(userId, filters, Integer.toString(limit)) : null,
        start,
        end,
        extract);
  }

  static MatchOrigin mode(String mode) {
    try {
      MatchOrigin origin = MatchOrigin.valueOf(Objects.requireNonNullElse(mode, ""));
      if (origin == MatchOrigin.AUTO) {
        // AUTO só nasce de uma decisão do servidor; nunca é um modo de entrada pública.
        throw new IllegalArgumentException("AUTO é somente leitura.");
      }
      return origin;
    } catch (IllegalArgumentException exception) {
      throw new ValidationException("mode", "Escolha SUGGESTED ou MANUAL.");
    }
  }

  static RecurringMatchingPolicy.Expectation expectation(RecurringOccurrence occurrence) {
    return new RecurringMatchingPolicy.Expectation(
        occurrence.accountId(),
        occurrence.currency(),
        occurrence.direction(),
        occurrence.expectedOn(),
        occurrence.amount());
  }

  private static Candidate candidate(
      RecurringReferences.Snapshot snapshot,
      RecurringOccurrence occurrence,
      TransactionFact fact,
      Set<UUID> ignored) {
    List<String> reasons = new ArrayList<>();
    List<String> divergences = new ArrayList<>();
    if (occurrence.amount() != null) {
      (exactAmount(occurrence, fact) ? reasons : divergences)
          .add(exactAmount(occurrence, fact) ? "EXACT_AMOUNT" : "AMOUNT_DIFFERS");
    }
    long days = distance(occurrence, fact);
    if (days > RecurringMatchingPolicy.WINDOW_DAYS) {
      divergences.add("DATE_OUTSIDE_WINDOW");
    } else {
      reasons.add(days == 0 ? "SAME_DAY" : "NEAR_DATE");
    }
    if (occurrence.categoryId() != null && fact.categoryId() != null) {
      if (sameCategory(occurrence, fact)) {
        reasons.add("SAME_CATEGORY");
      } else {
        divergences.add("CATEGORY_DIFFERS");
      }
    }
    if (ignored.contains(fact.id())) {
      divergences.add("PREVIOUSLY_IGNORED");
    }
    return new Candidate(RecurringAgendaQuery.summarize(snapshot, fact), reasons, divergences);
  }

  private static boolean exactAmount(RecurringOccurrence occurrence, TransactionFact fact) {
    return occurrence.amount() != null && fact.amount().abs().compareTo(occurrence.amount()) == 0;
  }

  private static long distance(RecurringOccurrence occurrence, TransactionFact fact) {
    return Math.abs(ChronoUnit.DAYS.between(occurrence.expectedOn(), fact.postedOn()));
  }

  private static boolean sameCategory(RecurringOccurrence occurrence, TransactionFact fact) {
    return occurrence.categoryId() != null && occurrence.categoryId().equals(fact.categoryId());
  }
}
