package com.deltafinance.reporting.application;

import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.categories.application.CategoryTaxonomy;
import com.deltafinance.categories.domain.CategoryKind;
import com.deltafinance.investments.application.InvestmentContributionService;
import com.deltafinance.invoices.application.CardCycleService;
import com.deltafinance.invoices.application.InvoiceReportingService;
import com.deltafinance.invoices.application.InvoiceReportingService.DueInvoice;
import com.deltafinance.invoices.application.InvoiceReportingService.InvoicePaymentReport;
import com.deltafinance.invoices.application.InvoiceReportingService.InvoiceReportItem;
import com.deltafinance.reporting.application.AnalysisDateResolver.AnalysisDate;
import com.deltafinance.reporting.application.ReportEntry.Direction;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.money.Money;
import com.deltafinance.transactions.application.TransactionQueryService;
import com.deltafinance.transactions.application.TransactionView;
import com.deltafinance.transactions.domain.TransactionSource;
import com.deltafinance.transactions.domain.TransactionStatus;
import com.deltafinance.transactions.domain.TransactionType;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.UnaryOperator;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/** Monta as entradas do drill-down e dos totais, incluindo faturas e estornos. */
@Component
class ReportEntryAssembler {

  private static final List<TransactionStatus> EFFECTIVE_STATUSES =
      List.of(TransactionStatus.POSTED, TransactionStatus.RECONCILED);

  /** Efetivas mais as pendentes: compras pendentes de cartão contam como as efetivadas (R3). */
  private static final List<TransactionStatus> COUNTED_STATUSES =
      List.of(TransactionStatus.POSTED, TransactionStatus.RECONCILED, TransactionStatus.PENDING);

  /**
   * Quanto antes do período uma compra de cartão sem fatura ainda pode contar nele (ADR-0016).
   *
   * <p>Cobre um ciclo de até 31 dias somado a até 69 dias entre fechamento e vencimento.
   */
  static final int UNALLOCATED_CARD_LOOKBACK_DAYS = 100;

  private final TransactionQueryService transactionQueryService;
  private final InvoiceReportingService invoiceReportingService;
  private final InvestmentContributionService investmentContributionService;
  private final CardCycleService cardCycleService;

  ReportEntryAssembler(
      TransactionQueryService transactionQueryService,
      InvoiceReportingService invoiceReportingService,
      InvestmentContributionService investmentContributionService,
      CardCycleService cardCycleService) {
    this.transactionQueryService = transactionQueryService;
    this.invoiceReportingService = invoiceReportingService;
    this.investmentContributionService = investmentContributionService;
    this.cardCycleService = cardCycleService;
  }

  /**
   * Abatimento ainda disponível para a compra original no início do período.
   *
   * <p>Os créditos anteriores são os que contam antes de {@code from} pela data de análise; um
   * estorno lançado no período, mas em fatura que vence depois, não reduz o teto do mês corrente.
   */
  private BigDecimal remainingReduction(
      UUID userId, UUID originalId, ResolvedReportQuery resolved, AnalysisCalendar calendar) {
    TransactionView original;
    try {
      original = transactionQueryService.get(userId, originalId);
    } catch (NotFoundException exception) {
      return null;
    }
    BigDecimal originalAmount = MoneyAggregator.parse(original.amount()).abs();
    BigDecimal prior =
        transactionQueryService
            .listLinkedReductionsBefore(
                userId, originalId, resolved.toExclusive(), EFFECTIVE_STATUSES)
            .stream()
            .filter(view -> calendar.of(view).date().isBefore(resolved.from()))
            .map(view -> MoneyAggregator.parse(view.amount()).abs())
            .reduce(MoneyAggregator.zero(), MoneyAggregator::sum);
    return originalAmount.subtract(prior).max(MoneyAggregator.zero());
  }

  List<ReportEntry> entries(UUID userId, ResolvedReportQuery resolved) {
    return entries(userId, resolved, date -> resolved.from(), calendarFor(userId, resolved));
  }

  /**
   * Mesmas entradas de uma janela longa, com os tetos de abatimento aplicados mês a mês, para que
   * cada mês da janela feche com a leitura do próprio mês.
   */
  List<ReportEntry> monthlyEntries(UUID userId, ResolvedReportQuery resolved) {
    return entries(userId, resolved, date -> date.withDayOfMonth(1), calendarFor(userId, resolved));
  }

  /** Entradas e exclusões da mesma leitura compartilham o calendário de faturas. */
  record Analysis(List<ReportEntry> entries, List<SpendingExclusion> exclusions) {}

  Analysis analyze(UUID userId, ResolvedReportQuery resolved) {
    AnalysisCalendar calendar = calendarFor(userId, resolved);
    return new Analysis(
        entries(userId, resolved, date -> resolved.from(), calendar),
        exclusions(userId, resolved, calendar));
  }

  private AnalysisCalendar calendarFor(UUID userId, ResolvedReportQuery resolved) {
    Set<UUID> creditCardAccounts = new HashSet<>();
    for (AccountView account : resolved.accounts()) {
      if ("CREDIT".equals(account.type())) {
        creditCardAccounts.add(account.id());
      }
    }
    return calendar(userId, resolved, creditCardAccounts);
  }

