package com.deltafinance.reporting.application;

import com.deltafinance.reporting.application.ReportEntry.Direction;
import com.deltafinance.shared.money.Money;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Materializa uma linha por contribuição e destino.
 *
 * <p>Primeiro aplica o teto local de cada categoria; o excedente de abatimentos é distribuído às
 * categorias com maior saldo líquido positivo, empatando por UUID estável. Nenhuma categoria fica
 * negativa e a soma das linhas continua igual ao consumo do período.
 */
@Component
class SpendingAllocator {

  private static final UUID UNCATEGORIZED = ReportQueryResolver.UNCATEGORIZED_ID;

  SpendingProjection allocate(
      LocalDate from, LocalDate to, List<ReportEntry> entries, List<SpendingExclusion> exclusions) {
    Map<UUID, Bucket> buckets = new LinkedHashMap<>();
    for (ReportEntry entry : entries) {
      boolean hasExcess =
          entry.purchaseExcessOrZero().signum() > 0 || entry.periodExcessOrZero().signum() > 0;
      if (entry.direction() == Direction.INCOME || (entry.amount().signum() == 0 && !hasExcess)) {
        continue;
      }
      UUID key = categoryOf(entry);
      Bucket bucket = buckets.computeIfAbsent(key, ignored -> new Bucket());
      BigDecimal magnitude = Money.scaled(entry.amount().abs());
      if (entry.direction() == Direction.EXPENSE) {
        bucket.expenses.add(new Unit(entry, magnitude, null, BigDecimal.ZERO, BigDecimal.ZERO));
      } else {
        bucket.reductions.add(
            new Unit(
                entry,
                magnitude,
                magnitude,
                entry.purchaseExcessOrZero(),
                entry.periodExcessOrZero()));
      }
    }

    List<SpendingLine> lines = new ArrayList<>();
    List<Overflow> overflow = new ArrayList<>();
    Map<UUID, BigDecimal> positives = new HashMap<>();
    for (Map.Entry<UUID, Bucket> bucketEntry : buckets.entrySet()) {
      UUID category = bucketEntry.getKey();
      Bucket bucket = bucketEntry.getValue();
      bucket.reductions.sort(
          Comparator.comparing((Unit unit) -> unit.entry.occurredOn())
              .thenComparing(unit -> unit.entry.id()));
      BigDecimal keep = bucket.expensesTotal();
      int reductionIndex = 0;
      for (Unit reduction : bucket.reductions) {
        if (reduction.purchaseExcess.signum() > 0) {
          lines.add(
              reductionLine(
                  reduction,
                  BigDecimal.ZERO,
                  reduction.purchaseExcess,
                  reduction.purchaseExcess,
                  category,
                  category,
                  "purchase-excess-" + reductionIndex,
                  "PURCHASE_CAP"));
        }
        if (reduction.periodExcess.signum() > 0) {
          lines.add(
              reductionLine(
                  reduction,
                  BigDecimal.ZERO,
                  reduction.periodExcess,
                  reduction.periodExcess,
                  category,
                  category,
                  "period-excess-" + reductionIndex,
                  "PERIOD_CAP"));
        }
        BigDecimal kept = reduction.amount.min(keep).max(BigDecimal.ZERO);
        if (kept.signum() > 0) {
          lines.add(
              reductionLine(
                  reduction,
                  kept,
                  kept,
                  BigDecimal.ZERO,
                  category,
                  category,
                  "kept-" + reductionIndex,
                  null));
          keep = keep.subtract(kept);
        }
        BigDecimal remaining = reduction.amount.subtract(kept);
        if (remaining.signum() > 0) {
          overflow.add(
              new Overflow(
                  reduction.entry,
                  remaining,
                  reduction.received == null ? reduction.amount : reduction.received,
                  category));
        }
        reductionIndex++;
      }
      int expenseIndex = 0;
      for (Unit expense : bucket.expenses) {
        lines.add(expenseLine(expense, category, expenseIndex++));
      }
      positives.put(category, keep.max(BigDecimal.ZERO));
    }

    List<Map.Entry<UUID, BigDecimal>> destinations =
        positives.entrySet().stream()
            .filter(entry -> entry.getValue().signum() > 0)
            .sorted(
                Map.Entry.<UUID, BigDecimal>comparingByValue()
                    .reversed()
                    .thenComparing(Map.Entry.comparingByKey()))
            .toList();
    overflow.sort(
        Comparator.comparing((Overflow reduction) -> reduction.amount)
            .reversed()
            .thenComparing(reduction -> reduction.entry.occurredOn())
            .thenComparing(reduction -> reduction.entry.id()));
    Map<UUID, BigDecimal> capacity = new HashMap<>();
    for (Map.Entry<UUID, BigDecimal> destination : destinations) {
      capacity.put(destination.getKey(), destination.getValue());
    }
    int overflowIndex = 0;
    for (Overflow reduction : overflow) {
      BigDecimal remaining = reduction.amount;
      int destinationIndex = 0;
      for (Map.Entry<UUID, BigDecimal> destination : destinations) {
        if (remaining.signum() <= 0) {
          break;
        }
        BigDecimal available = capacity.getOrDefault(destination.getKey(), BigDecimal.ZERO);
        BigDecimal applied = remaining.min(available);
        if (applied.signum() <= 0) {
          destinationIndex++;
          continue;
        }
        lines.add(
            reductionLine(
                new Unit(
                    reduction.entry,
                    reduction.amount,
                    reduction.received,
                    BigDecimal.ZERO,
                    BigDecimal.ZERO),
                applied,
                applied,
                BigDecimal.ZERO,
                reduction.sourceCategory,
                destination.getKey(),
                "overflow-" + overflowIndex + "-" + destinationIndex,
                null));
        capacity.put(destination.getKey(), available.subtract(applied));
        remaining = remaining.subtract(applied);
        destinationIndex++;
      }
      if (remaining.signum() > 0) {
        lines.add(
            reductionLine(
                new Unit(
                    reduction.entry,
                    reduction.amount,
                    reduction.received,
                    BigDecimal.ZERO,
                    BigDecimal.ZERO),
                BigDecimal.ZERO,
                remaining,
                remaining,
                reduction.sourceCategory,
                reduction.sourceCategory,
                "unapplied-" + overflowIndex,
                "PERIOD_CAP"));
      }
      overflowIndex++;
    }

    lines.sort(Comparator.comparing(SpendingLine::occurredOn).thenComparing(SpendingLine::lineId));
    Map<UUID, BigDecimal> totals = new LinkedHashMap<>();
    BigDecimal total = BigDecimal.ZERO;
    for (SpendingLine line : lines) {
      totals.merge(line.allocatedCategoryId(), line.contribution(), BigDecimal::add);
      total = total.add(line.contribution());
    }
    totals.replaceAll((category, value) -> Money.scaled(value));
    return new SpendingProjection(
        from,
        to,
        List.copyOf(lines),
        List.copyOf(exclusions),
        Map.copyOf(totals),
        Money.scaled(total),
        "");
  }

