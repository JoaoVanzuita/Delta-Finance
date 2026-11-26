package com.deltafinance.unit.transactions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.deltafinance.categories.domain.Category;
import com.deltafinance.categories.domain.CategoryKind;
import com.deltafinance.categories.domain.CategoryRepository;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.transactions.application.LocalCategorizationService;
import com.deltafinance.transactions.domain.CategorizationRule;
import com.deltafinance.transactions.domain.CategorizationRuleRepository;
import com.deltafinance.transactions.domain.RuleMatcherKind;
import com.deltafinance.transactions.domain.TransactionType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class LocalCategorizationServiceTest {

  private final UUID userId = UUID.randomUUID();
  private final UUID accountId = UUID.randomUUID();
  private final UUID categoryId = UUID.randomUUID();
  private CategorizationRuleRepository ruleRepository;
  private EncryptedValueReader encryptedValueReader;
  private CategoryRepository categoryRepository;
  private LocalCategorizationService service;

  @BeforeEach
  void setUp() {
    ruleRepository = mock(CategorizationRuleRepository.class);
    encryptedValueReader = mock(EncryptedValueReader.class);
    categoryRepository = mock(CategoryRepository.class);
    service =
        new LocalCategorizationService(ruleRepository, encryptedValueReader, categoryRepository);
    when(categoryRepository.findByUserIdAndIdIn(eq(userId), anyCollection()))
        .thenReturn(
            List.of(
                new Category(
                    categoryId,
                    userId,
                    new byte[] {1},
                    new byte[] {2},
                    CategoryKind.EXPENSE,
                    null)));
  }

  @Test
  void prioridadeMaiorVenceEEhEstavelEmExecucoesRepetidas() {
    CategorizationRule low = rule("baixa", 100, accountId, Instant.parse("2026-01-01T00:00:00Z"));
    CategorizationRule high = rule("alta", 900, null, Instant.parse("2026-02-01T00:00:00Z"));
    when(ruleRepository.findByUserIdOrderByPriorityDescCreatedAtAscIdAsc(userId))
        .thenReturn(List.of(high, low));
    stubMatcherValue(high, "padaria");
    stubMatcherValue(low, "padaria");

    for (int run = 0; run < 10; run++) {
      assertThat(service.winningRule(userId, accountId, TransactionType.DEBIT, "Padaria Central"))
          .isSameAs(high);
    }
  }

  @Test
  void empateDePrioridadeUsaMaiorEspecificidade() {
    CategorizationRule generic = rule("genérica", 500, null, Instant.parse("2026-01-01T00:00:00Z"));
    CategorizationRule specific =
        rule("específica", 500, accountId, Instant.parse("2026-02-01T00:00:00Z"));
    when(ruleRepository.findByUserIdOrderByPriorityDescCreatedAtAscIdAsc(userId))
        .thenReturn(List.of(generic, specific));
    stubMatcherValue(generic, "padaria");
    stubMatcherValue(specific, "padaria");

    for (int run = 0; run < 10; run++) {
      assertThat(service.winningRule(userId, accountId, TransactionType.DEBIT, "Padaria Central"))
          .isSameAs(specific);
    }
  }

  @Test
  void empateDePrioridadeEEspecificidadeUsaRegraMaisAntiga() {
    CategorizationRule older =
        rule("antiga", 500, accountId, Instant.parse("2026-01-01T00:00:00Z"));
    CategorizationRule newer = rule("nova", 500, accountId, Instant.parse("2026-02-01T00:00:00Z"));
    when(ruleRepository.findByUserIdOrderByPriorityDescCreatedAtAscIdAsc(userId))
        .thenReturn(List.of(newer, older));
    stubMatcherValue(older, "padaria");
    stubMatcherValue(newer, "padaria");

    for (int run = 0; run < 10; run++) {
      assertThat(service.winningRule(userId, accountId, TransactionType.DEBIT, "Padaria Central"))
          .isSameAs(older);
    }
  }

  private CategorizationRule rule(String name, int priority, UUID account, Instant createdAt) {
    CategorizationRule rule =
        new CategorizationRule(
            UUID.randomUUID(),
            userId,
            name.getBytes(java.nio.charset.StandardCharsets.UTF_8),
            RuleMatcherKind.TOKEN,
            new byte[] {1},
            categoryId,
            account,
            null,
            priority);
    ReflectionTestUtils.setField(rule, "createdAt", createdAt);
    ReflectionTestUtils.setField(rule, "updatedAt", createdAt);
    return rule;
  }

  private void stubMatcherValue(CategorizationRule rule, String value) {
    when(encryptedValueReader.tryRead(
            eq(userId), eq("categorization_rule"), eq("matcher_value"), eq(rule.getId()), any()))
        .thenReturn(Optional.of(value));
  }
}
