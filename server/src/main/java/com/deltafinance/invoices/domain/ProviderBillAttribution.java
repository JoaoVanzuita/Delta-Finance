package com.deltafinance.invoices.domain;

import com.deltafinance.shared.money.Money;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Atribuição de pagamentos oficiais entre Bills do mesmo cartão.
 *
 * <p>A mesma liquidação pode aparecer na Bill do próprio ciclo ou na Bill seguinte. As duas
 * interpretações são avaliadas em conjunto e cada pagamento é usado no máximo uma vez. Quando as
 * duas cobrem a obrigação, o resultado é {@link State#AMBIGUOUS} e nada é quitado automaticamente.
 * A regra financeira é pura e determinística para permitir fixture sintética sem banco.
 */
public final class ProviderBillAttribution {

  /** Como os pagamentos oficiais explicam a obrigação de uma Bill. */
  public enum State {
    SAME_CYCLE,
    NEXT_CYCLE,
    AMBIGUOUS,
    NONE
  }

  /** Bill normalizada para a decisão (valores já decifrados). */
  public record Bill(
      UUID id,
      LocalDate closingDate,
      LocalDate dueDate,
      String currency,
      BigDecimal total,
      BigDecimal financeCharges) {

    LocalDate windowStart() {
      return closingDate != null ? closingDate : dueDate.minusDays(30);
    }

    /** Pagamento feito pouco antes do fechamento ainda é evidência do próprio ciclo. */
    LocalDate earlyWindowStart() {
      return closingDate != null ? closingDate.minusDays(7) : dueDate.minusDays(37);
    }

    LocalDate cycleDate() {
      return closingDate != null ? closingDate : dueDate;
    }
  }

  /** Pagamento oficial normalizado, com a Bill em que foi informado. */
  public record Payment(UUID id, LocalDate date, BigDecimal amount, String currency) {}

  /** Resultado por Bill; {@code paymentIds} preserva a evidência considerada. */
  public record Result(
      State state,
      BigDecimal appliedToInvoice,
      BigDecimal officialPayments,
      BigDecimal financeCharges,
      boolean settled,
      List<UUID> paymentIds,
      int ignoredPayments) {}

  private static final BigDecimal ZERO = Money.scaled(BigDecimal.ZERO);
  private static final int MAX_CYCLE_GAP_DAYS = 45;

  private ProviderBillAttribution() {}

  /**
   * Resolve todas as Bills de um cartão de uma vez.
   *
   * @param bills Bills do cartão, em qualquer ordem
   * @param payments pagamentos por Bill de origem
   */
  public static Map<UUID, Result> resolve(List<Bill> bills, Map<UUID, List<Payment>> payments) {
    List<Bill> sorted = new ArrayList<>(bills);
    sorted.sort(
        Comparator.comparing(Bill::cycleDate).thenComparing(Bill::dueDate).thenComparing(Bill::id));
    Map<UUID, Result> result = new HashMap<>();
    Map<UUID, List<Payment>> sameCycleByBill = new HashMap<>();
    for (Bill bill : sorted) {
      List<Payment> own = payments.getOrDefault(bill.id(), List.of());
      sameCycleByBill.put(
          bill.id(), eligible(own, bill, bill.earlyWindowStart(), bill.dueDate().plusDays(1)));
    }
    for (int index = 0; index < sorted.size(); index++) {
      Bill bill = sorted.get(index);
      List<Payment> own = payments.getOrDefault(bill.id(), List.of());
      List<Payment> sameCycle = sameCycleByBill.get(bill.id());
      int ownIgnored = own.size() - sameCycle.size();
      Bill next = index + 1 < sorted.size() ? sorted.get(index + 1) : null;
      List<Payment> nextCycle = List.of();
      int nextForeign = 0;
      if (next != null && consecutive(bill, next)) {
        List<Payment> nextPayments = payments.getOrDefault(next.id(), List.of());
        Set<UUID> consumed = new LinkedHashSet<>();
        sameCycle.forEach(payment -> consumed.add(payment.id()));
        // Pagamentos do próprio ciclo seguinte só podem servir à Bill seguinte quando ela tem
        // obrigação. Uma Bill seguinte zerada não "consome" a liquidação da anterior.
        if (scaled(next.total()).signum() > 0) {
          consumed.addAll(sameCycleByBill.get(next.id()).stream().map(Payment::id).toList());
        }
        // Uma Bill seguinte sem obrigação não pode "consumir" pagamentos próprios: eles seguem
        // disponíveis como evidência do ciclo anterior.
        LocalDate nextEnd =
            scaled(next.total()).signum() == 0 ? next.dueDate().plusDays(1) : next.windowStart();
        nextCycle =
            eligible(nextPayments, bill, bill.earlyWindowStart(), nextEnd).stream()
                .filter(payment -> !consumed.contains(payment.id()))
                .toList();
        nextForeign =
            (int)
                nextPayments.stream()
                    .filter(payment -> !sameCurrency(bill.currency(), payment.currency()))
                    .count();
      }
      result.put(bill.id(), decide(bill, next, sameCycle, nextCycle, ownIgnored + nextForeign));
    }
    return result;
  }

  private static Result decide(
      Bill bill, Bill next, List<Payment> sameCycle, List<Payment> nextCycle, int ignored) {
    BigDecimal total = scaled(bill.total());
    BigDecimal ownPaid = sum(sameCycle);
    BigDecimal nextPaid = sum(nextCycle);
    BigDecimal requiredNext =
        next == null ? ZERO : total.add(scaled(next.financeCharges())).max(ZERO);
    boolean hasObligation = total.signum() > 0;
    boolean sameFull = hasObligation && ownPaid.compareTo(total) >= 0;
    boolean nextFull = hasObligation && next != null && nextPaid.compareTo(requiredNext) >= 0;

    if (sameFull && nextFull) {
      return ambiguous(sameCycle, nextCycle, ignored);
    }
    if (sameFull) {
      return covered(State.SAME_CYCLE, total, ownPaid, sameCycle, ZERO, ignored);
    }
    if (nextFull) {
      return covered(
          State.NEXT_CYCLE,
          total,
          nextPaid,
          nextCycle,
          scaled(next.financeCharges()).max(ZERO),
          ignored);
    }
    boolean samePartial = hasObligation && ownPaid.signum() > 0;
    boolean nextPartial = hasObligation && nextPaid.signum() > 0;
    if (samePartial && nextPartial) {
      return ambiguous(sameCycle, nextCycle, ignored);
    }
    if (samePartial) {
      return partial(State.SAME_CYCLE, total, ownPaid, sameCycle, ZERO, ignored);
    }
    if (nextPartial) {
      return partial(
          State.NEXT_CYCLE,
          total,
          nextPaid,
          nextCycle,
          scaled(next.financeCharges()).max(ZERO),
          ignored);
    }
    return new Result(State.NONE, ZERO, ZERO, ZERO, false, List.of(), ignored);
  }

  private static Result covered(
      State state,
      BigDecimal total,
      BigDecimal paid,
      List<Payment> payments,
      BigDecimal charges,
      int ignored) {
    return new Result(
        state, total.min(paid).max(ZERO), paid, charges, true, ids(payments), ignored);
  }

  private static Result partial(
      State state,
      BigDecimal total,
      BigDecimal paid,
      List<Payment> payments,
      BigDecimal charges,
      int ignored) {
    return new Result(
        state, total.min(paid).max(ZERO), paid, charges, false, ids(payments), ignored);
  }

  private static Result ambiguous(List<Payment> sameCycle, List<Payment> nextCycle, int ignored) {
    Set<UUID> evidence = new LinkedHashSet<>();
    sameCycle.forEach(payment -> evidence.add(payment.id()));
    nextCycle.forEach(payment -> evidence.add(payment.id()));
    return new Result(State.AMBIGUOUS, ZERO, ZERO, ZERO, false, List.copyOf(evidence), ignored);
  }

  private static List<Payment> eligible(
      List<Payment> payments, Bill bill, LocalDate fromInclusive, LocalDate toExclusive) {
    return payments.stream()
        .filter(payment -> payment.date() != null)
        .filter(payment -> sameCurrency(bill.currency(), payment.currency()))
        .filter(payment -> !payment.date().isBefore(fromInclusive))
        .filter(payment -> payment.date().isBefore(toExclusive))
        .toList();
  }

  private static boolean consecutive(Bill current, Bill next) {
    LocalDate currentDate = current.cycleDate();
    LocalDate nextDate = next.cycleDate();
    if (currentDate == null || nextDate == null) {
      return false;
    }
    long days = ChronoUnit.DAYS.between(currentDate, nextDate);
    return days > 0 && days <= MAX_CYCLE_GAP_DAYS;
  }

  private static boolean sameCurrency(String left, String right) {
    return left != null && right != null && left.equalsIgnoreCase(right);
  }

  private static BigDecimal sum(List<Payment> payments) {
    return scaled(
        payments.stream()
            .map(payment -> scaled(payment.amount()))
            .reduce(BigDecimal.ZERO, BigDecimal::add));
  }

  private static List<UUID> ids(List<Payment> payments) {
    return payments.stream().map(Payment::id).toList();
  }

  private static BigDecimal scaled(BigDecimal value) {
    return value == null ? ZERO : Money.scaled(value);
  }
}
