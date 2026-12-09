package com.deltafinance.invoices.application;

import com.deltafinance.accounts.application.AccountQueryService;
import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import com.deltafinance.transactions.domain.TransactionStatus;
import com.deltafinance.transactions.domain.TransactionType;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Leitura agregada dos cartões de crédito.
 *
 * <p>Reaproveita o ciclo, as faturas e os pagamentos já existentes. A visão não altera valores: se
 * o cartão ainda não tem ciclo, ele aparece como pendência de configuração e as compras permanecem
 * não alocadas. Totais consolidados consideram apenas cartões em BRL, como no dashboard.
 */
@Service
public class CardOverviewService {

  private static final BigDecimal ZERO = Money.scaled(BigDecimal.ZERO);
  private static final List<TransactionStatus> EFFECTIVE_STATUSES =
      List.of(TransactionStatus.POSTED, TransactionStatus.RECONCILED);

  private final AccountQueryService accountQueryService;
  private final InvoiceQueryService invoiceQueryService;
  private final TransactionRepository transactionRepository;
  private final CardDebtService cardDebtService;
  private final EncryptedValueReader encryptedValueReader;
  private final Clock clock;

  public CardOverviewService(
      AccountQueryService accountQueryService,
      InvoiceQueryService invoiceQueryService,
      TransactionRepository transactionRepository,
      CardDebtService cardDebtService,
      EncryptedValueReader encryptedValueReader,
      Clock clock) {
    this.clock = clock;
    this.accountQueryService = accountQueryService;
    this.invoiceQueryService = invoiceQueryService;
    this.transactionRepository = transactionRepository;
    this.cardDebtService = cardDebtService;
    this.encryptedValueReader = encryptedValueReader;
  }

  public CardOverviewView overview(UUID userId) {
    List<CardOverviewView.CardItem> items = new ArrayList<>();
    BigDecimal totalOutstanding = ZERO;
    BigDecimal totalLimit = ZERO;
    BigDecimal totalUsed = ZERO;
    LocalDate nextDueDate = null;

    for (AccountView account : accountQueryService.list(userId)) {
      if (!"CREDIT".equals(account.type())) {
        continue;
      }
      CardOverviewView.CardItem item = cardItem(userId, account);
      items.add(item);
      if (nextDueDate == null
          || (item.nextDueDate() != null && item.nextDueDate().isBefore(nextDueDate))) {
        nextDueDate = item.nextDueDate() == null ? nextDueDate : item.nextDueDate();
      }
      if (!"BRL".equalsIgnoreCase(account.currency())) {
        continue;
      }
      totalOutstanding = totalOutstanding.add(parse(item.outstanding(), ZERO));
      // Só entra no subtotal o teto efetivamente declarado; ausência não é zero.
      if (item.creditLimit() != null) {
        totalLimit = totalLimit.add(parse(item.creditLimit(), ZERO));
      }
      totalUsed = totalUsed.add(parse(item.usedAmount(), ZERO));
    }

    return new CardOverviewView(
        format(totalOutstanding), format(totalLimit), format(totalUsed), nextDueDate, items);
  }

