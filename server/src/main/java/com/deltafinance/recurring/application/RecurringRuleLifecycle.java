package com.deltafinance.recurring.application;

import com.deltafinance.recurring.application.RecurringViews.RuleView;
import com.deltafinance.recurring.domain.RecurringRule;
import com.deltafinance.recurring.domain.RuleState;
import com.deltafinance.recurring.infrastructure.persistence.RecurringStore;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.time.Clock;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** Pausa, retomada e encerramento, na mesma ordem de bloqueio do gerador. */
@Service
public class RecurringRuleLifecycle {

  private final RecurringStore store;
  private final RecurringReferences references;
  private final RecurringTransactions transactions;
  private final OccurrenceGenerationService generation;
  private final RecurringRuleService ruleService;
  private final Clock clock;

  RecurringRuleLifecycle(
      RecurringStore store,
      RecurringReferences references,
      RecurringTransactions transactions,
      OccurrenceGenerationService generation,
      RecurringRuleService ruleService,
      Clock clock) {
    this.store = store;
    this.references = references;
    this.transactions = transactions;
    this.generation = generation;
    this.ruleService = ruleService;
    this.clock = clock;
  }

  public RuleView apply(UUID userId, UUID ruleId, String action, Long expectedVersion) {
    RuleState target =
        switch (action == null ? "" : action) {
          case "PAUSE" -> RuleState.PAUSED;
          case "RESUME" -> RuleState.ACTIVE;
          case "END" -> RuleState.ENDED;
          default -> throw new ValidationException("action", "Escolha uma ação válida.");
        };
    ruleService.require(userId, ruleId);
    transactions.write(
        () -> {
          generation.lock(userId);
          RecurringRule current = ruleService.require(userId, ruleId).rule();
          if (expectedVersion == null
              || current.version() != expectedVersion
              || current.state() == RuleState.ENDED
              || current.state() == target) {
            throw RecurringErrors.versionConflict();
          }
          if (target == RuleState.ACTIVE
              && !references.load(userId).accounts().containsKey(current.terms().accountId())) {
            throw new ValidationException(
                "accountId", "A conta bancária foi removida. Escolha outra para retomar a regra.");
          }
          LocalDate today = clock.today();
          RecurringRule changed =
              new RecurringRule(
                  ruleId, userId, current.version() + 1, target, today, current.terms());
          store.updateRule(changed);
          ruleService.record(
              changed,
              switch (target) {
                case PAUSED -> OccurrenceGenerationService.RULE_PAUSED;
                case ACTIVE -> "RESUMED";
                case ENDED -> "ENDED";
              },
              "OWNER");
          if (target == RuleState.ACTIVE) {
            generation.refreshOpenTerms(changed, today);
          }
          generation.synchronize(changed, today, generation.windowEnd(userId, today));
          return null;
        });
    return ruleService.get(userId, ruleId);
  }
}
