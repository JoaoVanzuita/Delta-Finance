package com.deltafinance.unit.budgets;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.budgets.application.BudgetLimitTimeline;
import com.deltafinance.budgets.application.BudgetTarget;
import com.deltafinance.budgets.domain.MonthlyBudgetLimit;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Vigência (ADR-0028): vale o registro mais recente; registro sem valor remove. */
class BudgetLimitTimelineTest {

  private static final UUID USER = UUID.randomUUID();
  private static final UUID FOOD = UUID.randomUUID();

  private static MonthlyBudgetLimit row(String month, UUID category, boolean removal) {
    return new MonthlyBudgetLimit(
        UUID.randomUUID(),
        USER,
        LocalDate.parse(month + "-01"),
        category,
        "BRL",
        removal ? null : new byte[] {1});
  }

  @Test
  void ultimoRegistroAteOMesVale() {
    MonthlyBudgetLimit first = row("2026-03", FOOD, false);
    MonthlyBudgetLimit second = row("2026-06", FOOD, false);
    BudgetLimitTimeline timeline = BudgetLimitTimeline.resolve(List.of(first, second));
    assertThat(timeline.of(BudgetTarget.category(FOOD))).isSameAs(second);
  }

  @Test
  void registroNuloRemoveOLimiteAPartirDoMes() {
    BudgetLimitTimeline timeline =
        BudgetLimitTimeline.resolve(
            List.of(row("2026-03", FOOD, false), row("2026-06", FOOD, true)));
    assertThat(timeline.of(BudgetTarget.category(FOOD))).isNull();
    assertThat(timeline.generalIsDerived()).isFalse();
  }

  @Test
  void geralEhSomaQuandoHaCategoriaESenaoValorProprio() {
    MonthlyBudgetLimit general = row("2026-03", null, false);
    assertThat(BudgetLimitTimeline.resolve(List.of(general)).generalIsDerived()).isFalse();
    assertThat(BudgetLimitTimeline.resolve(List.of(general)).ownGeneral()).isSameAs(general);
    assertThat(
            BudgetLimitTimeline.resolve(List.of(general, row("2026-03", FOOD, false)))
                .generalIsDerived())
        .isTrue();
  }
}
