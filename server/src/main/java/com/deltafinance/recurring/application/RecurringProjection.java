package com.deltafinance.recurring.application;

import com.deltafinance.recurring.application.RecurringViews.Difference;
import com.deltafinance.recurring.application.RecurringViews.Group;
import com.deltafinance.recurring.application.RecurringViews.Impact;
import com.deltafinance.recurring.application.RecurringViews.OccurrenceView;
import com.deltafinance.recurring.domain.RecurringOccurrence;
import com.deltafinance.recurring.infrastructure.persistence.RecurringStore;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.time.Clock;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Previsto em aberto por mês-calendário de data prevista, sentido e moeda.
 *
 * <p>Considera todas as abertas elegíveis do titular, sem filtros de lista. Deduz sempre a quantia
 * prevista, nunca o valor efetivo nem a diferença. Nada aqui é lido pelo realizado.
 */
@Component
class RecurringProjection {

  static final String SCOPE = "MONTH_ALL";

  private final RecurringStore store;
  private final OccurrenceGenerationService generation;
  private final Clock clock;

  RecurringProjection(RecurringStore store, OccurrenceGenerationService generation, Clock clock) {
    this.store = store;
    this.generation = generation;
    this.clock = clock;
  }

  /** Visíveis do mês, incluindo decididas; o chamador separa as abertas. */
  List<RecurringOccurrence> month(UUID userId, YearMonth month) {
    LocalDate today = clock.today();
    LocalDate windowEnd = generation.windowEnd(userId, today);
    LocalDate to = month.atEndOfMonth().isAfter(windowEnd) ? windowEnd : month.atEndOfMonth();
    if (to.isBefore(month.atDay(1))) {
      return List.of();
    }
    return store.agenda(
        userId,
        new RecurringStore.AgendaFilter(month.atDay(1), to, null, null, null, null, null),
        today,
        null,
        null,
        Integer.MAX_VALUE);
  }

  static Group group(List<BigDecimal> amounts) {
    int unknown = 0;
    BigDecimal known = BigDecimal.ZERO;
    for (BigDecimal amount : amounts) {
      if (amount == null) {
        unknown++;
      } else {
        known = known.add(amount);
      }
    }
    boolean allUnknown = !amounts.isEmpty() && unknown == amounts.size();
    return new Group(allUnknown ? null : Money.plain(known), amounts.size(), unknown, unknown > 0);
  }

  /** Abertas do grupo da ocorrência, sem contar ela própria. */
  List<BigDecimal> others(UUID userId, RecurringOccurrence occurrence) {
    LocalDate today = clock.today();
    LocalDate windowEnd = generation.windowEnd(userId, today);
    List<BigDecimal> amounts = new ArrayList<>();
    for (RecurringOccurrence other : month(userId, YearMonth.from(occurrence.expectedOn()))) {
      if (!other.id().equals(occurrence.id())
          && other.direction() == occurrence.direction()
          && other.currency().equals(occurrence.currency())
          && other.isOpenExpectation(today, windowEnd)) {
        amounts.add(other.amount());
      }
    }
    return amounts;
  }

  /** {@code included*} indica se a ocorrência compõe o previsto antes e depois da decisão. */
  Impact impact(
      UUID userId,
      RecurringOccurrence occurrence,
      boolean includedBefore,
      boolean includedAfter,
      BigDecimal effectiveMagnitude) {
    List<BigDecimal> others = others(userId, occurrence);
    return new Impact(
        YearMonth.from(occurrence.expectedOn()).toString(),
        occurrence.direction().name(),
        occurrence.currency(),
        SCOPE,
        group(with(others, occurrence, includedBefore)),
        group(with(others, occurrence, includedAfter)),
        difference(occurrence.amount(), effectiveMagnitude));
  }

  /** Verdadeiro quando a data, sem decisão, volta a compor a agenda. */
  boolean returnsToAgenda(UUID userId, RecurringOccurrence occurrence) {
    LocalDate today = clock.today();
    return occurrence.availability() == com.deltafinance.recurring.domain.Availability.ACTIVE
        && !occurrence.expectedOn().isAfter(generation.windowEnd(userId, today));
  }

  OccurrenceView view(RecurringReferences.Snapshot references, RecurringOccurrence occurrence) {
    return new OccurrenceView(
        occurrence.id(),
        occurrence.ruleId(),
        occurrence.name(),
        occurrence.state(clock.today()).name(),
        occurrence.expectedOn(),
        occurrence.amountMode().name(),
        occurrence.amount() == null ? null : Money.plain(occurrence.amount()),
        occurrence.currency(),
        occurrence.direction().name(),
        occurrence.accountId(),
        references.account(occurrence.accountId()),
        references.category(occurrence.categoryId()),
        occurrence.version(),
        occurrence.availability() == com.deltafinance.recurring.domain.Availability.ACTIVE,
        occurrence.activeMatch() == null
            ? null
            : new com.deltafinance.recurring.application.RecurringViews.MatchIdentity(
                occurrence.activeMatch().id(),
                occurrence.activeMatch().version(),
                occurrence.activeMatch().transactionId()),
        occurrence.activeMatch() == null ? null : occurrence.activeMatch().origin().name(),
        status(occurrence.state(clock.today())),
        occurrence.state(clock.today())
            == com.deltafinance.recurring.domain.OccurrenceState.SKIPPED);
  }

  /** Estado visível ao titular (R17): paga, a vencer ou atrasada; "não pagar" não tem status. */
  static String status(com.deltafinance.recurring.domain.OccurrenceState state) {
    return switch (state) {
      case MATCHED -> "PAID";
      case OVERDUE -> "OVERDUE";
      case UPCOMING, DUE -> "DUE";
      case SKIPPED -> null;
    };
  }

  private static List<BigDecimal> with(
      List<BigDecimal> others, RecurringOccurrence occurrence, boolean included) {
    List<BigDecimal> amounts = new ArrayList<>(others);
    if (included) {
      amounts.add(occurrence.amount());
    }
    return amounts;
  }

  private static Difference difference(BigDecimal expected, BigDecimal effective) {
    if (expected == null || effective == null) {
      return null;
    }
    int comparison = effective.compareTo(expected);
    return new Difference(
        Money.plain(effective.subtract(expected).abs()),
        comparison < 0 ? "LOWER" : comparison > 0 ? "HIGHER" : "EQUAL");
  }
}
