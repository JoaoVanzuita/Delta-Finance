package com.deltafinance.transactions.application;

import com.deltafinance.categories.domain.Category;
import com.deltafinance.categories.domain.CategoryRepository;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.transactions.domain.CategorizationRule;
import com.deltafinance.transactions.domain.CategorizationRuleRepository;
import com.deltafinance.transactions.domain.CategorySource;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionType;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Avaliação determinística das regras locais.
 *
 * <p>Sem regex, IA ou serviço externo. Ordem: {@code priority DESC}, {@code specificity DESC},
 * {@code created_at ASC}, {@code id ASC}. A sugestão é somente leitura.
 */
@Service
public class LocalCategorizationService {

  private static final Comparator<CategorizationRule> CONFLICT_ORDER =
      Comparator.comparingInt(CategorizationRule::getPriority)
          .reversed()
          .thenComparing(Comparator.comparingInt(CategorizationRule::specificity).reversed())
          .thenComparing(CategorizationRule::getCreatedAt)
          .thenComparing(CategorizationRule::getId);

  private final CategorizationRuleRepository ruleRepository;
  private final EncryptedValueReader encryptedValueReader;
  private final CategoryRepository categoryRepository;

  public LocalCategorizationService(
      CategorizationRuleRepository ruleRepository,
      EncryptedValueReader encryptedValueReader,
      CategoryRepository categoryRepository) {
    this.ruleRepository = ruleRepository;
    this.encryptedValueReader = encryptedValueReader;
    this.categoryRepository = categoryRepository;
  }

  /** Resolve a regra vencedora para uma transação; {@code null} quando nenhuma casa. */
  public CategoryResolution resolve(
      UUID userId, UUID accountId, TransactionType type, String description) {
    CategorizationRule winner = winningRule(userId, accountId, type, description);
    if (winner == null) {
      return null;
    }
    return new CategoryResolution(
        winner.getCategoryId(),
        CategorySource.USER_RULE,
        winner.getId(),
        winner.getDefinitionVersion(),
        null);
  }

  public CategorizationRule winningRule(
      UUID userId, UUID accountId, TransactionType type, String description) {
    List<CategorizationRule> rules = matchingRules(userId, accountId, type, description);
    return rules.isEmpty() ? null : rules.getFirst();
  }

  /**
   * Regras que casam com a transação, já ordenadas por prioridade/especificidade/antiguidade e
   * limitadas a categorias ativas do usuário. A primeira é a vencedora.
   */
  public List<CategorizationRule> matchingRules(
      UUID userId, UUID accountId, TransactionType type, String description) {
    List<CategorizationRule> matches =
        ruleRepository.findByUserIdOrderByPriorityDescCreatedAtAscIdAsc(userId).stream()
            .filter(CategorizationRule::isActive)
            .filter(rule -> rule.getDeletedAt() == null)
            .filter(rule -> rule.getAccountId() == null || rule.getAccountId().equals(accountId))
            .filter(rule -> rule.getTransactionType() == null || rule.getTransactionType() == type)
            .filter(rule -> matcherMatches(userId, rule, description))
            .toList();
    if (matches.isEmpty()) {
      return List.of();
    }
    java.util.Set<UUID> activeCategoryIds =
        categoryRepository
            .findByUserIdAndIdIn(
                userId, matches.stream().map(CategorizationRule::getCategoryId).distinct().toList())
            .stream()
            .filter(Category::isActive)
            .map(Category::getId)
            .collect(java.util.stream.Collectors.toSet());
    return matches.stream()
        .filter(rule -> activeCategoryIds.contains(rule.getCategoryId()))
        .sorted(CONFLICT_ORDER)
        .toList();
  }

  /**
   * Versão para preview em lote: reutiliza as regras e categorias ativas carregadas uma única vez,
   * evitando uma consulta por candidato.
   */
  public List<CategorizationRule> matchingRules(
      List<CategorizationRule> rules,
      java.util.Set<UUID> activeCategoryIds,
      UUID userId,
      UUID accountId,
      TransactionType type,
      String description) {
    List<CategorizationRule> matches =
        rules.stream()
            .filter(CategorizationRule::isActive)
            .filter(rule -> rule.getDeletedAt() == null)
            .filter(rule -> rule.getAccountId() == null || rule.getAccountId().equals(accountId))
            .filter(rule -> rule.getTransactionType() == null || rule.getTransactionType() == type)
            .filter(rule -> matcherMatches(userId, rule, description))
            .toList();
    if (matches.isEmpty()) {
      return List.of();
    }
    return matches.stream()
        .filter(rule -> activeCategoryIds.contains(rule.getCategoryId()))
        .sorted(CONFLICT_ORDER)
        .toList();
  }

  public java.util.Set<UUID> activeCategoryIds(UUID userId, List<CategorizationRule> rules) {
    List<UUID> categoryIds =
        rules.stream().map(CategorizationRule::getCategoryId).distinct().toList();
    if (categoryIds.isEmpty()) {
      return java.util.Set.of();
    }
    return categoryRepository.findByUserIdAndIdIn(userId, categoryIds).stream()
        .filter(Category::isActive)
        .map(Category::getId)
        .collect(java.util.stream.Collectors.toSet());
  }

  public boolean matches(
      UUID userId, CategorizationRule rule, Transaction transaction, String description) {
    if (!rule.isActive() || rule.getDeletedAt() != null) {
      return false;
    }
    if (rule.getAccountId() != null && !rule.getAccountId().equals(transaction.getAccountId())) {
      return false;
    }
    if (rule.getTransactionType() != null && rule.getTransactionType() != transaction.getType()) {
      return false;
    }
    return matcherMatches(userId, rule, description);
  }

  private boolean matcherMatches(UUID userId, CategorizationRule rule, String description) {
    if (rule.getMatcherKind() == null) {
      return true;
    }
    String condition =
        encryptedValueReader
            .tryRead(
                userId,
                "categorization_rule",
                "matcher_value",
                rule.getId(),
                rule.getMatcherValueEnc())
            .orElse(null);
    if (condition == null || condition.isBlank()) {
      return false;
    }
    String normalizedDescription = SearchTextNormalizer.normalize(description);
    String normalizedCondition = SearchTextNormalizer.normalize(condition);
    return switch (rule.getMatcherKind()) {
      case TOKEN ->
          SearchTextNormalizer.tokens(normalizedDescription).contains(normalizedCondition);
      case PHRASE -> containsPhrase(normalizedDescription, normalizedCondition);
      case MERCHANT ->
          containsPhrase(SearchTextNormalizer.merchant(normalizedDescription), normalizedCondition);
    };
  }

  private static boolean containsPhrase(String haystack, String phrase) {
    if (phrase == null || phrase.isBlank()) {
      return false;
    }
    String[] haystackTokens = haystack.split(" ");
    String[] phraseTokens = phrase.split(" ");
    outer:
    for (int start = 0; start + phraseTokens.length <= haystackTokens.length; start++) {
      for (int offset = 0; offset < phraseTokens.length; offset++) {
        if (!haystackTokens[start + offset].equals(phraseTokens[offset])) {
          continue outer;
        }
      }
      return true;
    }
    return false;
  }

  /** Nome da categoria da regra, para exibição no detalhe. */
  public String categoryName(UUID userId, UUID categoryId) {
    return categoryRepository
        .findByIdAndUserId(categoryId, userId)
        .map(Category::getNameEnc)
        .flatMap(name -> encryptedValueReader.tryRead(userId, "category", "name", categoryId, name))
        .orElse(null);
  }
}
