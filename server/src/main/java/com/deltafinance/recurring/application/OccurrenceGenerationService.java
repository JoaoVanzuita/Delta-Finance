package com.deltafinance.recurring.application;

import com.deltafinance.recurring.application.RecurringViews.Settings;
import com.deltafinance.recurring.domain.Availability;
import com.deltafinance.recurring.domain.RecurringCalendar;
import com.deltafinance.recurring.domain.RecurringOccurrence;
import com.deltafinance.recurring.domain.RecurringRule;
import com.deltafinance.recurring.domain.RuleState;
import com.deltafinance.recurring.infrastructure.persistence.RecurringStore;
import com.deltafinance.recurring.infrastructure.persistence.RecurringStore.Preference;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * Materializa somente {@code [hoje, hoje+N−1]}.
 *
 * <p>A rotina é idempotente: a data de uma regra mantém o mesmo ID, as decisões e os pares
 * ignorados em qualquer reprocessamento. Datas anteriores a hoje nunca são tocadas, o que também
 * impede materialização retroativa depois de uma indisponibilidade.
 */
@Service
public class OccurrenceGenerationService {

  static final String RULE_PAUSED = "PAUSED";
  static final String ACCOUNT_REMOVED = "ACCOUNT_REMOVED";

  private final RecurringStore store;
  private final RecurringReferences references;
  private final RecurringTransactions transactions;
  private final Clock clock;

  OccurrenceGenerationService(
      RecurringStore store,
      RecurringReferences references,
      RecurringTransactions transactions,
      Clock clock) {
    this.store = store;
    this.references = references;
    this.transactions = transactions;
    this.clock = clock;
  }

  /** Completa a janela do titular quando estiver incompleta ou uma conta tiver sumido. */
  public void ensureWindow(UUID userId) {
    Preference current = store.findPreference(userId).orElse(null);
    if (current == null) {
      return;
    }
    LocalDate today = clock.today();
    if (today.equals(current.maintainedOn()) && !hasOrphanRule(userId)) {
      return;
    }
    generate(userId);
  }

  /** Gera todas as regras ativas do titular no mesmo commit da marca da janela. */
  public void generate(UUID userId) {
    transactions.write(
        () -> {
          lock(userId);
          generateLocked(userId);
          return null;
        });
  }

  public Settings settings(UUID userId) {
    ensureWindow(userId);
    Preference preference = store.findPreference(userId).orElse(null);
    int days =
        preference == null ? RecurringCalendar.DEFAULT_HORIZON_DAYS : preference.horizonDays();
    long version = preference == null ? 0 : preference.version();
    LocalDate today = clock.today();
    return new Settings(days, version, today, RecurringCalendar.windowEnd(today, days));
  }

  public Settings updateSettings(UUID userId, Integer horizonDays, Long expectedVersion) {
    if (horizonDays == null
        || horizonDays < RecurringCalendar.MIN_HORIZON_DAYS
        || horizonDays > RecurringCalendar.MAX_HORIZON_DAYS) {
      throw new ValidationException("horizonDays", "Escolha de 1 a 90 dias.");
    }
    if (expectedVersion == null) {
      throw new ValidationException("expectedVersion", "Informe a versão atual.");
    }
    transactions.write(
        () -> {
          Preference preference = lock(userId);
          if (preference.version() != expectedVersion) {
            throw RecurringErrors.versionConflict();
          }
          if (preference.horizonDays() != horizonDays) {
            store.updateHorizon(userId, horizonDays);
          }
          generateLocked(userId);
          return null;
        });
    return settings(userId);
  }

  /** Último dia da janela vigente do titular. */
  LocalDate windowEnd(UUID userId, LocalDate today) {
    return RecurringCalendar.windowEnd(
        today,
        store
            .findPreference(userId)
            .map(Preference::horizonDays)
            .orElse(RecurringCalendar.DEFAULT_HORIZON_DAYS));
  }

  /** Cria a preferência se faltar e serializa os comandos do titular; exige transação aberta. */
  Preference lock(UUID userId) {
    store.ensurePreference(userId);
    store.lockPreference(userId);
    return store.findPreference(userId).orElseThrow();
  }

