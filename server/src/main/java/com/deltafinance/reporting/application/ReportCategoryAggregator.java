package com.deltafinance.reporting.application;

import com.deltafinance.categories.application.CategoryTaxonomy;
import com.deltafinance.reporting.application.ReportEntry.Direction;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Agrega entradas por categoria e calcula os totais usados no resumo. */
@Component
class ReportCategoryAggregator {

  Map<UUID, CategoryAggregate> categoriesOf(
      List<ReportEntry> entries, boolean incomeOnly, ResolvedReportQuery resolved) {
    Map<UUID, CategoryAggregate> aggregates = new LinkedHashMap<>();
    for (ReportEntry entry : entries) {
      if (incomeOnly) {
        if (entry.direction() != Direction.INCOME) {
          continue;
        }
        UUID key =
            entry.categoryId() == null ? ReportQueryResolver.UNCATEGORIZED_ID : entry.categoryId();
        // Pix recebido (R8): "Transferências" (externas) é categoria de despesa, mas a entrada é
        // receita
        // de terceiros e aparece como "Outras receitas". Demais créditos em categoria de despesa
        // já chegam como abatimento (R2) e não passam por aqui.
        if (CategoryTaxonomy.TRANSFERENCIAS_EXTERNAS_NAME.equals(
            resolved.categoryNames().get(key))) {
          key =
              resolved.outrosCategoryId() == null
                  ? ReportQueryResolver.UNCATEGORIZED_ID
                  : resolved.outrosCategoryId();
        }
        CategoryAggregate aggregate =
            aggregates.computeIfAbsent(key, ignored -> new CategoryAggregate());
        aggregate.amount = aggregate.amount.add(entry.amount().abs());
        aggregate.count++;
        continue;
      }
      if (entry.direction() == Direction.INCOME) {
        continue;
      }
      UUID key =
          entry.categoryId() == null ? ReportQueryResolver.UNCATEGORIZED_ID : entry.categoryId();
      CategoryAggregate aggregate =
          aggregates.computeIfAbsent(key, ignored -> new CategoryAggregate());
      if (entry.direction() == Direction.EXPENSE) {
        aggregate.amount = aggregate.amount.add(entry.amount().abs());
      } else {
        aggregate.amount = aggregate.amount.subtract(entry.amount().abs());
      }
      aggregate.count++;
    }
    // Nenhuma categoria pode exibir despesa negativa. Quando as reduções de uma categoria superam
    // suas despesas (por exemplo, um ajuste de fatura sem categoria), o excedente é transportado
    // para as demais categorias em ordem decrescente de valor. Assim a soma das categorias continua
    // igual ao resumo, à série temporal e ao drill-down, em vez de a redução desaparecer.
    BigDecimal excess = BigDecimal.ZERO;
    for (CategoryAggregate aggregate : aggregates.values()) {
      if (aggregate.amount.signum() < 0) {
        excess = excess.add(aggregate.amount.negate());
        aggregate.amount = BigDecimal.ZERO;
      }
    }
    if (excess.signum() > 0) {
      List<CategoryAggregate> positives =
          new ArrayList<>(
              aggregates.values().stream()
                  .filter(aggregate -> aggregate.amount.signum() > 0)
                  .sorted(
                      Comparator.comparing((CategoryAggregate aggregate) -> aggregate.amount)
                          .reversed())
                  .toList());
      for (CategoryAggregate aggregate : positives) {
        if (excess.signum() <= 0) {
          break;
        }
        BigDecimal applied = excess.min(aggregate.amount);
        aggregate.amount = aggregate.amount.subtract(applied);
        excess = excess.subtract(applied);
      }
    }
    return aggregates;
  }

  BigDecimal incomeOf(List<ReportEntry> entries) {
    BigDecimal income = BigDecimal.ZERO;
    for (ReportEntry entry : entries) {
      if (entry.direction() == Direction.INCOME) {
        income = income.add(entry.amount());
      }
    }
    return income.max(BigDecimal.ZERO);
  }

  BigDecimal expensesOf(Map<UUID, CategoryAggregate> categories) {
    BigDecimal expenses = BigDecimal.ZERO;
    for (CategoryAggregate aggregate : categories.values()) {
      expenses = expenses.add(aggregate.amount);
    }
    return expenses.max(BigDecimal.ZERO);
  }
}

final class CategoryAggregate {
  BigDecimal amount = BigDecimal.ZERO;
  int count;
}
