package com.deltafinance.recurring.application;

import com.deltafinance.recurring.domain.MatchState;
import com.deltafinance.recurring.domain.RecurringMatch;
import com.deltafinance.recurring.domain.RecurringMatchingPolicy;
import com.deltafinance.recurring.domain.RecurringOccurrence;
import com.deltafinance.recurring.infrastructure.persistence.RecurringStore;
import com.deltafinance.transactions.application.TransactionFact;
import com.deltafinance.transactions.application.TransactionFactService;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * Invalida vínculos cuja origem perdeu validade.
 *
 * <p>Compara a revisão material guardada no aceite, de modo que a perda seguida de recuperação
 * entre duas leituras também invalida. A previsão reabre na data e quantia originais; nova
 * associação exige nova decisão. Erro de leitura propaga e nunca é interpretado como remoção.
 */
@Service
public class RecurringMatchRevalidation {

  static final String SOURCE_REMOVED = "SOURCE_REMOVED";
  static final String SOURCE_CHANGED = "SOURCE_CHANGED";
  static final String SOURCE_INELIGIBLE = "SOURCE_INELIGIBLE";

  private final RecurringStore store;
  private final RecurringReferences references;
  private final RecurringFactClassifier classifier;
  private final TransactionFactService factService;
  private final RecurringTransactions transactions;
  private final OccurrenceGenerationService generation;

  RecurringMatchRevalidation(
      RecurringStore store,
      RecurringReferences references,
      RecurringFactClassifier classifier,
      TransactionFactService factService,
      RecurringTransactions transactions,
      OccurrenceGenerationService generation) {
    this.store = store;
    this.references = references;
    this.classifier = classifier;
    this.factService = factService;
    this.transactions = transactions;
    this.generation = generation;
  }

  public void revalidate(UUID userId) {
    if (store.activeMatches(userId).isEmpty()) {
      return;
    }
    transactions.write(
        () -> {
          generation.lock(userId);
          invalidateStale(userId);
          return null;
        });
  }

  /** Exige o bloqueio do titular. */
  void invalidateStale(UUID userId) {
    List<RecurringMatch> matches = store.activeMatches(userId);
    if (matches.isEmpty()) {
      return;
    }
    Map<UUID, TransactionFact> facts =
        factService
            .byIds(userId, matches.stream().map(RecurringMatch::transactionId).toList())
            .stream()
            .collect(Collectors.toMap(TransactionFact::id, Function.identity()));
    RecurringReferences.Snapshot snapshot = references.load(userId);
    Set<UUID> compatible = classifier.compatible(userId, snapshot, facts.values());
    for (RecurringMatch match : matches) {
      RecurringOccurrence occurrence =
          store.findOccurrence(userId, match.occurrenceId()).orElseThrow();
      String reason = reason(match, occurrence, facts.get(match.transactionId()), compatible);
      if (reason != null) {
        invalidate(userId, occurrence, match, reason);
      }
    }
  }

  /** Encerra o vínculo uma vez e registra o motivo. */
  void invalidate(
      UUID userId, RecurringOccurrence occurrence, RecurringMatch match, String reason) {
    store.endMatch(userId, match.id(), MatchState.INVALIDATED, reason);
    store.touchOccurrence(userId, occurrence.id());
    store.insertHistory(
        userId,
        occurrence.ruleId(),
        occurrence.id(),
        match.id(),
        "MATCH_INVALIDATED",
        "SYSTEM",
        match.version() + 1,
        null,
        reason,
        null);
  }

  private static String reason(
      RecurringMatch match,
      RecurringOccurrence occurrence,
      TransactionFact fact,
      Set<UUID> compatible) {
    if (fact == null) {
      return SOURCE_REMOVED;
    }
    // Categoria ou descrição com a mesma natureza não avançam a revisão e conservam o vínculo.
    if (match.observedRevision() != fact.materialRevision()
        || !fact.postedOn().equals(match.observedPostedOn())
        || fact.amount().compareTo(match.observedAmount()) != 0) {
      return SOURCE_CHANGED;
    }
    RecurringMatchingPolicy.Expectation expectation =
        new RecurringMatchingPolicy.Expectation(
            occurrence.accountId(),
            occurrence.currency(),
            occurrence.direction(),
            occurrence.expectedOn(),
            occurrence.amount());
    return RecurringMatchingPolicy.selectable(
            expectation, RecurringFactClassifier.entry(fact, compatible))
        ? null
        : SOURCE_INELIGIBLE;
  }
}
