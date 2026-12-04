package com.deltafinance.recurring.application;

import com.deltafinance.recurring.application.RecurringViews.DecisionOutcome;
import com.deltafinance.recurring.application.RecurringViews.IgnoreOutcome;
import com.deltafinance.recurring.application.RecurringViews.UndoOutcome;
import com.deltafinance.recurring.domain.MatchOrigin;
import com.deltafinance.recurring.domain.MatchState;
import com.deltafinance.recurring.domain.RecurringMatch;
import com.deltafinance.recurring.domain.RecurringOccurrence;
import com.deltafinance.recurring.domain.RecurringRule;
import com.deltafinance.recurring.infrastructure.persistence.RecurringStore;
import com.deltafinance.security.OwnershipGuard;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.time.Clock;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** Pular, reabrir, ignorar um par e desfazer um vínculo: decisões distintas e versionadas. */
@Service
public class RecurringOccurrenceDecisionService {

  private final RecurringStore store;
  private final RecurringReferences references;
  private final RecurringProjection projection;
  private final RecurringAgendaQuery agendaQuery;
  private final RecurringMatchPreview previews;
  private final RecurringTransactions transactions;
  private final OccurrenceGenerationService generation;
  private final OwnershipGuard ownershipGuard;
  private final Clock clock;

  RecurringOccurrenceDecisionService(
      RecurringStore store,
      RecurringReferences references,
      RecurringProjection projection,
      RecurringAgendaQuery agendaQuery,
      RecurringMatchPreview previews,
      RecurringTransactions transactions,
      OccurrenceGenerationService generation,
      OwnershipGuard ownershipGuard,
      Clock clock) {
    this.store = store;
    this.references = references;
    this.projection = projection;
    this.agendaQuery = agendaQuery;
    this.previews = previews;
    this.transactions = transactions;
    this.generation = generation;
    this.ownershipGuard = ownershipGuard;
    this.clock = clock;
  }

  public DecisionOutcome decide(
      UUID userId, UUID occurrenceId, String action, Long expectedVersion) {
    boolean skip =
        switch (action == null ? "" : action) {
          case "SKIP" -> true;
          case "REOPEN" -> false;
          default -> throw new ValidationException("action", "Escolha SKIP ou REOPEN.");
        };
    agendaQuery.require(userId, occurrenceId);
    agendaQuery.refresh(userId);
    return transactions.write(
        () -> {
          generation.lock(userId);
          RecurringOccurrence occurrence = require(userId, occurrenceId, expectedVersion);
          boolean eligible = projection.returnsToAgenda(userId, occurrence);
          // Associada nunca pode ser pulada; pular só alcança uma data em aberto da agenda.
          if (occurrence.activeMatch() != null
              || occurrence.skipped() == skip
              || skip && !eligible) {
            throw RecurringErrors.versionConflict();
          }
          store.setSkipped(userId, occurrenceId, skip);
          if (!skip) {
            reapplyValidity(userId, occurrence);
          }
          store.insertHistory(
              userId,
              occurrence.ruleId(),
              occurrenceId,
              null,
              skip ? "SKIPPED" : "REOPENED",
              "OWNER",
              occurrence.version() + 1,
              null,
              null,
              null);
          RecurringOccurrence current = agendaQuery.require(userId, occurrenceId);
          boolean returns = !skip && projection.returnsToAgenda(userId, current);
          return new DecisionOutcome(
              projection.view(references.load(userId), current),
              projection.impact(userId, current, skip, returns, null),
              returns);
        });
  }

  /** Afasta apenas o par da sugestão; a busca manual continua alcançando o lançamento. */
  public IgnoreOutcome ignore(
      UUID userId, UUID occurrenceId, UUID transactionId, Long expectedVersion) {
    if (transactionId == null) {
      throw new ValidationException("transactionId", "Escolha um lançamento.");
    }
    agendaQuery.require(userId, occurrenceId);
    previews.requireFact(userId, transactionId);
    agendaQuery.refresh(userId);
    return transactions.write(
        () -> {
          generation.lock(userId);
          RecurringOccurrence occurrence = agendaQuery.require(userId, occurrenceId);
          if (!store.ignoredTransactionIds(userId, occurrenceId).contains(transactionId)) {
            require(userId, occurrenceId, expectedVersion);
            if (!occurrence.state(clock.today()).isOpen()) {
              throw RecurringErrors.versionConflict();
            }
            RecurringMatch ignored =
                new RecurringMatch(
                    UUID.randomUUID(),
                    occurrenceId,
                    transactionId,
                    MatchOrigin.SUGGESTED,
                    MatchState.IGNORED,
                    1,
                    null,
                    null,
                    null,
                    null,
                    clock.now());
            store.insertMatch(userId, ignored);
            store.insertHistory(
                userId,
                occurrence.ruleId(),
                occurrenceId,
                ignored.id(),
                "SUGGESTION_IGNORED",
                "OWNER",
                ignored.version(),
                null,
                null,
                null);
          }
          return new IgnoreOutcome(
              projection.view(references.load(userId), occurrence), transactionId, "IGNORED");
        });
  }

  public UndoOutcome undo(UUID userId, UUID matchId, Long expectedVersion) {
    requireMatch(userId, matchId);
    agendaQuery.refresh(userId);
    return transactions.write(
        () -> {
          generation.lock(userId);
          RecurringMatch match = requireMatch(userId, matchId);
          if (match.state() != MatchState.ACTIVE
              || expectedVersion == null
              || match.version() != expectedVersion) {
            throw RecurringErrors.versionConflict();
          }
          RecurringOccurrence before = agendaQuery.require(userId, match.occurrenceId());
          store.endMatch(userId, matchId, MatchState.UNDONE, null);
          store.touchOccurrence(userId, before.id());
          store.insertHistory(
              userId,
              before.ruleId(),
              before.id(),
              matchId,
              "MATCH_UNDONE",
              "OWNER",
              match.version() + 1,
              null,
              null,
              null);
          RecurringOccurrence current = agendaQuery.require(userId, before.id());
          boolean returns = projection.returnsToAgenda(userId, current);
          return new UndoOutcome(
              matchId,
              match.version() + 1,
              MatchState.UNDONE.name(),
              projection.view(references.load(userId), current),
              projection.impact(userId, current, false, returns, null),
              returns);
        });
  }

  /** Ao reabrir, a data volta a seguir a vigência atual da regra. */
  private void reapplyValidity(UUID userId, RecurringOccurrence occurrence) {
    LocalDate today = clock.today();
    if (occurrence.expectedOn().isBefore(today)) {
      return;
    }
    RecurringRule rule = store.findRule(userId, occurrence.ruleId()).orElseThrow().rule();
    store.updateOccurrenceTerms(rule, occurrence.id());
    generation.synchronize(rule, today, generation.windowEnd(userId, today));
  }

  private RecurringOccurrence require(UUID userId, UUID occurrenceId, Long expectedVersion) {
    RecurringOccurrence occurrence = agendaQuery.require(userId, occurrenceId);
    if (expectedVersion == null || occurrence.version() != expectedVersion) {
      throw RecurringErrors.versionConflict();
    }
    return occurrence;
  }

  private RecurringMatch requireMatch(UUID userId, UUID matchId) {
    return ownershipGuard.require(
        userId, "recurring_match", matchId, () -> store.findMatch(userId, matchId));
  }
}
