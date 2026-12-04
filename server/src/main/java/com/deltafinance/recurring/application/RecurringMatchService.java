package com.deltafinance.recurring.application;

import com.deltafinance.recurring.application.RecurringViews.MatchIdentity;
import com.deltafinance.recurring.application.RecurringViews.MatchOutcome;
import com.deltafinance.recurring.domain.MatchOrigin;
import com.deltafinance.recurring.domain.MatchState;
import com.deltafinance.recurring.domain.RecurringMatch;
import com.deltafinance.recurring.domain.RecurringOccurrence;
import com.deltafinance.recurring.infrastructure.persistence.RecurringStore;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.application.TransactionFact;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Confirmação explícita do par.
 *
 * <p>Relê a origem em transação serializável e grava apenas registros da recorrência e auditoria.
 * Nenhum lançamento, item, parcela ou pagamento é escrito.
 */
@Service
public class RecurringMatchService {

  private final RecurringStore store;
  private final RecurringReferences references;
  private final RecurringProjection projection;
  private final RecurringAgendaQuery agendaQuery;
  private final RecurringMatchPreview previews;
  private final RecurringTransactions transactions;
  private final OccurrenceGenerationService generation;
  private final Clock clock;

  RecurringMatchService(
      RecurringStore store,
      RecurringReferences references,
      RecurringProjection projection,
      RecurringAgendaQuery agendaQuery,
      RecurringMatchPreview previews,
      RecurringTransactions transactions,
      OccurrenceGenerationService generation,
      Clock clock) {
    this.store = store;
    this.references = references;
    this.projection = projection;
    this.agendaQuery = agendaQuery;
    this.previews = previews;
    this.transactions = transactions;
    this.generation = generation;
    this.clock = clock;
  }

  public MatchOutcome confirm(
      UUID userId, UUID occurrenceId, UUID transactionId, String mode, String reviewToken) {
    MatchOrigin origin = RecurringCandidateQuery.mode(mode);
    if (transactionId == null) {
      throw new ValidationException("transactionId", "Escolha um lançamento.");
    }
    agendaQuery.require(userId, occurrenceId);
    previews.requireFact(userId, transactionId);
    agendaQuery.refresh(userId);
    return transactions.decide(
        () -> {
          generation.lock(userId);
          RecurringOccurrence occurrence = agendaQuery.require(userId, occurrenceId);
          RecurringMatch existing = occurrence.activeMatch();
          // Mesmo par já ativo e ainda válido: devolve o resultado vigente sem segundo efeito.
          if (existing != null && existing.transactionId().equals(transactionId)) {
            TransactionFact fact = previews.requireFact(userId, transactionId);
            if (existing.observedRevision() == fact.materialRevision()) {
              return outcome(userId, occurrence, existing, fact);
            }
            throw RecurringErrors.reviewChanged();
          }
          RecurringMatchPreview.Review review =
              previews.review(userId, occurrenceId, transactionId, origin);
          if (!previews.accepts(reviewToken, review.state())) {
            throw RecurringErrors.reviewChanged();
          }
          TransactionFact fact = review.fact();
          RecurringMatch match =
              new RecurringMatch(
                  UUID.randomUUID(),
                  occurrenceId,
                  transactionId,
                  origin,
                  MatchState.ACTIVE,
                  1,
                  fact.materialRevision(),
                  fact.postedOn(),
                  fact.amount(),
                  null,
                  clock.now());
          store.insertMatch(userId, match);
          store.touchOccurrence(userId, occurrenceId);
          store.insertHistory(
              userId,
              occurrence.ruleId(),
              occurrenceId,
              match.id(),
              "MATCH_CONFIRMED",
              "OWNER",
              match.version(),
              null,
              null,
              null);
          return outcome(userId, agendaQuery.require(userId, occurrenceId), match, fact);
        });
  }

  private MatchOutcome outcome(
      UUID userId, RecurringOccurrence occurrence, RecurringMatch match, TransactionFact fact) {
    RecurringReferences.Snapshot snapshot = references.load(userId);
    return new MatchOutcome(
        new MatchIdentity(match.id(), match.version(), match.transactionId()),
        projection.view(snapshot, occurrence),
        RecurringAgendaQuery.summarize(snapshot, fact),
        projection.impact(userId, occurrence, true, false, fact.amount().abs()));
  }
}