  /** Exige o bloqueio do titular. */
  void generateLocked(UUID userId) {
    Preference preference = store.findPreference(userId).orElseThrow();
    LocalDate today = clock.today();
    LocalDate end = RecurringCalendar.windowEnd(today, preference.horizonDays());

    LocalDate gapFrom = preference.gapFrom();
    LocalDate gapTo = preference.gapTo();
    LocalDate previousEnd = preference.maintainedThrough();
    if (previousEnd != null && previousEnd.isBefore(today.minusDays(1))) {
      gapFrom = previousEnd.plusDays(1);
      gapTo = today.minusDays(1);
    }

    List<RecurringStore.StoredRule> active = store.activeRules(userId);
    if (!active.isEmpty()) {
      Set<UUID> accounts = references.load(userId).accounts().keySet();
      for (RecurringStore.StoredRule stored : active) {
        RecurringRule rule = stored.rule();
        if (!accounts.contains(rule.terms().accountId())) {
          rule = pauseForMissingAccount(rule, today);
        }
        synchronize(rule, today, end);
      }
    }
    store.updateMaintenance(userId, today, end, gapFrom, gapTo);
  }

  /** Alinha as datas de hoje em diante de uma regra à vigência e à janela. */
  void synchronize(RecurringRule rule, LocalDate today, LocalDate end) {
    RecurringRule.Terms terms = rule.terms();
    List<LocalDate> desired =
        rule.state() == RuleState.ACTIVE
            ? RecurringCalendar.dates(terms.frequency(), terms.firstExpectedOn(), today, end)
            : List.of();
    List<RecurringOccurrence> existing = store.occurrencesFrom(rule.userId(), rule.id(), today);
    Map<LocalDate, RecurringOccurrence> byDate =
        existing.stream()
            .collect(Collectors.toMap(RecurringOccurrence::expectedOn, occurrence -> occurrence));

    for (LocalDate date : desired) {
      RecurringOccurrence occurrence = byDate.get(date);
      if (occurrence == null) {
        store.insertOccurrence(rule, date);
      } else if (occurrence.availability() != Availability.ACTIVE) {
        store.updateAvailability(rule.userId(), occurrence.id(), Availability.ACTIVE);
      }
    }
    Set<LocalDate> wanted = Set.copyOf(desired);
    for (RecurringOccurrence occurrence : existing) {
      LocalDate date = occurrence.expectedOn();
      if (wanted.contains(date)) {
        continue;
      }
      boolean inCadence =
          rule.state() == RuleState.ACTIVE
              && !RecurringCalendar.dates(terms.frequency(), terms.firstExpectedOn(), date, date)
                  .isEmpty();
      Availability availability =
          inCadence ? Availability.OUT_OF_HORIZON : Availability.OFF_CADENCE;
      if (occurrence.availability() != availability) {
        store.updateAvailability(rule.userId(), occurrence.id(), availability);
      }
    }
  }

  /** Copia os termos vigentes para as futuras abertas; passadas e decisões ficam intactas. */
  void refreshOpenTerms(RecurringRule rule, LocalDate today) {
    List<RecurringOccurrence> open = new ArrayList<>();
    for (RecurringOccurrence occurrence : store.occurrencesFrom(rule.userId(), rule.id(), today)) {
      if (occurrence.activeMatch() == null && !occurrence.skipped()) {
        open.add(occurrence);
      }
    }
    open.forEach(occurrence -> store.updateOccurrenceTerms(rule, occurrence.id()));
  }

  private RecurringRule pauseForMissingAccount(RecurringRule rule, LocalDate today) {
    RecurringRule paused =
        new RecurringRule(
            rule.id(), rule.userId(), rule.version() + 1, RuleState.PAUSED, today, rule.terms());
    store.updateRule(paused);
    store.insertHistory(
        rule.userId(),
        rule.id(),
        null,
        null,
        RULE_PAUSED,
        "SYSTEM",
        paused.version(),
        today,
        ACCOUNT_REMOVED,
        null);
    return paused;
  }

  private boolean hasOrphanRule(UUID userId) {
    List<RecurringStore.StoredRule> active = store.activeRules(userId);
    if (active.isEmpty()) {
      return false;
    }
    Set<UUID> accounts = references.load(userId).accounts().keySet();
    return active.stream()
        .anyMatch(stored -> !accounts.contains(stored.rule().terms().accountId()));
  }
}