  /** {@code capWindow} agrupa as datas de análise em que cada teto de abatimento vale. */
  private List<ReportEntry> entries(
      UUID userId,
      ResolvedReportQuery resolved,
      UnaryOperator<LocalDate> capWindow,
      AnalysisCalendar calendar) {
    List<ReportEntry> entries = new ArrayList<>();
    List<InvoiceReportItem> decreases = new ArrayList<>();
    Map<UUID, BigDecimal> remainingReductions = new HashMap<>();
    Map<UUID, TransactionView> originals = new HashMap<>();
    Set<UUID> creditCardAccounts = new HashSet<>();
    for (AccountView account : resolved.accounts()) {
      if ("CREDIT".equals(account.type())) {
        creditCardAccounts.add(account.id());
      }
    }
    Set<UUID> installmentTransactionIds = invoiceReportingService.installmentTransactionIds(userId);
    Set<UUID> investmentFlowTransactions = investmentFlowTransactions(userId, resolved);
    Set<UUID> paymentSourceTransactions = new HashSet<>();
    Set<UUID> expensePaymentTransactions = new HashSet<>();
    List<InvoicePaymentReport> expensePaymentsWithoutTransaction = new ArrayList<>();
    // A janela de cartões alcança lançamentos anteriores ao período; o pagamento correspondente
    // também precisa ser reconhecido para não virar despesa ou abatimento.
    for (InvoicePaymentReport payment :
        invoiceReportingService.paymentsForReporting(
            userId, calendar.candidatesFrom(), resolved.toExclusive(), singleAccountId(resolved))) {
      if (!"CONFIRMED".equals(payment.status())) {
        continue;
      }
      boolean expense = countsAsExpense(resolved, payment);
      if (payment.sourceTransactionId() != null) {
        (expense ? expensePaymentTransactions : paymentSourceTransactions)
            .add(payment.sourceTransactionId());
      } else if (expense && calendar.inPeriod(payment.paidOn())) {
        expensePaymentsWithoutTransaction.add(payment);
      }
    }

    UUID effectiveCategoryId =
        ReportQueryResolver.UNCATEGORIZED_ID.equals(resolved.categoryId())
            ? null
            : resolved.categoryId();

    for (TransactionView transaction :
        candidates(
            userId,
            resolved,
            calendar,
            effectiveCategoryId,
            resolved.type(),
            resolved.origin(),
            COUNTED_STATUSES)) {
      AnalysisDate analysisDate = calendar.of(transaction);
      if (!calendar.inPeriod(analysisDate.date())) {
        continue;
      }
      if (isPending(transaction) && !countsWhilePending(transaction, calendar.cards())) {
        continue;
      }
      // A escolha pessoal retira a origem e, abaixo, seus espelhos antes de qualquer soma.
      if (transaction.excludedFromAnalysis()) {
        continue;
      }
      // O débito que paga um cartão fora do recorte costuma estar classificado como
      // transferência; ele é a saída do recorte e não passa pela exclusão de transferências.
      boolean included =
          expensePaymentTransactions.contains(transaction.id())
              ? isExpensePaymentIncluded(transaction, resolved)
              : isTransactionIncluded(transaction, resolved);
      if (!included) {
        continue;
      }
      if (installmentTransactionIds.contains(transaction.id())) {
        // Compra parcelada: cada parcela é contabilizada no seu próprio ciclo.
        continue;
      }
      if (paymentSourceTransactions.contains(transaction.id())
          || investmentFlowTransactions.contains(transaction.id())) {
        // Pagamento de fatura e movimentos de investimento não são despesa nem receita.
        continue;
      }
      BigDecimal amount = MoneyAggregator.parse(transaction.amount());
      if (amount.signum() == 0) {
        continue;
      }
      Direction direction;
      BigDecimal reportAmount;
      BigDecimal purchaseExcess = null;
      UUID effectiveCategory = transaction.categoryId();
      if ("REFUND".equals(transaction.type()) || "CHARGEBACK".equals(transaction.type())) {
        UUID relatedId = transaction.relatedTransactionId();
        if (relatedId == null) {
          // ADR-0001: reembolso sem vínculo não reduz despesa nem vira receita.
          continue;
        }
        TransactionView original = originals.get(relatedId);
        if (original == null) {
          try {
            original = transactionQueryService.get(userId, relatedId);
            originals.put(relatedId, original);
          } catch (NotFoundException exception) {
            original = null;
          }
        }
        // A categoria acompanha a compra efetiva após qualquer reclassificação, sem regravar o
        // crédito e sem herdar a categoria antiga gravada no estorno.
        effectiveCategory = original == null ? null : original.categoryId();
        if (original != null && original.excludedFromAnalysis()) {
          // Marcar a compra impede que o crédito vinculado abata outras despesas.
          continue;
        }
        direction = Direction.EXPENSE_REDUCTION;
        reportAmount = amount.abs();
        BigDecimal remaining = remainingReductions.get(relatedId);
        if (remaining == null && !remainingReductions.containsKey(relatedId)) {
          remaining = remainingReduction(userId, relatedId, resolved, calendar);
          if (remaining != null) {
            remainingReductions.put(relatedId, remaining);
          }
        }
        if (remaining != null) {
          if (remaining.signum() <= 0) {
            // Excedente ao valor efetivo do original não reduz despesas novamente; a linha com
            // contribuição zero preserva a explicação na composição (FR-006/FR-009).
            purchaseExcess = Money.scaled(reportAmount);
            reportAmount = MoneyAggregator.zero();
          } else {
            BigDecimal applied = Money.scaled(reportAmount.min(remaining));
            remainingReductions.put(relatedId, Money.scaled(remaining.subtract(applied)));
            purchaseExcess = Money.scaled(reportAmount.subtract(applied));
            reportAmount = applied;
          }
        }
      } else if (amount.signum() > 0) {
        // Entrada em cartão é crédito/estorno: reduz despesa e nunca vira receita. Na conta
        // bancária, o crédito numa categoria de despesa (reembolso, devolução) abate essa
        // categoria, como no cartão (R2). "Transferências" (externas) é a exceção: o Pix recebido é
        // dinheiro de terceiros, não devolução, e segue como receita (R8).
        direction =
            creditCardAccounts.contains(transaction.accountId())
                    || reducesExpenseCategory(effectiveCategory, resolved)
                ? Direction.EXPENSE_REDUCTION
                : Direction.INCOME;
        reportAmount = amount;
      } else {
        direction = Direction.EXPENSE;
        reportAmount = amount;
      }
      entries.add(
          new ReportEntry(
              transaction.id(),
              "TRANSACTION",
              transaction.id(),
              transaction.source(),
              transaction.postedOn(),
              reportAmount,
              transaction.description() == null ? "" : transaction.description(),
              effectiveCategory,
              transaction.accountId(),
              transaction.invoiceId(),
              transaction.id(),
              transaction.relatedTransactionId(),
              transaction.type(),
              direction,
              purchaseExcess,
              null,
              analysisDate.date(),
              analysisDate.source()));
    }

    entries.addAll(paymentEntries(resolved, expensePaymentsWithoutTransaction));
    entries.addAll(
        installmentEntries(
            userId, resolved, calendar, effectiveCategoryId, installmentTransactionIds));

    boolean includesExpenseIncrease =
        resolved.type() == null || resolved.type() == TransactionType.DEBIT;
    boolean includesExpenseDecrease =
        resolved.type() == null
            || resolved.type() == TransactionType.REFUND
            || resolved.type() == TransactionType.CHARGEBACK;
    List<InvoiceReportItem> invoiceItems =
        invoiceReportingService.unlinkedItemsForInvoices(userId, calendar.invoicesDueInPeriod());
    for (InvoiceReportItem item : invoiceItems) {
      if (resolved.tagId() != null) {
        // Item de fatura sem transação de origem não participa do recorte por tag.
        continue;
      }
      if (resolved.categoryId() != null
          && !ReportQueryResolver.UNCATEGORIZED_ID.equals(resolved.categoryId())) {
        // Itens de fatura não carregam categoria própria; só aparecem sem filtro ou em
        // "Sem categoria".
        continue;
      }
      if (!accountIncluded(resolved, item.cardAccountId())) {
        continue;
      }
      String origin = normalizedInvoiceOrigin(item.source());
      if (resolved.origin() != null && !resolved.origin().name().equals(origin)) {
        continue;
      }
      if (!accountCurrencyIsBrl(resolved, item.cardAccountId())) {
        continue;
      }
      if (!MoneyAggregator.withinRange(item.amount(), resolved.minAmount(), resolved.maxAmount())) {
        continue;
      }
      if ("EXPENSE_INCREASE".equals(item.reportingEffect())) {
        if (!includesExpenseIncrease) {
          continue;
        }
        entries.add(
            invoiceEntry(item, origin, item.amount().negate(), Direction.EXPENSE, calendar));
      } else if ("EXPENSE_DECREASE".equals(item.reportingEffect())) {
        if (includesExpenseDecrease) {
          decreases.add(item);
        }
      }
    }

    if (includesExpenseIncrease) {
      entries.addAll(officialOnlyBillEntries(userId, resolved, calendar));
    }

    Map<CardWindow, BigDecimal> grossExpensesByCard =
        decreases.isEmpty()
            ? Map.of()
            : grossCardExpenses(
                userId, resolved, calendar, invoiceItems, installmentTransactionIds, capWindow);
    for (InvoiceReportItem item : decreases) {
      BigDecimal cardExpenses =
          grossExpensesByCard.getOrDefault(
              new CardWindow(
                  item.cardAccountId(), capWindow.apply(calendar.dueDateOf(item.invoiceId()))),
              BigDecimal.ZERO);
      BigDecimal effective =
          item.amount()
              .min(item.invoiceTotalBeforeItem().max(BigDecimal.ZERO))
              .min(cardExpenses)
              .max(BigDecimal.ZERO);
      if (effective.signum() <= 0) {
        continue;
      }
      entries.add(
          invoiceEntry(
              item,
              normalizedInvoiceOrigin(item.source()),
              effective,
              Direction.EXPENSE_REDUCTION,
              calendar));
    }

    String direction = resolved.direction();
    if (direction != null && !direction.isBlank()) {
      if ("INCOME".equalsIgnoreCase(direction)) {
        entries.removeIf(entry -> entry.direction() != Direction.INCOME);
      } else if ("EXPENSE".equalsIgnoreCase(direction)) {
        entries.removeIf(entry -> entry.direction() == Direction.INCOME);
      } else {
        throw new ValidationException("direction", "Direção deve ser EXPENSE ou INCOME.");
      }
    }
    // Filtros por tipo (ex.: apenas REFUND) são visões do tipo, não o indicador geral: neles o
    // drill-down mostra o estorno mesmo sem despesa no período. Nos demais recortes, a redução é
    // limitada às despesas para manter resumo, categorias, série e drill-down iguais.
    if (resolved.type() == null) {
      entries =
          entries.stream()
              .collect(
                  Collectors.groupingBy(
                      entry -> capWindow.apply(entry.analysisDate()),
                      LinkedHashMap::new,
                      Collectors.toCollection(ArrayList::new)))
              .values()
              .stream()
              .peek(ReportEntryAssembler::capExpenseReductions)
              .flatMap(List::stream)
              .collect(Collectors.toCollection(ArrayList::new));
    }
    entries.sort(Comparator.comparing(ReportEntry::occurredOn).thenComparing(ReportEntry::id));
    return entries;
  }

