package com.deltafinance.budgets.application;

import com.deltafinance.budgets.domain.MonthlyBudgetLimit;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Limites do titular resolvidos para um mês (ADR-0028): para cada alvo vale o registro mais recente
 * com {@code effective_from <= mês}; registro sem valor significa limite removido.
 */
public final class BudgetLimitTimeline {

  private final MonthlyBudgetLimit general;
  private final Map<UUID, MonthlyBudgetLimit> categories;

  private BudgetLimitTimeline(
      MonthlyBudgetLimit general, Map<UUID, MonthlyBudgetLimit> categories) {
    this.general = general;
    this.categories = categories;
  }

  /** {@code rows} já filtradas até o mês e em ordem crescente de vigência. */
  public static BudgetLimitTimeline resolve(List<MonthlyBudgetLimit> rows) {
    MonthlyBudgetLimit general = null;
    Map<UUID, MonthlyBudgetLimit> categories = new HashMap<>();
    for (MonthlyBudgetLimit row : rows) {
      if (row.getCategoryId() == null) {
        general = row;
      } else {
        categories.put(row.getCategoryId(), row);
      }
    }
    if (general != null && general.isRemoval()) {
      general = null;
    }
    categories.values().removeIf(MonthlyBudgetLimit::isRemoval);
    return new BudgetLimitTimeline(general, categories);
  }

  public static BudgetLimitTimeline resolve(
      com.deltafinance.budgets.domain.MonthlyBudgetLimitRepository repository,
      UUID userId,
      YearMonth month) {
    return resolve(repository.findEffectiveUpTo(userId, month.atDay(1)));
  }

  /** Limite geral próprio (ignorado quando há limite por categoria). */
  public MonthlyBudgetLimit ownGeneral() {
    return general;
  }

  /** Limites por categoria vigentes no mês. */
  public Map<UUID, MonthlyBudgetLimit> categories() {
    return categories;
  }

  /** Limite geral é a soma das categorias quando existe ao menos uma (R16). */
  public boolean generalIsDerived() {
    return !categories.isEmpty();
  }

  /** Registro vigente (não removido) do alvo, ou {@code null}. */
  public MonthlyBudgetLimit of(BudgetTarget target) {
    return target.scope() == BudgetTarget.Scope.GENERAL
        ? general
        : categories.get(target.categoryId());
  }
}