  private CardOverviewView.CardItem cardItem(UUID userId, AccountView account) {
    List<InvoiceView> invoices = invoicesFor(userId, account);
    InvoiceView latestInvoice =
        invoices.stream()
            .max(Comparator.comparing(InvoiceView::cycleStart).thenComparing(InvoiceView::id))
            .orElse(null);
    // A fatura em acompanhamento não pode ser uma fatura já paga: nesse caso os indicadores
    // passariam a olhar para um ciclo encerrado. Faturas CLOSED/OVERDUE seguem válidas porque
    // ainda têm saldo em aberto; a lista prioriza uma OPEN quando existir.
    InvoiceView currentInvoice =
        invoices.stream()
            .filter(invoice -> "OPEN".equals(invoice.status()))
            .max(Comparator.comparing(InvoiceView::cycleStart).thenComparing(InvoiceView::id))
            .orElseGet(
                () ->
                    invoices.stream()
                        .filter(invoice -> !"PAID".equals(invoice.status()))
                        .max(
                            Comparator.comparing(InvoiceView::cycleStart)
                                .thenComparing(InvoiceView::id))
                        .orElse(latestInvoice));
    InvoiceView nextDueInvoice =
        invoices.stream()
            .filter(invoice -> !"PAID".equals(invoice.status()))
            .filter(invoice -> parse(invoice.outstanding(), ZERO).signum() > 0)
            .min(
                Comparator.comparing(InvoiceView::dueDate)
                    .thenComparing(InvoiceView::cycleStart)
                    .thenComparing(InvoiceView::id))
            .orElse(null);

    BigDecimal outstanding =
        invoices.stream()
            .filter(invoice -> !"PAID".equals(invoice.status()))
            .map(invoice -> parse(invoice.outstanding(), ZERO))
            .reduce(ZERO, BigDecimal::add)
            .max(ZERO);
    BigDecimal currentInvoiceOutstanding =
        invoices.stream()
            .filter(invoice -> !"PAID".equals(invoice.status()))
            .filter(invoice -> parse(invoice.outstanding(), ZERO).signum() > 0)
            .max(
                Comparator.comparing(InvoiceView::cycleStart)
                    .thenComparing(InvoiceView::dueDate)
                    .thenComparing(InvoiceView::id))
            .map(invoice -> parse(invoice.outstanding(), ZERO))
            .orElse(ZERO);
    CardDebtService.CardDebt debt =
        cardDebtService.byAccount(account, outstanding, currentInvoiceOutstanding);
    BigDecimal invoicedOutstanding = debt.invoicedOutstanding();
    BigDecimal providerDifference = debt.providerDifference();
    outstanding = debt.outstanding();

    BigDecimal limit =
        account.cardProfile() == null ? null : parse(account.cardProfile().creditLimit(), null);
    BigDecimal availableLimit =
        account.cardProfile() == null
            ? null
            : parse(account.cardProfile().availableCreditLimit(), null);
    boolean hasCycle = account.cardProfile() != null && account.cardProfile().hasCycle();
    // O limite disponível oficial reflete o uso total. O saldo da conta isolado representa apenas
    // a fatura corrente e não serve como "utilizado" quando há faturas anteriores em aberto.
    // O limite pode ser local: a interface usa creditLimitSource para não chamar de posição oficial
    // um utilizado calculado a partir do limite do titular.
    boolean usedEstimated = limit == null || availableLimit == null || limit.signum() <= 0;
    BigDecimal used = !usedEstimated ? limit.subtract(availableLimit).max(ZERO) : outstanding;
    used = used.max(ZERO);
    LocalDate nextDueDate = nextDueInvoice == null ? null : nextDueInvoice.dueDate();
    // O compromisso agregado exige restante positivo. O vencimento do ciclo em acompanhamento
    // continua disponível na própria fatura, mas não é anunciado como próximo pagamento.
    AttentionTotals attention =
        attentionTotals(userId, account.id(), account.currency(), currentInvoice);

    return new CardOverviewView.CardItem(
        account.id(),
        account.alias(),
        account.institutionName(),
        account.status(),
        account.currency(),
        hasCycle,
        hasCycle ? account.cardProfile().closingDay() : null,
        hasCycle ? account.cardProfile().dueDay() : null,
        account.cardProfile() == null ? null : account.cardProfile().creditLimit(),
        account.cardProfile() == null ? null : account.cardProfile().creditBalance(),
        account.cardProfile() == null ? null : account.cardProfile().availableCreditLimit(),
        account.cardProfile() == null ? null : account.cardProfile().creditLimitSource(),
        hasCycle ? account.cardProfile().cycleSource() : null,
        account.cardProfile() == null ? null : account.cardProfile().brand(),
        account.cardProfile() == null ? null : account.cardProfile().level(),
        account.cardProfile() == null ? null : account.cardProfile().last4(),
        format(used),
        usedEstimated,
        account.lastSyncAt(),
        format(outstanding),
        format(invoicedOutstanding),
        format(providerDifference),
        utilization(used, limit),
        nextDueDate,
        currentInvoice,
        latestInvoice,
        nextDueInvoice,
        attention.pendingAllCount(),
        attention.unallocatedAllCount(),
        attention.pendingPurchaseCount(),
        format(attention.pendingPurchaseTotal()),
        attention.unallocatedPurchaseCount(),
        format(attention.unallocatedPurchaseTotal()),
        attention.unallocatedCreditCount(),
        format(attention.unallocatedCreditTotal()),
        invoiceSummary(invoices),
        availableLimit(limit, availableLimit, outstanding),
        overdueAmount(invoices));
  }

  /**
   * Fatura do mês: a primeira não paga e ainda a vencer; sem ela, a mais recente. Faturas vencidas
   * não são "do mês": entram no alerta de {@code overdueAmount}.
   */
  private CardOverviewView.InvoiceSummary invoiceSummary(List<InvoiceView> invoices) {
    LocalDate today = clock.today();
    InvoiceView chosen =
        invoices.stream()
            .filter(invoice -> !"PAID".equals(invoice.status()))
            .filter(invoice -> !"OVERDUE".equals(invoice.status()))
            .filter(invoice -> !invoice.dueDate().isBefore(today))
            .min(Comparator.comparing(InvoiceView::dueDate).thenComparing(InvoiceView::id))
            .orElseGet(
                () ->
                    invoices.stream()
                        .max(
                            Comparator.comparing(InvoiceView::dueDate)
                                .thenComparing(InvoiceView::id))
                        .orElse(null));
    return chosen == null
        ? null
        : new CardOverviewView.InvoiceSummary(chosen.total(), chosen.dueDate(), chosen.status());
  }

  /** Limite disponível: o oficial; sem ele, o limite menos a dívida; sem limite, nulo. */
  private static String availableLimit(
      BigDecimal limit, BigDecimal providerAvailable, BigDecimal outstanding) {
    if (providerAvailable != null) {
      return format(providerAvailable.max(ZERO));
    }
    return limit == null || limit.signum() <= 0
        ? null
        : format(limit.subtract(outstanding).max(ZERO));
  }