  List<SpendingExclusion> exclusions(UUID userId, ResolvedReportQuery resolved) {
    return exclusions(userId, resolved, calendarFor(userId, resolved));
  }

  private List<SpendingExclusion> exclusions(
      UUID userId, ResolvedReportQuery resolved, AnalysisCalendar calendar) {
    List<SpendingExclusion> exclusions = new ArrayList<>();
    Set<UUID> investmentFlowTransactions = investmentFlowTransactions(userId, resolved);
    List<InvoicePaymentReport> payments =
        invoiceReportingService.paymentsForReporting(
            userId, resolved.from(), resolved.toExclusive(), singleAccountId(resolved));
    Map<UUID, InvoicePaymentReport> paymentsByTransaction = new HashMap<>();
    // A data de análise manda: uma compra de cartão lançada antes do período conta no vencimento
    // da fatura e precisa explicar sua exclusão no mesmo recorte das entradas.
    List<TransactionView> periodTransactions =
        candidates(
            userId,
            resolved,
            calendar,
            null,
            null,
            null,
            List.of(
                TransactionStatus.PENDING,
                TransactionStatus.POSTED,
                TransactionStatus.SOURCE_REMOVED,
                TransactionStatus.RECONCILED));
    Set<UUID> periodTransactionIds = new HashSet<>();
    for (TransactionView transaction : periodTransactions) {
      periodTransactionIds.add(transaction.id());
    }
    for (InvoicePaymentReport payment : payments) {
      if (!"CONFIRMED".equals(payment.status())) {
        continue;
      }
      if (payment.sourceTransactionId() != null
          && periodTransactionIds.contains(payment.sourceTransactionId())) {
        paymentsByTransaction.put(payment.sourceTransactionId(), payment);
      }
    }

    for (TransactionView transaction : periodTransactions) {
      if (!calendar.inPeriod(calendar.of(transaction).date())) {
        continue;
      }
      if (!accountIncluded(resolved, transaction.accountId())) {
        continue;
      }
      if (!MoneyAggregator.withinRange(
          MoneyAggregator.parse(transaction.amount()),
          resolved.minAmount(),
          resolved.maxAmount())) {
        continue;
      }
      if (resolved.origin() != null && !resolved.origin().name().equals(transaction.source())) {
        continue;
      }
      if (resolved.type() != null && !resolved.type().name().equals(transaction.type())) {
        continue;
      }
      String reason =
          exclusionReason(
              transaction,
              resolved,
              calendar.cards(),
              investmentFlowTransactions,
              paymentsByTransaction);
      if (reason == null) {
        continue;
      }
      BigDecimal amount = MoneyAggregator.parse(transaction.amount());
      UUID category =
          transaction.categoryId() == null
              ? ReportQueryResolver.UNCATEGORIZED_ID
              : transaction.categoryId();
      exclusions.add(
          new SpendingExclusion(
              UUID.nameUUIDFromBytes(
                      ("TRANSACTION|" + transaction.id() + "|" + category + "|" + reason)
                          .getBytes(java.nio.charset.StandardCharsets.UTF_8))
                  .toString(),
              "TRANSACTION",
              transaction.id(),
              transaction.id(),
              transaction.invoiceId(),
              null,
              paymentsByTransaction.containsKey(transaction.id())
                  ? paymentsByTransaction.get(transaction.id()).paymentId()
                  : null,
              transaction.postedOn(),
              transaction.description() == null ? "" : transaction.description(),
              transaction.source(),
              category,
              category,
              com.deltafinance.shared.money.Money.scaled(amount),
              transaction.currency(),
              reason));
    }

    if (resolved.tagId() == null) {
      for (InvoicePaymentReport payment : payments) {
        if (payment.sourceTransactionId() != null) {
          continue;
        }
        if (!"CONFIRMED".equals(payment.status()) || countsAsExpense(resolved, payment)) {
          continue;
        }
        if (!accountIncluded(resolved, payment.paymentAccountId())) {
          continue;
        }
        BigDecimal amount = payment.amount() == null ? MoneyAggregator.zero() : payment.amount();
        if (!MoneyAggregator.withinRange(amount, resolved.minAmount(), resolved.maxAmount())) {
          continue;
        }
        exclusions.add(
            new SpendingExclusion(
                UUID.nameUUIDFromBytes(
                        ("INVOICE_PAYMENT|" + payment.paymentId() + "|INVOICE_PAYMENT")
                            .getBytes(java.nio.charset.StandardCharsets.UTF_8))
                    .toString(),
                "INVOICE_PAYMENT",
                payment.paymentId(),
                null,
                payment.invoiceId(),
                null,
                payment.paymentId(),
                payment.paidOn(),
                "Pagamento de fatura",
                "MANUAL",
                ReportQueryResolver.UNCATEGORIZED_ID,
                ReportQueryResolver.UNCATEGORIZED_ID,
                com.deltafinance.shared.money.Money.scaled(amount),
                payment.currency(),
                "INVOICE_PAYMENT"));
      }
    }
    // O restante abaixo é mantido fora do filtro de tag: pagamentos sem transação não têm
    // origem marcável e não entram no recorte.
    exclusions.sort(
        Comparator.comparing(SpendingExclusion::occurredOn)
            .thenComparing(SpendingExclusion::lineId));
    return exclusions;
  }

