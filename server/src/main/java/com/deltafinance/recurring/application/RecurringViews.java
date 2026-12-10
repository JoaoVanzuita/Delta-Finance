package com.deltafinance.recurring.application;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Modelos públicos da recorrência.
 *
 * <p>Previsão e lançamento têm tipos próprios; quantias trafegam como string decimal e nulo
 * significa valor em aberto ou dado indisponível.
 */
public final class RecurringViews {

  private RecurringViews() {}

  public record Reference(UUID id, String name) {}

  public record Settings(int horizonDays, long version, LocalDate today, LocalDate endsOn) {}

  public record RuleView(
      UUID id,
      long version,
      String state,
      LocalDate effectiveOn,
      String name,
      String direction,
      UUID accountId,
      Reference account,
      String currency,
      UUID categoryId,
      Reference category,
      String frequency,
      LocalDate firstExpectedOn,
      String amountMode,
      String amount,
      LocalDate nextExpectedOn,
      LocalDate generatedFrom,
      LocalDate generatedThrough,
      List<String> actions) {}

  public record RuleList(List<RuleView> items, String nextCursor) {}

  public record OccurrenceView(
      UUID id,
      UUID ruleId,
      String name,
      String state,
      LocalDate expectedOn,
      String amountMode,
      String amount,
      String currency,
      String direction,
      UUID accountId,
      Reference account,
      Reference category,
      long version,
      boolean inAgenda,
      MatchIdentity match,
      String matchOrigin,
      String status,
      boolean skipped) {}

  public record Coverage(boolean complete, LocalDate gapFrom, LocalDate gapTo) {}

  public record Agenda(
      List<OccurrenceView> items,
      String nextCursor,
      LocalDate today,
      String zone,
      LocalDate generatedThrough,
      Coverage coverage) {}

  public record Group(String knownAmount, int openCount, int unknownCount, boolean partial) {}

  public record SummaryGroup(
      String direction,
      String currency,
      String knownAmount,
      int openCount,
      int unknownCount,
      boolean partial) {}

  public record Summary(String scope, String period, LocalDate today, List<SummaryGroup> groups) {}

  public record Difference(String magnitude, String relation) {}

  public record Impact(
      String month,
      String direction,
      String currency,
      String scope,
      Group before,
      Group after,
      Difference difference) {}

  public record MatchIdentity(UUID matchId, long version, UUID transactionId) {}

  public record TransactionSummary(
      UUID id,
      String status,
      LocalDate postedOn,
      String effectiveAmount,
      String currency,
      String direction,
      Reference account,
      Reference category,
      String description,
      String source) {}

  /** Origem local do extrato; {@code lastUpdatedAt} nulo quando desconhecido. */
  public record Extract(
      String origin, Instant lastUpdatedAt, boolean updateFailed, boolean partialCoverage) {}

  public record HistoryTransaction(
      UUID id, LocalDate postedOn, String amount, String description) {}

  public record Terms(
      String name,
      String direction,
      String currency,
      String frequency,
      LocalDate firstExpectedOn,
      String amountMode,
      String amount) {}

  public record HistoryEntry(
      UUID id,
      Instant at,
      String actor,
      String action,
      long version,
      LocalDate effectiveOn,
      String reason,
      UUID occurrenceId,
      LocalDate expectedOn,
      HistoryTransaction transaction,
      Terms terms) {}

  public record History(List<HistoryEntry> items, String nextCursor) {}

  public record OccurrenceDetail(
      OccurrenceView occurrence,
      MatchIdentity match,
      TransactionSummary transaction,
      boolean returnsToAgendaOnUndo,
      Extract extract,
      List<HistoryEntry> decisions) {}

  public record Candidate(
      TransactionSummary transaction, List<String> reasons, List<String> divergences) {}

  public record CandidatePage(
      List<Candidate> items, String nextCursor, LocalDate from, LocalDate to, Extract extract) {}

  public record Preview(
      String mode,
      OccurrenceView occurrence,
      TransactionSummary transaction,
      Impact impact,
      String reviewToken) {}

  public record MatchOutcome(
      MatchIdentity match,
      OccurrenceView occurrence,
      TransactionSummary transaction,
      Impact impact) {}

  public record IgnoreOutcome(OccurrenceView occurrence, UUID transactionId, String state) {}

  public record DecisionOutcome(
      OccurrenceView occurrence, Impact impact, boolean returnsToAgenda) {}

  public record UndoOutcome(
      UUID matchId,
      long matchVersion,
      String matchState,
      OccurrenceView occurrence,
      Impact impact,
      boolean returnsToAgenda) {}
}
