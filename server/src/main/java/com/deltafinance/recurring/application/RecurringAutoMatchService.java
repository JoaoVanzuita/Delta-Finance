package com.deltafinance.recurring.application;

import com.deltafinance.recurring.domain.MatchOrigin;
import com.deltafinance.recurring.domain.MatchState;
import com.deltafinance.recurring.domain.RecurringMatch;
import com.deltafinance.recurring.domain.RecurringMatchingPolicy;
import com.deltafinance.recurring.domain.RecurringOccurrence;
import com.deltafinance.recurring.infrastructure.persistence.RecurringStore;
import com.deltafinance.shared.events.BankProcessingCompletedEvent;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.application.TransactionFact;
import com.deltafinance.transactions.application.TransactionFactService;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

/**
 * Reconhecimento automático de ocorrências fixas depois da importação bancária.
 *
 * <p>Somente valor fixo, mesma conta, moeda e sentido, valor exato e janela de três dias. A
 * unicidade é bilateral: a ocorrência precisa ter um único lançamento e o lançamento uma única
 * ocorrência. Vetos IGNORED e desfazer AUTO impedem nova associação. Nada é gravado fora dos
 * registros da recorrência; valor, conta e histórico seguem os serviços existentes da F07.
 */
@Service
public class RecurringAutoMatchService {

  private static final int LOOKBACK_DAYS = 366;

  private final RecurringStore store;
  private final RecurringReferences references;
  private final RecurringFactClassifier classifier;
  private final RecurringProjection projection;
  private final RecurringMatchRevalidation revalidation;
  private final OccurrenceGenerationService generation;
  private final TransactionFactService factService;
  private final RecurringTransactions transactions;
  private final Clock clock;
  private final boolean autoConfirm;

  RecurringAutoMatchService(
      RecurringStore store,
      RecurringReferences references,
      RecurringFactClassifier classifier,
      RecurringProjection projection,
      RecurringMatchRevalidation revalidation,
      OccurrenceGenerationService generation,
      TransactionFactService factService,
      RecurringTransactions transactions,
      Clock clock,
      @Value("${delta.matching.auto-confirm:true}") boolean autoConfirm) {
    this.store = store;
    this.references = references;
    this.classifier = classifier;
    this.projection = projection;
    this.revalidation = revalidation;
    this.generation = generation;
    this.factService = factService;
    this.transactions = transactions;
    this.clock = clock;
    this.autoConfirm = autoConfirm;
  }

  @EventListener
  public void onBankProcessingCompleted(BankProcessingCompletedEvent event) {
    if (!autoConfirm) {
      return;
    }
    generation.ensureWindow(event.userId());
    transactions.decide(
        () -> {
          generation.lock(event.userId());
          revalidation.invalidateStale(event.userId());
          autoMatchLocked(event.userId());
          return null;
        });
  }

  /** Exige o bloqueio do titular e uma transação aberta. */
  int autoMatchLocked(UUID userId) {
    LocalDate today = clock.today();
    LocalDate from = today.minusDays(LOOKBACK_DAYS);
    LocalDate to = generation.windowEnd(userId, today);
    List<RecurringOccurrence> occurrences =
        store.agenda(
            userId,
            new RecurringStore.AgendaFilter(from, to, null, null, null, null, null),
            today,
            null,
            null,
            Integer.MAX_VALUE);
    List<RecurringOccurrence> eligible = new ArrayList<>();
    for (RecurringOccurrence occurrence : occurrences) {
      if (occurrence.amountMode() == com.deltafinance.recurring.domain.AmountMode.FIXED
          && occurrence.amount() != null
          && occurrence.availability() == com.deltafinance.recurring.domain.Availability.ACTIVE
          && !occurrence.skipped()
          && occurrence.activeMatch() == null
          && occurrence.state(today).isOpen()) {
        eligible.add(occurrence);
      }
    }
    if (eligible.isEmpty()) {
      return 0;
    }
    RecurringReferences.Snapshot snapshot = references.load(userId);
    Set<UUID> accountIds = new HashSet<>();
    for (RecurringOccurrence occurrence : eligible) {
      accountIds.add(occurrence.accountId());
    }
    List<TransactionFact> facts = new ArrayList<>();
    for (UUID accountId : accountIds) {
      facts.addAll(factService.effectiveInWindow(userId, accountId, from, to));
    }
    Set<UUID> compatible = classifier.compatible(userId, snapshot, facts);
    Set<UUID> reserved = new HashSet<>(store.activeTransactionIds(userId));

    List<Pair> pairs = new ArrayList<>();
    Map<UUID, Integer> occurrenceDegree = new HashMap<>();
    Map<UUID, Integer> factDegree = new HashMap<>();
    for (RecurringOccurrence occurrence : eligible) {
      Set<UUID> vetoed = new HashSet<>(store.vetoedAutoTransactionIds(userId, occurrence.id()));
      RecurringMatchingPolicy.Expectation expectation =
          RecurringCandidateQuery.expectation(occurrence);
      for (TransactionFact fact : facts) {
        if (reserved.contains(fact.id())
            || vetoed.contains(fact.id())
            || !compatible.contains(fact.id())
            || !RecurringMatchingPolicy.suggestible(
                expectation, RecurringFactClassifier.entry(fact, compatible), false)) {
          continue;
        }
        pairs.add(new Pair(occurrence, fact));
        occurrenceDegree.merge(occurrence.id(), 1, Integer::sum);
        factDegree.merge(fact.id(), 1, Integer::sum);
      }
    }
    int created = 0;
    for (Pair pair : pairs) {
      if (occurrenceDegree.get(pair.occurrence().id()) != 1
          || factDegree.get(pair.fact().id()) != 1) {
        continue;
      }
      RecurringMatch match =
          new RecurringMatch(
              UUID.randomUUID(),
              pair.occurrence().id(),
              pair.fact().id(),
              MatchOrigin.AUTO,
              MatchState.ACTIVE,
              1,
              pair.fact().materialRevision(),
              pair.fact().postedOn(),
              pair.fact().amount(),
              null,
              clock.now());
      store.insertMatch(userId, match);
      store.touchOccurrence(userId, pair.occurrence().id());
      store.insertHistory(
          userId,
          pair.occurrence().ruleId(),
          pair.occurrence().id(),
          match.id(),
          "MATCH_CONFIRMED",
          "SYSTEM",
          match.version(),
          null,
          null,
          null);
      created++;
    }
    return created;
  }

  private record Pair(RecurringOccurrence occurrence, TransactionFact fact) {}
}