  private String exclusionReason(
      TransactionView transaction,
      ResolvedReportQuery resolved,
      Set<UUID> cardAccounts,
      Set<UUID> investmentFlowTransactions,
      Map<UUID, InvoicePaymentReport> paymentsByTransaction) {
    if (transaction.excludedFromAnalysis()) {
      // A marca explícita tem precedência sobre os demais motivos do mesmo recorte.
      return "IGNORED_BY_USER";
    }
    if (transaction.status().equals(TransactionStatus.SOURCE_REMOVED.name())) {
      return "SOURCE_REMOVED";
    }
    if (isPending(transaction) && !countsWhilePending(transaction, cardAccounts)) {
      // Só a compra pendente de cartão conta (R3); o restante espera a efetivação.
      return "PENDING_PURCHASE";
    }
    InvoicePaymentReport payment = paymentsByTransaction.get(transaction.id());
    if (payment != null) {
      if (!countsAsExpense(resolved, payment)
          || MoneyAggregator.parse(transaction.amount()).signum() >= 0) {
        return "INVOICE_PAYMENT";
      }
      return "BRL".equalsIgnoreCase(transaction.currency()) ? null : "FOREIGN_CURRENCY";
    }
    if ("TRANSFER".equals(transaction.type())
        || (transaction.categoryId() != null
            && resolved.transferCategoryIds().contains(transaction.categoryId()))
        || "MATCHED".equals(transaction.reconciliationState())) {
      return "OWN_TRANSFER";
    }
    if (investmentFlowTransactions.contains(transaction.id())) {
      return "INVESTMENT_MOVEMENT";
    }
    if (!"BRL".equalsIgnoreCase(transaction.currency())) {
      return "FOREIGN_CURRENCY";
    }
    if (("REFUND".equals(transaction.type()) || "CHARGEBACK".equals(transaction.type()))
        && transaction.relatedTransactionId() == null) {
      return "UNLINKED_REFUND";
    }
    if (MoneyAggregator.parse(transaction.amount()).signum() == 0) {
      return "NO_EXPENSE_EFFECT";
    }
    if (MoneyAggregator.parse(transaction.amount()).signum() > 0
        && !isCreditAccount(resolved, transaction.accountId())
        && !"REFUND".equals(transaction.type())
        && !"CHARGEBACK".equals(transaction.type())) {
      return "INCOME";
    }
    return null;
  }