  /** Saldo das faturas vencidas e não pagas; ausente quando não há. */
  private static String overdueAmount(List<InvoiceView> invoices) {
    BigDecimal overdue =
        invoices.stream()
            .filter(invoice -> "OVERDUE".equals(invoice.status()))
            .map(invoice -> parse(invoice.outstanding(), ZERO))
            .reduce(ZERO, BigDecimal::add);
    return overdue.signum() > 0 ? format(overdue) : null;
  }

  private AttentionTotals attentionTotals(
      UUID userId, UUID accountId, String accountCurrency, InvoiceView currentInvoice) {
    int pendingAllCount = 0;
    int pendingPurchaseCount = 0;
    BigDecimal pendingPurchaseTotal = ZERO;
    int unallocatedAllCount = 0;
    int unallocatedPurchaseCount = 0;
    BigDecimal unallocatedPurchaseTotal = ZERO;
    int unallocatedCreditCount = 0;
    BigDecimal unallocatedCreditTotal = ZERO;

    for (Transaction transaction :
        transactionRepository.findByUserIdAndAccountIdOrderByPostedOnDescIdDesc(
            userId, accountId)) {
      if (!accountCurrency.equalsIgnoreCase(transaction.getCurrency())) {
        // Posição em outra moeda não é pendência nem compra não alocada do ciclo local.
        continue;
      }
      if (transaction.getStatus() == TransactionStatus.PENDING) {
        pendingAllCount++;
        // A compra pendente já compõe a fatura (R3); pertence ao ciclo pela fatura espelhada ou
        // pela data.
        boolean inCurrentCycle =
            currentInvoice != null
                && (currentInvoice.id().equals(transaction.getInvoiceId())
                    || (!transaction.getPostedOn().isBefore(currentInvoice.cycleStart())
                        && !transaction.getPostedOn().isAfter(currentInvoice.cycleEnd())));
        if (transaction.getType() == TransactionType.DEBIT && inCurrentCycle) {
          pendingPurchaseCount++;
          pendingPurchaseTotal = pendingPurchaseTotal.add(amount(userId, transaction));
        }
        continue;
      }
      if (transaction.getInvoiceId() != null
          || !EFFECTIVE_STATUSES.contains(transaction.getStatus())) {
        continue;
      }
      unallocatedAllCount++;
      BigDecimal amount = amount(userId, transaction);
      if (isCredit(transaction)) {
        unallocatedCreditCount++;
        unallocatedCreditTotal = unallocatedCreditTotal.add(amount);
      } else {
        unallocatedPurchaseCount++;
        unallocatedPurchaseTotal = unallocatedPurchaseTotal.add(amount);
      }
    }
    return new AttentionTotals(
        pendingAllCount,
        pendingPurchaseCount,
        pendingPurchaseTotal,
        unallocatedAllCount,
        unallocatedPurchaseCount,
        unallocatedPurchaseTotal,
        unallocatedCreditCount,
        unallocatedCreditTotal);
  }

  private BigDecimal amount(UUID userId, Transaction transaction) {
    return encryptedValueReader
        .tryReadMoney(
            userId,
            "transaction",
            "amount_effective",
            transaction.getId(),
            transaction.getAmountEffectiveEnc())
        .map(BigDecimal::abs)
        .orElse(ZERO);
  }

  private static boolean isCredit(Transaction transaction) {
    return transaction.getType() == TransactionType.CREDIT
        || transaction.getType() == TransactionType.REFUND
        || transaction.getType() == TransactionType.CHARGEBACK;
  }

  private record AttentionTotals(
      int pendingAllCount,
      int pendingPurchaseCount,
      BigDecimal pendingPurchaseTotal,
      int unallocatedAllCount,
      int unallocatedPurchaseCount,
      BigDecimal unallocatedPurchaseTotal,
      int unallocatedCreditCount,
      BigDecimal unallocatedCreditTotal) {}

  private List<InvoiceView> invoicesFor(UUID userId, AccountView account) {
    if (account.cardProfile() == null || !account.cardProfile().hasCycle()) {
      return List.of();
    }
    return invoiceQueryService.viewsWithOfficialOnly(userId, account.id()).stream()
        .filter(invoice -> !invoice.officialOnly() || new BigDecimal(invoice.total()).signum() > 0)
        .toList();
  }

  private static String utilization(BigDecimal used, BigDecimal limit) {
    if (limit == null || limit.signum() <= 0 || used.signum() < 0) {
      return null;
    }
    return used.multiply(new BigDecimal("100"))
        .divide(limit, 2, RoundingMode.HALF_EVEN)
        .toPlainString();
  }

  private static BigDecimal parse(String value, BigDecimal fallback) {
    if (value == null || value.isBlank()) {
      return fallback;
    }
    try {
      return Money.scaled(new BigDecimal(value));
    } catch (NumberFormatException exception) {
      return fallback;
    }
  }

  private static String format(BigDecimal value) {
    return Money.plain(value);
  }
}
