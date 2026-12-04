package com.deltafinance.investments.application;

import com.deltafinance.shared.money.Money;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Livro de proventos resolvido de um titular: todo o histórico, já sem duplicidade entre origens.
 *
 * <p>Todos os totais de proventos saem daqui, para que período, resumo e posição não divirjam.
 */
public record ResolvedIncomeLedger(List<InvestmentIncomeView.Item> items) {

  public ResolvedIncomeLedger {
    items = List.copyOf(items);
  }

  /** Itens do período, com bordas inclusivas, do mais recente para o mais antigo. */
  public List<InvestmentIncomeView.Item> forPeriod(LocalDate from, LocalDate to) {
    return items.stream()
        .filter(item -> item.date() != null)
        .filter(item -> !item.date().isBefore(from) && !item.date().isAfter(to))
        .sorted(
            Comparator.comparing(InvestmentIncomeView.Item::date)
                .reversed()
                .thenComparing(item -> text(item.investmentName())))
        .toList();
  }

  /** Agrupa o período por posição; sem posição, por código; sem os dois, em um único grupo. */
  public List<InvestmentIncomeView.Asset> byAsset(LocalDate from, LocalDate to) {
    Map<GroupKey, List<InvestmentIncomeView.Item>> groups = new LinkedHashMap<>();
    BigDecimal total = BigDecimal.ZERO;
    for (InvestmentIncomeView.Item item : forPeriod(from, to)) {
      GroupKey key =
          new GroupKey(item.investmentId(), item.investmentId() == null ? item.code() : null);
      groups.computeIfAbsent(key, ignored -> new ArrayList<>()).add(item);
      total = total.add(amount(item));
    }

    BigDecimal periodTotal = total;
    return groups.values().stream()
        .map(group -> asset(group, periodTotal))
        .sorted(
            Comparator.comparing(
                    (InvestmentIncomeView.Asset asset) -> new BigDecimal(asset.amount()))
                .reversed()
                .thenComparing(asset -> text(asset.investmentName()))
                .thenComparing(asset -> text(asset.code())))
        .toList();
  }

  /** Soma de todo o histórico por posição; itens sem posição não entram em nenhuma. */
  public Map<UUID, BigDecimal> totalByInvestment() {
    Map<UUID, BigDecimal> totals = new HashMap<>();
    for (InvestmentIncomeView.Item item : items) {
      if (item.investmentId() != null) {
        totals.merge(item.investmentId(), amount(item), BigDecimal::add);
      }
    }
    return totals;
  }

  private static InvestmentIncomeView.Asset asset(
      List<InvestmentIncomeView.Item> group, BigDecimal periodTotal) {
    InvestmentIncomeView.Item first = group.get(0);
    BigDecimal sum =
        group.stream().map(ResolvedIncomeLedger::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
    String share =
        periodTotal.signum() == 0
            ? "0.0"
            : sum.multiply(BigDecimal.valueOf(100))
                .divide(periodTotal, 1, RoundingMode.HALF_EVEN)
                .toPlainString();
    return new InvestmentIncomeView.Asset(
        first.investmentId(),
        first.investmentName(),
        first.code(),
        Money.plain(sum),
        group.size(),
        share);
  }

  private static BigDecimal amount(InvestmentIncomeView.Item item) {
    return new BigDecimal(item.amount());
  }

  private static String text(String value) {
    return value == null ? "" : value;
  }

  private record GroupKey(UUID investmentId, String code) {}
}