  /**
   * Impede que reduções de despesa superem as despesas do período.
   *
   * <p>Um reembolso pode estar vinculado a uma compra de período anterior; sem esse limite o
   * drill-down ficaria negativo enquanto o resumo e a série são limitados a zero. O corte é feito
   * nas maiores reduções primeiro, de forma determinística, e mantém a soma do drill-down igual ao
   * indicador.
   */
  private static void capExpenseReductions(List<ReportEntry> entries) {
    BigDecimal gross = BigDecimal.ZERO;
    BigDecimal reductions = BigDecimal.ZERO;
    for (ReportEntry entry : entries) {
      if (entry.direction() == Direction.EXPENSE) {
        gross = gross.add(entry.amount().abs());
      } else if (entry.direction() == Direction.EXPENSE_REDUCTION) {
        reductions = reductions.add(entry.amount().abs());
      }
    }
    BigDecimal excess = reductions.subtract(gross);
    if (excess.signum() <= 0) {
      return;
    }
    List<Integer> indexes = new ArrayList<>();
    for (int index = 0; index < entries.size(); index++) {
      if (entries.get(index).direction() == Direction.EXPENSE_REDUCTION) {
        indexes.add(index);
      }
    }
    indexes.sort(
        Comparator.comparing((Integer index) -> entries.get(index).amount())
            .reversed()
            .thenComparing(index -> entries.get(index).occurredOn())
            .thenComparing(index -> entries.get(index).id()));
    for (Integer index : indexes) {
      if (excess.signum() <= 0) {
        break;
      }
      ReportEntry entry = entries.get(index);
      BigDecimal applied = excess.min(entry.amount().abs());
      BigDecimal remaining = entry.amount().abs().subtract(applied);
      excess = excess.subtract(applied);
      BigDecimal periodExcess = entry.periodExcessOrZero().add(applied);
      entries.set(
          index,
          new ReportEntry(
              entry.id(),
              entry.source(),
              entry.sourceId(),
              entry.origin(),
              entry.occurredOn(),
              remaining,
              entry.description(),
              entry.categoryId(),
              entry.accountId(),
              entry.invoiceId(),
              entry.transactionId(),
              entry.relatedTransactionId(),
              entry.type(),
              entry.direction(),
              entry.purchaseExcess(),
              periodExcess,
              entry.analysisDate(),
              entry.analysisDateSource()));
    }
    entries.removeIf(
        entry ->
            entry.direction() == Direction.EXPENSE_REDUCTION
                && entry.amount().signum() == 0
                && entry.purchaseExcessOrZero().signum() == 0
                && entry.periodExcessOrZero().signum() == 0);
  }

  private record CardWindow(UUID cardAccountId, LocalDate window) {}

  private Map<CardWindow, BigDecimal> grossCardExpenses(
      UUID userId,
      ResolvedReportQuery resolved,
      AnalysisCalendar calendar,
      List<InvoiceReportItem> invoiceItems,
      Set<UUID> installmentTransactionIds,
      UnaryOperator<LocalDate> capWindow) {
    Map<CardWindow, BigDecimal> gross = new HashMap<>();
    for (TransactionView transaction :
        candidates(userId, resolved, calendar, null, null, null, COUNTED_STATUSES)) {
      if (!calendar.inPeriod(calendar.of(transaction).date())
          || (isPending(transaction) && !countsWhilePending(transaction, calendar.cards()))
          || !accountIncluded(resolved, transaction.accountId())
          || transaction.excludedFromAnalysis()
          || !"BRL".equalsIgnoreCase(transaction.currency())
          || "TRANSFER".equals(transaction.type())
          || (transaction.categoryId() != null
              && resolved.transferCategoryIds().contains(transaction.categoryId()))
          || "MATCHED".equals(transaction.reconciliationState())
          || installmentTransactionIds.contains(transaction.id())
          || !isCreditAccount(resolved, transaction.accountId())) {
        continue;
      }
      BigDecimal amount = MoneyAggregator.parse(transaction.amount());
      if (amount.signum() < 0) {
        gross.merge(
            new CardWindow(
                transaction.accountId(), capWindow.apply(calendar.of(transaction).date())),
            amount.abs(),
            BigDecimal::add);
      }
    }
    for (InvoiceReportItem item : invoiceItems) {
      if ("EXPENSE_INCREASE".equals(item.reportingEffect())
          && isCreditAccount(resolved, item.cardAccountId())) {
        gross.merge(
            new CardWindow(
                item.cardAccountId(), capWindow.apply(calendar.dueDateOf(item.invoiceId()))),
            item.amount(),
            BigDecimal::add);
      }
    }
    if (!installmentTransactionIds.isEmpty()) {
      for (InvoiceReportItem item :
          invoiceReportingService.installmentItemsForInvoices(
              userId, calendar.invoicesDueInPeriod())) {
        if (accountIncluded(resolved, item.cardAccountId())
            && isCreditAccount(resolved, item.cardAccountId())) {
          gross.merge(
              new CardWindow(
                  item.cardAccountId(), capWindow.apply(calendar.dueDateOf(item.invoiceId()))),
              item.amount(),
              BigDecimal::add);
        }
      }
    }
    return gross;
  }

  private static boolean accountIncluded(ResolvedReportQuery resolved, UUID accountId) {
    return resolved.accountIds().isEmpty() || resolved.accountIds().contains(accountId);
  }

  /**
   * Pagamento de fatura que é saída no recorte (ADR-0017): a conta pagadora está nele e o cartão
   * não. Com o cartão no recorte, as compras já contam; sem filtro de conta, todas estão nele.
   */
  private boolean countsAsExpense(ResolvedReportQuery resolved, InvoicePaymentReport payment) {
    return accountIncluded(resolved, payment.paymentAccountId())
        && !accountIncluded(resolved, payment.cardAccountId())
        && accountCurrencyIsBrl(resolved, payment.cardAccountId());
  }

  private boolean isExpensePaymentIncluded(
      TransactionView transaction, ResolvedReportQuery resolved) {
    if (transaction.excludedFromAnalysis()) {
      return false;
    }
    BigDecimal amount = MoneyAggregator.parse(transaction.amount());
    return accountIncluded(resolved, transaction.accountId())
        && "BRL".equalsIgnoreCase(transaction.currency())
        && amount.signum() < 0
        && (!ReportQueryResolver.UNCATEGORIZED_ID.equals(resolved.categoryId())
            || transaction.categoryId() == null)
        && MoneyAggregator.withinRange(amount, resolved.minAmount(), resolved.maxAmount());
  }

