package com.deltafinance.transactions.api;

import com.deltafinance.transactions.application.SearchCoverage;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Visão de lote com contagens, grupos e amostra; nunca altera o estado da transação.
 *
 * <p>Os grupos de moeda/status/natureza são calculados no backend a partir de todo o conjunto, não
 * apenas da amostra. Overrides e incompatibilidades são contados separadamente para a UI oferecer
 * inclusão explícita apenas quando fizer sentido.
 */
public record CategoryBatchView(
    UUID id,
    String mode,
    String status,
    UUID categoryId,
    String categoryName,
    UUID ruleId,
    Integer ruleDefinitionVersion,
    int candidateCount,
    int affectedCount,
    int protectedCount,
    int overrideCount,
    int incompatibleCount,
    List<String> affectedFields,
    int appliedCount,
    int failedCount,
    Instant createdAt,
    Instant previewExpiresAt,
    Instant appliedAt,
    Instant undoExpiresAt,
    Instant revertedAt,
    String similarityCriterion,
    SearchCoverage coverage,
    List<Group> currencies,
    List<Group> statuses,
    List<Group> types,
    List<Group> natures,
    List<Conflict> conflicts,
    List<Item> sample,
    Boolean targetExcludedFromAnalysis,
    UUID targetTagId) {

  public record Group(String key, int count, String total) {}

  public record Conflict(
      UUID ruleId,
      String ruleName,
      int priority,
      int specificity,
      int matchedCount,
      int winnerCount,
      boolean winner,
      String winnerReason) {}

  public record Item(
      UUID transactionId,
      UUID previousCategoryId,
      String previousCategoryName,
      String previousCategorySource,
      UUID previousRuleId,
      Integer previousRuleVersion,
      long expectedVersion,
      UUID appliedCategoryId,
      String result,
      String errorCode,
      String description,
      String accountName,
      String amount,
      String currency,
      String status,
      String type,
      String postedOn,
      Boolean previousExcludedFromAnalysis,
      Boolean previousTagPresent) {}
}
