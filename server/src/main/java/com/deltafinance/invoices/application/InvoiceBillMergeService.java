package com.deltafinance.invoices.application;

import java.sql.Date;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Funde as faturas locais inferidas na fatura do vencimento da Bill (ADR-0027).
 *
 * <p>Por cartão com Bills, faturas locais com exatamente o vencimento de uma Bill viram uma só:
 * itens, pagamentos, decisões de pareamento, correspondências internas e o {@code invoice_id} das
 * transações vão para a sobrevivente; as demais são removidas e o fechamento da sobrevivente é
 * alinhado ao da Bill. Faturas sem Bill permanecem. Faturas do mesmo mês com outra data não são
 * fundidas, só contadas. A operação é idempotente e, em {@code dryRun}, apura as mesmas contagens
 * sem escrever. O relatório contém apenas contagens.
 */
@Service
public class InvoiceBillMergeService {

  /** Contagens de uma execução (ou simulação); nunca valores nem descrições. */
  public record Report(
      boolean dryRun,
      int cards,
      int bills,
      int groups,
      int invoicesRemoved,
      int itemsRelinked,
      int paymentsRelinked,
      int decisionsRelinked,
      int matchesRelinked,
      int transactionsRelinked,
      int closingsAligned,
      int sameMonthDifferentDue) {

    static Report empty(boolean dryRun) {
      return new Report(dryRun, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    }

    public Report plus(Report other) {
      return new Report(
          dryRun,
          cards + other.cards,
          bills + other.bills,
          groups + other.groups,
          invoicesRemoved + other.invoicesRemoved,
          itemsRelinked + other.itemsRelinked,
          paymentsRelinked + other.paymentsRelinked,
          decisionsRelinked + other.decisionsRelinked,
          matchesRelinked + other.matchesRelinked,
          transactionsRelinked + other.transactionsRelinked,
          closingsAligned + other.closingsAligned,
          sameMonthDifferentDue + other.sameMonthDifferentDue);
    }
  }

  private record Row(
      UUID id, LocalDate cycleStart, LocalDate closing, LocalDate dueDate, int itemCount) {}

  private final JdbcTemplate jdbc;
  private final InvoiceBalanceService balanceService;

  public InvoiceBillMergeService(JdbcTemplate jdbc, InvoiceBalanceService balanceService) {
    this.jdbc = jdbc;
    this.balanceService = balanceService;
  }

  /** Todos os cartões do usuário que têm Bills. */
  @Transactional
  public Report mergeUser(UUID userId, boolean dryRun) {
    List<UUID> cards =
        jdbc.queryForList(
            "select distinct card_account_id from provider_bill where user_id = ? "
                + "order by card_account_id",
            UUID.class,
            userId);
    Report total = Report.empty(dryRun);
    for (UUID card : cards) {
      total = total.plus(mergeCard(userId, card, dryRun));
    }
    return total;
  }

  @Transactional
  public Report mergeCard(UUID userId, UUID cardAccountId, boolean dryRun) {
    String currency =
        jdbc.queryForObject(
            "select currency from financial_account where id = ? and user_id = ?",
            String.class,
            cardAccountId,
            userId);
    List<LocalDate[]> bills =
        jdbc.query(
            "select closing_date, due_date from provider_bill where user_id = ? "
                + "and card_account_id = ? and upper(currency) = upper(?) order by due_date, id",
            (rs, row) -> {
              Date closing = rs.getDate(1);
              return new LocalDate[] {
                closing == null ? null : closing.toLocalDate(), rs.getDate(2).toLocalDate()
              };
            },
            userId,
            cardAccountId,
            currency);
    int groups = 0;
    int removed = 0;
    int items = 0;
    int payments = 0;
    int decisions = 0;
    int matches = 0;
    int transactions = 0;
    int aligned = 0;
    int sameMonth = 0;
    List<LocalDate> seenDue = new ArrayList<>();
    for (LocalDate[] bill : bills) {
      LocalDate closing = bill[0];
      LocalDate due = bill[1];
      if (seenDue.contains(due)) {
        continue;
      }
      seenDue.add(due);
      List<Row> sameDue = invoicesDue(userId, cardAccountId, due);
      sameMonth +=
          (int)
              invoicesInMonth(userId, cardAccountId, YearMonth.from(due)).stream()
                  .filter(row -> !row.dueDate().equals(due))
                  .filter(row -> bills.stream().noneMatch(other -> other[1].equals(row.dueDate())))
                  .count();
      if (sameDue.isEmpty()) {
        continue;
      }
      Row survivor = survivor(sameDue, closing);
      for (Row loser : sameDue) {
        if (loser.id().equals(survivor.id())) {
          continue;
        }
        items += relink("invoice_item", "invoice_id", userId, loser.id(), survivor.id(), dryRun);
        payments +=
            relink("invoice_payment", "invoice_id", userId, loser.id(), survivor.id(), dryRun);
        decisions +=
            relink(
                "invoice_payment_pair_decision",
                "invoice_id",
                userId,
                loser.id(),
                survivor.id(),
                dryRun);
        matches += relinkMatches(userId, loser.id(), survivor.id(), dryRun);
        transactions +=
            relink("transaction", "invoice_id", userId, loser.id(), survivor.id(), dryRun);
        if (!dryRun) {
          jdbc.update("delete from invoice where user_id = ? and id = ?", userId, loser.id());
        }
        removed++;
      }
      if (sameDue.size() > 1) {
        groups++;
      }
      LocalDate start =
          sameDue.stream().map(Row::cycleStart).min(LocalDate::compareTo).orElseThrow();
      boolean alignClosing =
          closing != null && !closing.equals(survivor.closing()) && !closing.isBefore(start);
      if (alignClosing) {
        aligned++;
      }
      if (!dryRun && (alignClosing || start.isBefore(survivor.cycleStart()))) {
        jdbc.update(
            "update invoice set cycle_start = ?, closing_date = ?, cycle_end = ?, "
                + "updated_at = now() where user_id = ? and id = ?",
            Date.valueOf(start),
            Date.valueOf(alignClosing ? closing : survivor.closing()),
            Date.valueOf(alignClosing ? closing : survivor.closing()),
            userId,
            survivor.id());
      }
    }
    if (!dryRun && (removed > 0 || aligned > 0)) {
      balanceService.recalculateCard(userId, cardAccountId);
    }
    return new Report(
        dryRun,
        1,
        seenDue.size(),
        groups,
        removed,
        items,
        payments,
        decisions,
        matches,
        transactions,
        aligned,
        sameMonth);
  }

  /** Fechamento igual ao da Bill; senão mais itens; desempate por início do ciclo e id. */
  private static Row survivor(List<Row> candidates, LocalDate billClosing) {
    return candidates.stream()
        .sorted(
            java.util.Comparator.comparing((Row row) -> !row.closing().equals(billClosing))
                .thenComparing(Row::itemCount, java.util.Comparator.reverseOrder())
                .thenComparing(Row::cycleStart)
                .thenComparing(Row::id))
        .findFirst()
        .orElseThrow();
  }

  private List<Row> invoicesDue(UUID userId, UUID cardAccountId, LocalDate due) {
    return jdbc.query(
        ROWS + " and i.due_date = ? order by i.cycle_start, i.id",
        this::row,
        userId,
        cardAccountId,
        Date.valueOf(due));
  }

  private List<Row> invoicesInMonth(UUID userId, UUID cardAccountId, YearMonth month) {
    return jdbc.query(
        ROWS + " and i.due_date >= ? and i.due_date <= ? order by i.cycle_start, i.id",
        this::row,
        userId,
        cardAccountId,
        Date.valueOf(month.atDay(1)),
        Date.valueOf(month.atEndOfMonth()));
  }

  private static final String ROWS =
      "select i.id, i.cycle_start, i.closing_date, i.due_date, "
          + "(select count(*) from invoice_item t where t.user_id = i.user_id "
          + "and t.invoice_id = i.id and t.removed_at is null) "
          + "from invoice i where i.user_id = ? and i.card_account_id = ?";

  private Row row(java.sql.ResultSet rs, int index) throws java.sql.SQLException {
    return new Row(
        rs.getObject(1, UUID.class),
        rs.getDate(2).toLocalDate(),
        rs.getDate(3).toLocalDate(),
        rs.getDate(4).toLocalDate(),
        rs.getInt(5));
  }

  private int relink(String table, String column, UUID userId, UUID from, UUID to, boolean dryRun) {
    String where = " where user_id = ? and " + column + " = ?";
    if (dryRun) {
      Integer count =
          jdbc.queryForObject("select count(*) from " + table + where, Integer.class, userId, from);
      return count == null ? 0 : count;
    }
    return jdbc.update("update " + table + " set " + column + " = ?" + where, to, userId, from);
  }

  /** Correspondências duplicadas na sobrevivente ficam na removida e saem com ela. */
  private int relinkMatches(UUID userId, UUID from, UUID to, boolean dryRun) {
    String where =
        " from internal_match m where m.user_id = ? and m.invoice_id = ? and not exists ("
            + "select 1 from internal_match o where o.user_id = m.user_id and o.kind = m.kind "
            + "and o.debit_transaction_id = m.debit_transaction_id and o.invoice_id = ?)";
    if (dryRun) {
      Integer count =
          jdbc.queryForObject("select count(*)" + where, Integer.class, userId, from, to);
      return count == null ? 0 : count;
    }
    return jdbc.update(
        "update internal_match set invoice_id = ? where id in (select m.id" + where + ")",
        to,
        userId,
        from,
        to);
  }
}