  /** Pagamentos registrados à mão não têm lançamento; entram pela própria data de pagamento. */
  private List<ReportEntry> paymentEntries(
      ResolvedReportQuery resolved, List<InvoicePaymentReport> payments) {
    if (resolved.tagId() != null) {
      return List.of();
    }
    if ((resolved.categoryId() != null
            && !ReportQueryResolver.UNCATEGORIZED_ID.equals(resolved.categoryId()))
        || (resolved.type() != null && resolved.type() != TransactionType.DEBIT)
        || (resolved.origin() != null && resolved.origin() != TransactionSource.MANUAL)) {
      return List.of();
    }
    return payments.stream()
        .filter(payment -> payment.amount() != null && payment.amount().signum() > 0)
        .filter(
            payment ->
                MoneyAggregator.withinRange(
                    payment.amount(), resolved.minAmount(), resolved.maxAmount()))
        .map(
            payment ->
                new ReportEntry(
                    payment.paymentId(),
                    "INVOICE_PAYMENT",
                    payment.paymentId(),
                    "MANUAL",
                    payment.paidOn(),
                    Money.scaled(payment.amount().negate()),
                    "Pagamento de fatura",
                    null,
                    payment.paymentAccountId(),
                    payment.invoiceId(),
                    null,
                    null,
                    "DEBIT",
                    Direction.EXPENSE))
        .toList();
  }

  /** O repositório ainda filtra por uma conta; para múltiplas, o recorte é feito em memória. */
  private static UUID singleAccountId(ResolvedReportQuery resolved) {
    return resolved.accountIds().size() == 1 ? resolved.accountIds().iterator().next() : null;
  }

  private boolean isCreditAccount(ResolvedReportQuery resolved, UUID accountId) {
    for (AccountView account : resolved.accounts()) {
      if (account.id().equals(accountId)) {
        return "CREDIT".equals(account.type());
      }
    }
    return false;
  }

  private List<ReportEntry> installmentEntries(
      UUID userId,
      ResolvedReportQuery resolved,
      AnalysisCalendar calendar,
      UUID effectiveCategoryId,
      Set<UUID> installmentTransactionIds) {
    if (installmentTransactionIds.isEmpty()) {
      return List.of();
    }
    List<InvoiceReportItem> items =
        invoiceReportingService.installmentItemsForInvoices(userId, calendar.invoicesDueInPeriod());
    if (items.isEmpty()) {
      return List.of();
    }
    Map<UUID, TransactionView> parents = new HashMap<>();
    Set<UUID> taggedParents =
        resolved.tagId() == null
            ? null
            : transactionQueryService.taggedIds(
                userId,
                resolved.tagId(),
                items.stream().map(InvoiceReportItem::transactionId).distinct().toList());
    List<ReportEntry> result = new ArrayList<>();
    for (InvoiceReportItem item : items) {
      if (!accountIncluded(resolved, item.cardAccountId())) {
        continue;
      }
      if (!accountCurrencyIsBrl(resolved, item.cardAccountId())) {
        continue;
      }
      if (!MoneyAggregator.withinRange(item.amount(), resolved.minAmount(), resolved.maxAmount())) {
        continue;
      }
      TransactionView parent = parents.get(item.transactionId());
      if (parent == null) {
        try {
          parent = transactionQueryService.get(userId, item.transactionId());
        } catch (NotFoundException exception) {
          continue;
        }
        parents.put(item.transactionId(), parent);
      }
      if (parent.excludedFromAnalysis()) {
        // Parcelas acompanham a escolha da compra de origem em cada mês de vencimento.
        continue;
      }
      if (taggedParents != null && !taggedParents.contains(parent.id())) {
        // A tag seleciona a compra de origem e acompanha cada parcela.
        continue;
      }
      if (resolved.categoryId() != null
          && !java.util.Objects.equals(parent.categoryId(), effectiveCategoryId)) {
        continue;
      }
      if (resolved.type() != null && !resolved.type().name().equals(parent.type())) {
        continue;
      }
      String origin = normalizedInvoiceOrigin(item.source());
      if (resolved.origin() != null && !resolved.origin().name().equals(origin)) {
        continue;
      }

      Direction direction;
      BigDecimal amount;
      if ("PURCHASE".equals(item.kind()) || "INSTALLMENT".equals(item.kind())) {
        direction = Direction.EXPENSE;
        amount = item.amount().negate();
      } else if ("CREDIT".equals(item.kind()) || "REFUND".equals(item.kind())) {
        direction = Direction.EXPENSE_REDUCTION;
        amount = item.amount();
      } else if ("EXPENSE_INCREASE".equals(item.reportingEffect())) {
        direction = Direction.EXPENSE;
        amount = item.amount().negate();
      } else if ("EXPENSE_DECREASE".equals(item.reportingEffect())) {
        direction = Direction.EXPENSE_REDUCTION;
        amount = item.amount();
      } else {
        continue;
      }
      result.add(
          new ReportEntry(
              item.itemId(),
              "INVOICE_ITEM",
              item.itemId(),
              origin,
              item.occurredOn(),
              amount,
              item.description() == null ? "" : item.description(),
              parent.categoryId(),
              item.cardAccountId(),
              item.invoiceId(),
              parent.id(),
              parent.id(),
              parent.type(),
              direction,
              null,
              null,
              calendar.dueDateOf(item.invoiceId()),
              AnalysisDateSource.INVOICE_DUE));
    }
    return result;
  }

  private ReportEntry invoiceEntry(
      InvoiceReportItem item,
      String origin,
      BigDecimal amount,
      Direction direction,
      AnalysisCalendar calendar) {
    return new ReportEntry(
        item.itemId(),
        "INVOICE_ITEM",
        item.itemId(),
        origin,
        item.occurredOn(),
        amount,
        item.description() == null ? "" : item.description(),
        null,
        item.cardAccountId(),
        item.invoiceId(),
        null,
        item.transactionId(),
        item.kind(),
        direction,
        null,
        null,
        calendar.dueDateOf(item.invoiceId()),
        AnalysisDateSource.INVOICE_DUE);
  }