  private static UUID categoryOf(ReportEntry entry) {
    return entry.categoryId() == null ? UNCATEGORIZED : entry.categoryId();
  }

  private SpendingLine expenseLine(Unit expense, UUID category, int index) {
    ReportEntry entry = expense.entry;
    String lineId = stableId(entry.source(), entry.sourceId(), category, "expense-" + index);
    return new SpendingLine(
        lineId,
        entry.source(),
        entry.sourceId(),
        "TRANSACTION".equals(entry.source()) ? entry.sourceId() : entry.transactionId(),
        "INVOICE_ITEM".equals(entry.source()) || "OFFICIAL_BILL".equals(entry.source())
            ? entry.invoiceId()
            : null,
        "INVOICE_ITEM".equals(entry.source()) ? entry.sourceId() : null,
        null,
        entry.occurredOn(),
        entry.description(),
        entry.origin(),
        categoryOf(entry),
        category,
        Money.scaled(entry.amount()),
        "BRL",
        Money.scaled(expense.amount),
        null,
        null,
        null,
        null,
        null,
        null,
        entry.analysisDate(),
        entry.analysisDateSource());
  }

  private SpendingLine reductionLine(
      Unit reduction,
      BigDecimal applied,
      BigDecimal received,
      BigDecimal unapplied,
      UUID sourceCategory,
      UUID destination,
      String component,
      String reasonCode) {
    ReportEntry entry = reduction.entry;
    String lineId = stableId(entry.source(), entry.sourceId(), destination, component);
    return new SpendingLine(
        lineId,
        entry.source(),
        entry.sourceId(),
        "TRANSACTION".equals(entry.source()) ? entry.sourceId() : entry.transactionId(),
        "INVOICE_ITEM".equals(entry.source()) || "OFFICIAL_BILL".equals(entry.source())
            ? entry.invoiceId()
            : null,
        "INVOICE_ITEM".equals(entry.source()) ? entry.sourceId() : null,
        null,
        entry.occurredOn(),
        entry.description(),
        entry.origin(),
        sourceCategory,
        destination,
        Money.scaled(
            entry.amount().abs().add(entry.purchaseExcessOrZero()).add(entry.periodExcessOrZero())),
        "BRL",
        Money.scaled(applied.negate()),
        entry.relatedTransactionId(),
        Money.scaled(received),
        Money.scaled(applied),
        Money.scaled(applied),
        Money.scaled(unapplied),
        reasonCode,
        entry.analysisDate(),
        entry.analysisDateSource());
  }

  private static String stableId(String source, UUID sourceId, UUID category, String component) {
    String value = source + "|" + sourceId + "|" + category + "|" + component;
    return UUID.nameUUIDFromBytes(value.getBytes(StandardCharsets.UTF_8)).toString();
  }

  private record Unit(
      ReportEntry entry,
      BigDecimal amount,
      BigDecimal received,
      BigDecimal purchaseExcess,
      BigDecimal periodExcess) {}

  private record Overflow(
      ReportEntry entry, BigDecimal amount, BigDecimal received, UUID sourceCategory) {}

  private static final class Bucket {
    private final List<Unit> expenses = new ArrayList<>();
    private final List<Unit> reductions = new ArrayList<>();

    private BigDecimal expensesTotal() {
      return expenses.stream().map(unit -> unit.amount).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
  }
}