  /**
   * Fatura oficial do banco sem fatura local e sem compras registradas no ciclo (ADR-0016, R4).
   *
   * <p>Entra pelo total no vencimento, no grupo "Cartão sem detalhamento". Havendo qualquer compra
   * efetiva do cartão no ciclo da Bill, o total oficial não conta, para não duplicar o consumo.
   */
  private List<ReportEntry> officialOnlyBillEntries(
      UUID userId, ResolvedReportQuery resolved, AnalysisCalendar calendar) {
    if (resolved.tagId() != null) {
      // Linha sintética sem transação de origem fica fora do recorte por tag.
      return List.of();
    }
    if (calendar.cards().isEmpty()
        || (resolved.categoryId() != null
            && !SpendingCategories.CARD_UNDETAILED_ID.equals(resolved.categoryId()))
        || (resolved.origin() != null && !"IMPORTED".equals(resolved.origin().name()))) {
      return List.of();
    }
    List<ReportEntry> result = new ArrayList<>();
    for (InvoiceReportingService.OfficialOnlyBill bill :
        invoiceReportingService.officialOnlyBills(
            userId, calendar.cards(), resolved.from(), resolved.toExclusive())) {
      if (!accountIncluded(resolved, bill.cardAccountId())
          || !accountCurrencyIsBrl(resolved, bill.cardAccountId())
          || bill.total().signum() <= 0
          || !MoneyAggregator.withinRange(
              bill.total(), resolved.minAmount(), resolved.maxAmount())) {
        continue;
      }
      boolean hasPurchasesInCycle =
          bill.cycleStart() != null
              && bill.closingDate() != null
              && !(resolved.tagId() == null
                      ? transactionQueryService.listForReporting(
                          userId,
                          bill.cycleStart(),
                          bill.closingDate().plusDays(1),
                          bill.cardAccountId(),
                          null,
                          null,
                          null,
                          COUNTED_STATUSES)
                      : transactionQueryService.listForReporting(
                          userId,
                          bill.cycleStart(),
                          bill.closingDate().plusDays(1),
                          bill.cardAccountId(),
                          null,
                          null,
                          null,
                          COUNTED_STATUSES,
                          resolved.tagId()))
                  .isEmpty();
      if (hasPurchasesInCycle) {
        continue;
      }
      result.add(
          new ReportEntry(
              bill.billId(),
              "OFFICIAL_BILL",
              bill.billId(),
              "IMPORTED",
              bill.dueDate(),
              bill.total().negate(),
              "Fatura do banco",
              SpendingCategories.CARD_UNDETAILED_ID,
              bill.cardAccountId(),
              bill.billId(),
              null,
              null,
              "DEBIT",
              Direction.EXPENSE,
              null,
              null,
              bill.dueDate(),
              AnalysisDateSource.OFFICIAL_DUE));
    }
    return result;
  }

  /**
   * Candidatos de uma leitura: lançamentos do período e, para cartões, compras das faturas que
   * vencem no período e compras sem fatura recentes. O chamador filtra pela data de análise.
   */
  private List<TransactionView> candidates(
      UUID userId,
      ResolvedReportQuery resolved,
      AnalysisCalendar calendar,
      UUID categoryId,
      TransactionType type,
      TransactionSource source,
      List<TransactionStatus> statuses) {
    if (calendar.cards().isEmpty()) {
      return resolved.tagId() == null
          ? transactionQueryService.listForReporting(
              userId,
              resolved.from(),
              resolved.toExclusive(),
              singleAccountId(resolved),
              categoryId,
              type,
              source,
              statuses)
          : transactionQueryService.listForReporting(
              userId,
              resolved.from(),
              resolved.toExclusive(),
              singleAccountId(resolved),
              categoryId,
              type,
              source,
              statuses,
              resolved.tagId());
    }
    return resolved.tagId() == null
        ? transactionQueryService.listForAnalysis(
            userId,
            resolved.from(),
            resolved.toExclusive(),
            calendar.invoicesDueInPeriod(),
            calendar.cards(),
            calendar.candidatesFrom(),
            singleAccountId(resolved),
            categoryId,
            type,
            source,
            statuses)
        : transactionQueryService.listForAnalysis(
            userId,
            resolved.from(),
            resolved.toExclusive(),
            calendar.invoicesDueInPeriod(),
            calendar.cards(),
            calendar.candidatesFrom(),
            singleAccountId(resolved),
            categoryId,
            type,
            source,
            statuses,
            resolved.tagId());
  }

  private AnalysisCalendar calendar(
      UUID userId, ResolvedReportQuery resolved, Set<UUID> creditCardAccounts) {
    if (creditCardAccounts.isEmpty()) {
      return new AnalysisCalendar(userId, resolved, Set.of(), Map.of());
    }
    return new AnalysisCalendar(
        userId,
        resolved,
        Set.copyOf(creditCardAccounts),
        invoiceReportingService.invoiceDueDates(userId));
  }

  /**
   * Datas de análise de uma leitura (ADR-0016).
   *
   * <p>Compras de cartão contam no vencimento da fatura; sem fatura, no vencimento previsto pelo
   * ciclo; sem ciclo, na data da compra. Os ciclos são carregados sob demanda, uma vez por cartão.
   */
  private final class AnalysisCalendar {
    private final UUID userId;
    private final ResolvedReportQuery resolved;
    private final Set<UUID> cards;
    private final Map<UUID, DueInvoice> invoices;
    private final Set<UUID> invoicesDueInPeriod = new HashSet<>();
    private final Map<UUID, UnaryOperator<LocalDate>> predictors = new HashMap<>();

    private AnalysisCalendar(
        UUID userId,
        ResolvedReportQuery resolved,
        Set<UUID> cards,
        Map<UUID, DueInvoice> invoices) {
      this.userId = userId;
      this.resolved = resolved;
      this.cards = cards;
      this.invoices = invoices;
      for (DueInvoice invoice : invoices.values()) {
        if (invoice.dueDate() != null && inPeriod(invoice.dueDate())) {
          invoicesDueInPeriod.add(invoice.invoiceId());
        }
      }
    }

    Set<UUID> cards() {
      return cards;
    }

    Set<UUID> invoicesDueInPeriod() {
      return invoicesDueInPeriod;
    }

    LocalDate candidatesFrom() {
      return resolved.from().minusDays(UNALLOCATED_CARD_LOOKBACK_DAYS);
    }

    boolean inPeriod(LocalDate date) {
      return !date.isBefore(resolved.from()) && date.isBefore(resolved.toExclusive());
    }

    LocalDate dueDateOf(UUID invoiceId) {
      DueInvoice invoice = invoices.get(invoiceId);
      return invoice == null ? null : invoice.dueDate();
    }

    AnalysisDate of(TransactionView transaction) {
      boolean card = cards.contains(transaction.accountId());
      if (!card) {
        return AnalysisDateResolver.resolve(false, null, null, transaction.postedOn());
      }
      LocalDate due = transaction.invoiceId() == null ? null : dueDateOf(transaction.invoiceId());
      LocalDate predicted = null;
      if (due == null) {
        UnaryOperator<LocalDate> predictor =
            predictors.computeIfAbsent(
                transaction.accountId(),
                cardId ->
                    cardCycleService
                        .dueDatePredictors(userId, List.of(cardId))
                        .getOrDefault(cardId, date -> null));
        predicted = predictor.apply(transaction.postedOn());
      }
      return AnalysisDateResolver.resolve(true, due, predicted, transaction.postedOn());
    }
  }

  /** Só consulta o perímetro de investimento quando há conta marcada; evita varredura inútil. */
  private Set<UUID> investmentFlowTransactions(UUID userId, ResolvedReportQuery resolved) {
    if (resolved.accounts().stream().noneMatch(AccountView::investmentAccount)) {
      return Set.of();
    }
    Set<UUID> transactions = new HashSet<>();
    investmentContributionService
        .contributions(userId, resolved.from(), resolved.to(), null)
        .flows()
        .forEach(
            flow -> {
              if (flow.transactionId() != null) {
                transactions.add(flow.transactionId());
              }
            });
    return transactions;
  }

  static boolean isPending(TransactionView transaction) {
    return TransactionStatus.PENDING.name().equals(transaction.status());
  }

  /**
   * Compra pendente de conta de cartão: conta no mês e na fatura como se estivesse efetivada.
   *
   * <p>Créditos pendentes (pagamento de fatura, estorno) e pendentes de conta bancária seguem fora
   * até a efetivação: ainda podem mudar de valor, de tipo ou nem existir quando o banco confirmar.
   */
  static boolean countsWhilePending(TransactionView transaction, Set<UUID> cardAccounts) {
    return cardAccounts.contains(transaction.accountId())
        && "DEBIT".equals(transaction.type())
        && MoneyAggregator.parse(transaction.amount()).signum() < 0;
  }

  boolean isTransactionIncluded(TransactionView transaction, ResolvedReportQuery resolved) {
    if (transaction.excludedFromAnalysis()) {
      return false;
    }
    if (!accountIncluded(resolved, transaction.accountId())) {
      return false;
    }
    if (!"BRL".equalsIgnoreCase(transaction.currency())) {
      return false;
    }
    if (isInvestmentContributionCredit(transaction, resolved)) {
      // Crédito em conta marcada como investimento é aporte, não receita. Proventos continuam
      // entrando porque a categoria é INCOME. A regra evita que um aporte ainda não conciliado
      // infle receitas e apareça ao mesmo tempo no indicador de aportes.
      return false;
    }
    if (!isCreditAccount(resolved, transaction.accountId())
        && !hasUserCategory(transaction)
        && CategoryTaxonomy.isInternalTransferDescription(transaction.description())) {
      // Dados antigos podem ter sido importados como "Transferências externas" antes de a
      // descrição revelar que a conta de origem/destino é do próprio titular. A descrição
      // prevalece sobre o rótulo genérico para não inflar receitas/despesas enquanto uma
      // eventual reclassificação não é persistida.
      return false;
    }
    if ("TRANSFER".equals(transaction.type())) {
      return false;
    }
    if (transaction.categoryId() != null
        && resolved.transferCategoryIds().contains(transaction.categoryId())) {
      return false;
    }
    if ("MATCHED".equals(transaction.reconciliationState())) {
      return false;
    }
    if (ReportQueryResolver.UNCATEGORIZED_ID.equals(resolved.categoryId())
        && transaction.categoryId() != null) {
      return false;
    }
    return MoneyAggregator.withinRange(
        MoneyAggregator.parse(transaction.amount()), resolved.minAmount(), resolved.maxAmount());
  }

  private static String normalizedInvoiceOrigin(String source) {
    return "MANUAL".equals(source) ? "MANUAL" : "IMPORTED";
  }

  /** Categoria escolhida pelo usuário não é sobrescrita pela heurística de descrição. */
  private static boolean hasUserCategory(TransactionView transaction) {
    return (transaction.editedFields() != null && transaction.editedFields().contains("category"))
        || "USER_OVERRIDE".equals(transaction.categorySource())
        || "USER_RULE".equals(transaction.categorySource());
  }

  /** Crédito bancário em categoria de despesa abate a categoria (R2), exceto Pix recebido (R8). */
  private static boolean reducesExpenseCategory(UUID categoryId, ResolvedReportQuery resolved) {
    if (categoryId == null || resolved.categoryKinds().get(categoryId) != CategoryKind.EXPENSE) {
      return false;
    }
    return !CategoryTaxonomy.TRANSFERENCIAS_EXTERNAS_NAME.equals(
        resolved.categoryNames().get(categoryId));
  }

  private boolean isInvestmentContributionCredit(
      TransactionView transaction, ResolvedReportQuery resolved) {
    if (MoneyAggregator.parse(transaction.amount()).signum() <= 0) {
      return false;
    }
    AccountView account = accountById(resolved, transaction.accountId());
    if (account == null || !account.investmentAccount()) {
      return false;
    }
    CategoryKind kind =
        transaction.categoryId() == null
            ? null
            : resolved.categoryKinds().get(transaction.categoryId());
    return kind != CategoryKind.INCOME;
  }

  private static AccountView accountById(ResolvedReportQuery resolved, UUID accountId) {
    for (AccountView account : resolved.accounts()) {
      if (account.id().equals(accountId)) {
        return account;
      }
    }
    return null;
  }

  private boolean accountCurrencyIsBrl(ResolvedReportQuery resolved, UUID accountId) {
    for (AccountView account : resolved.accounts()) {
      if (account.id().equals(accountId)) {
        return "BRL".equalsIgnoreCase(account.currency());
      }
    }
    return false;
  }
}
