package com.deltafinance.invoices.application;

import com.deltafinance.invoices.domain.Invoice;
import com.deltafinance.invoices.domain.InvoiceItem;
import com.deltafinance.invoices.domain.InvoiceItemKind;
import com.deltafinance.invoices.domain.InvoiceItemRepository;
import com.deltafinance.invoices.domain.InvoicePayment;
import com.deltafinance.invoices.domain.InvoicePaymentRepository;
import com.deltafinance.invoices.domain.InvoiceRepository;
import com.deltafinance.invoices.domain.InvoiceStatus;
import com.deltafinance.invoices.domain.ProviderBillRepository;
import com.deltafinance.invoices.domain.ReportingEffect;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.money.Money;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * Leitura pública de itens de fatura e saldo devedor para o módulo de relatórios.
 *
 * <p>Itens espelho de transação não geram entrada de relatório, mas participam do total corrente da
 * fatura usado como limite para itens de redução de despesa (FR-077).
 */
@Service
public class InvoiceReportingService {

  private static final String ITEM_TABLE = "invoice_item";
  private static final String INVOICE_TABLE = "invoice";
  private static final String PAYMENT_TABLE = "invoice_payment";

  private final InvoiceItemRepository itemRepository;
  private final InvoiceRepository invoiceRepository;
  private final InvoicePaymentRepository paymentRepository;
  private final EncryptedValueReader encryptedValueReader;
  private final ProviderBillRepository billRepository;
  private final ProviderBillService providerBillService;

  public InvoiceReportingService(
      InvoiceItemRepository itemRepository,
      InvoiceRepository invoiceRepository,
      InvoicePaymentRepository paymentRepository,
      EncryptedValueReader encryptedValueReader,
      ProviderBillRepository billRepository,
      ProviderBillService providerBillService) {
    this.billRepository = billRepository;
    this.providerBillService = providerBillService;
    this.itemRepository = itemRepository;
    this.invoiceRepository = invoiceRepository;
    this.paymentRepository = paymentRepository;
    this.encryptedValueReader = encryptedValueReader;
  }

  /**
   * Item sem transação, já com o total da fatura imediatamente antes dele.
   *
   * <p>{@code amount} é sempre magnitude positiva; a direção vem de {@code reportingEffect}.
   */
  public record InvoiceReportItem(
      UUID itemId,
      UUID transactionId,
      UUID invoiceId,
      UUID cardAccountId,
      String kind,
      String reportingEffect,
      String source,
      String description,
      BigDecimal amount,
      LocalDate occurredOn,
      BigDecimal invoiceTotalBeforeItem) {}

  /** Pagamento de fatura no período, com transação de origem quando existir. */
  public record InvoicePaymentReport(
      UUID paymentId,
      UUID invoiceId,
      UUID paymentAccountId,
      UUID cardAccountId,
      UUID sourceTransactionId,
      LocalDate paidOn,
      BigDecimal amount,
      String currency,
      String status) {}

  public List<InvoicePaymentReport> paymentsForReporting(
      UUID userId, LocalDate from, LocalDate toExclusive, UUID accountId) {
    return paymentRepository.findForReporting(userId, from, toExclusive).stream()
        .filter(
            row -> accountId == null || accountId.equals(row.getPayment().getPaymentAccountId()))
        .map(
            row -> {
              InvoicePayment payment = row.getPayment();
              return new InvoicePaymentReport(
                  payment.getId(),
                  payment.getInvoiceId(),
                  payment.getPaymentAccountId(),
                  row.getCardAccountId(),
                  payment.getSourceTransactionId(),
                  payment.getPaidOn(),
                  decryptPaymentAmount(payment),
                  "BRL",
                  payment.getStatus().name());
            })
        .toList();
  }

  /** Itens sem transação no intervalo {@code [from, toExclusive)}, opcionalmente de um cartão. */
  public List<InvoiceReportItem> unlinkedItems(
      UUID userId, LocalDate from, LocalDate toExclusive, UUID accountId) {
    return unlinkedReportItems(
        userId, itemRepository.findUnlinkedForReporting(userId, from, toExclusive, accountId));
  }

  /** Fatura com o cartão e o vencimento que definem o mês das suas compras (ADR-0016). */
  public record DueInvoice(UUID invoiceId, UUID cardAccountId, LocalDate dueDate) {}

  /** Vencimento de todas as faturas locais do titular, por id. */
  public Map<UUID, DueInvoice> invoiceDueDates(UUID userId) {
    Map<UUID, DueInvoice> result = new HashMap<>();
    for (Invoice invoice : invoiceRepository.findByUserIdOrderByDueDateAsc(userId)) {
      result.put(
          invoice.getId(),
          new DueInvoice(invoice.getId(), invoice.getCardAccountId(), invoice.getDueDate()));
    }
    return result;
  }

  /** Itens sem transação das faturas informadas, com o total corrente antes de cada item. */
  public List<InvoiceReportItem> unlinkedItemsForInvoices(
      UUID userId, Collection<UUID> invoiceIds) {
    if (invoiceIds == null || invoiceIds.isEmpty()) {
      return List.of();
    }
    return unlinkedReportItems(userId, itemRepository.findUnlinkedByInvoiceIds(userId, invoiceIds));
  }

  /** Parcelas vinculadas a transação das faturas informadas. */
  public List<InvoiceReportItem> installmentItemsForInvoices(
      UUID userId, Collection<UUID> invoiceIds) {
    if (invoiceIds == null || invoiceIds.isEmpty()) {
      return List.of();
    }
    return installmentReportItems(
        userId, itemRepository.findLinkedInstallmentsByInvoiceIds(userId, invoiceIds));
  }

  private List<InvoiceReportItem> unlinkedReportItems(UUID userId, List<InvoiceItem> candidates) {
    if (candidates.isEmpty()) {
      return List.of();
    }
    Map<UUID, UUID> cardByInvoice = cardAccountsByInvoice(userId);
    Map<UUID, List<InvoiceItem>> allItemsByInvoice = allItemsByInvoice(userId, candidates);
    Set<UUID> candidateIds =
        candidates.stream().map(InvoiceItem::getId).collect(Collectors.toSet());

    List<InvoiceReportItem> result = new ArrayList<>();
    for (Map.Entry<UUID, List<InvoiceItem>> entry : allItemsByInvoice.entrySet()) {
      UUID invoiceId = entry.getKey();
      UUID cardAccountId = cardByInvoice.get(invoiceId);
      BigDecimal running = Money.scaled(BigDecimal.ZERO);
      for (InvoiceItem item : entry.getValue()) {
        BigDecimal amount = decryptAmount(item);
        if (candidateIds.contains(item.getId())) {
          result.add(
              new InvoiceReportItem(
                  item.getId(),
                  item.getTransactionId(),
                  invoiceId,
                  cardAccountId,
                  item.getKind().name(),
                  item.getReportingEffect().name(),
                  item.getSource().name(),
                  decryptDescription(item),
                  amount,
                  item.getOccurredOn(),
                  running));
        }
        running = applyToInvoiceTotal(running, item, amount);
      }
    }
    return result;
  }

  /** Fatura oficial do banco sem fatura local, com o ciclo informado (ADR-0012, ADR-0016). */
  public record OfficialOnlyBill(
      UUID billId,
      UUID cardAccountId,
      LocalDate cycleStart,
      LocalDate closingDate,
      LocalDate dueDate,
      BigDecimal total) {}

  /**
   * Bills oficiais sem fatura local que vencem no intervalo, nos cartões informados.
   *
   * <p>Uma consulta verifica se há Bill vencendo no período; só então as Bills de cada cartão são
   * pareadas com as faturas locais.
   */
  public List<OfficialOnlyBill> officialOnlyBills(
      UUID userId, Collection<UUID> cardAccountIds, LocalDate from, LocalDate toExclusive) {
    if (cardAccountIds == null || cardAccountIds.isEmpty()) {
      return List.of();
    }
    List<OfficialOnlyBill> result = new ArrayList<>();
    for (UUID cardAccountId :
        billRepository.findCardsWithBillDueBetween(userId, from, toExclusive)) {
      if (!cardAccountIds.contains(cardAccountId)) {
        continue;
      }
      List<Invoice> invoices =
          invoiceRepository.findByUserIdAndCardAccountIdOrderByCycleStartDesc(
              userId, cardAccountId);
      for (InvoiceView bill : providerBillService.orphanInvoices(userId, cardAccountId, invoices)) {
        if (bill.dueDate() == null
            || bill.dueDate().isBefore(from)
            || !bill.dueDate().isBefore(toExclusive)) {
          continue;
        }
        result.add(
            new OfficialOnlyBill(
                bill.id(),
                cardAccountId,
                bill.cycleStart(),
                bill.cycleEnd(),
                bill.dueDate(),
                new BigDecimal(bill.total())));
      }
    }
    return result;
  }

  /** Transações com plano de parcelas ativo; cada uma deve ser representada pelas parcelas. */
  public Set<UUID> installmentTransactionIds(UUID userId) {
    return Set.copyOf(itemRepository.findInstallmentTransactionIds(userId));
  }

  /** Origens que a recorrência não pode selecionar, resolvidas pela identidade do lançamento. */
  public record SettlementNature(
      Set<UUID> aggregatedPlanOrigins, Set<UUID> paymentSourceTransactions) {}

  /**
   * Distingue a compra que apenas originou um conjunto de parcelas (dois ou mais itens ativos) da
   * parcela com lançamento próprio, e reconhece a perna de pagamento em qualquer ciclo.
   */
  public SettlementNature settlementNature(UUID userId, Collection<UUID> transactionIds) {
    Set<UUID> aggregated =
        itemRepository.findAggregatedPlanTransactionIds(userId).stream()
            .filter(transactionIds::contains)
            .collect(Collectors.toSet());
    Set<UUID> payments =
        paymentRepository
            .findByUserIdAndPaidOnGreaterThanEqualAndPaidOnLessThanOrderByPaidOnAscIdAsc(
                userId, LocalDate.of(1, 1, 1), LocalDate.of(9999, 12, 31))
            .stream()
            .filter(payment -> "CONFIRMED".equals(payment.getStatus().name()))
            .map(InvoicePayment::getSourceTransactionId)
            .filter(transactionIds::contains)
            .collect(Collectors.toSet());
    return new SettlementNature(aggregated, payments);
  }

  /** Parcelas vinculadas a transação no intervalo, para substituir o valor total da compra. */
  public List<InvoiceReportItem> installmentItems(
      UUID userId, LocalDate from, LocalDate toExclusive, UUID accountId) {
    return installmentReportItems(
        userId,
        itemRepository.findLinkedInstallmentsForReporting(userId, from, toExclusive, accountId));
  }

  private List<InvoiceReportItem> installmentReportItems(
      UUID userId, List<InvoiceItem> candidates) {
    if (candidates.isEmpty()) {
      return List.of();
    }
    Map<UUID, UUID> cardByInvoice = cardAccountsByInvoice(userId);
    List<InvoiceReportItem> result = new ArrayList<>(candidates.size());
    for (InvoiceItem item : candidates) {
      result.add(
          new InvoiceReportItem(
              item.getId(),
              item.getTransactionId(),
              item.getInvoiceId(),
              cardByInvoice.get(item.getInvoiceId()),
              item.getKind().name(),
              item.getReportingEffect().name(),
              item.getSource().name(),
              decryptDescription(item),
              decryptAmount(item),
              item.getOccurredOn(),
              Money.scaled(BigDecimal.ZERO)));
    }
    return result;
  }

  /** Saldo devedor consolidado dos cartões informados. */
  public BigDecimal outstandingBalance(UUID userId, Collection<UUID> cardAccountIds) {
    if (cardAccountIds == null || cardAccountIds.isEmpty()) {
      return Money.scaled(BigDecimal.ZERO);
    }
    Map<UUID, BigDecimal> byCard = outstandingByCard(userId);
    BigDecimal total = BigDecimal.ZERO;
    for (UUID cardAccountId : cardAccountIds) {
      total = total.add(byCard.getOrDefault(cardAccountId, BigDecimal.ZERO));
    }
    return Money.scaled(total);
  }

  /**
   * Saldo devedor por cartão, somando as faturas existentes.
   *
   * <p>Cartões sem fatura não aparecem no mapa: o módulo de patrimônio trata isso como lacuna, em
   * vez de presumir saldo zero.
   */
  public Map<UUID, BigDecimal> outstandingByCard(UUID userId) {
    Map<UUID, BigDecimal> result = new HashMap<>();
    outstandingDetailByCard(userId)
        .forEach((cardId, detail) -> result.put(cardId, detail.totalOutstanding()));
    return result;
  }

  /**
   * Saldo devedor total e o saldo da fatura mais recente ainda aberta.
   *
   * <p>O saldo da conta no provedor representa a fatura corrente. Para não duplicar essa fatura nem
   * esconder faturas anteriores, o total local é mantido e apenas a diferença do provedor em
   * relação à fatura corrente é somada.
   */
  public Map<UUID, OutstandingByCard> outstandingDetailByCard(UUID userId) {
    Map<UUID, BigDecimal> totals = new HashMap<>();
    Map<UUID, BigDecimal> currentOutstanding = new HashMap<>();
    Map<UUID, Invoice> currentInvoice = new HashMap<>();
    for (Invoice invoice : invoiceRepository.findByUserIdOrderByDueDateAsc(userId)) {
      BigDecimal value = decryptOutstanding(invoice);
      UUID cardId = invoice.getCardAccountId();
      totals.merge(cardId, value, BigDecimal::add);
      if (invoice.getStatus() == InvoiceStatus.PAID || value.signum() <= 0) {
        continue;
      }
      Invoice existing = currentInvoice.get(cardId);
      if (existing == null || moreRecent(invoice, existing)) {
        currentInvoice.put(cardId, invoice);
        currentOutstanding.put(cardId, value);
      }
    }
    Map<UUID, OutstandingByCard> result = new HashMap<>();
    for (Map.Entry<UUID, BigDecimal> entry : totals.entrySet()) {
      result.put(
          entry.getKey(),
          new OutstandingByCard(
              entry.getValue(),
              currentOutstanding.getOrDefault(entry.getKey(), Money.scaled(BigDecimal.ZERO))));
    }
    return result;
  }

  public record OutstandingByCard(
      BigDecimal totalOutstanding, BigDecimal currentInvoiceOutstanding) {}

  private static boolean moreRecent(Invoice candidate, Invoice current) {
    LocalDate candidateStart =
        candidate.getCycleStart() == null ? candidate.getDueDate() : candidate.getCycleStart();
    LocalDate currentStart =
        current.getCycleStart() == null ? current.getDueDate() : current.getCycleStart();
    int comparison = candidateStart.compareTo(currentStart);
    if (comparison != 0) {
      return comparison > 0;
    }
    comparison = candidate.getDueDate().compareTo(current.getDueDate());
    return comparison != 0 ? comparison > 0 : candidate.getId().compareTo(current.getId()) > 0;
  }

  private BigDecimal decryptOutstanding(Invoice invoice) {
    return encryptedValueReader.readMoney(
        invoice.getUserId(),
        INVOICE_TABLE,
        "outstanding",
        invoice.getId(),
        invoice.getOutstandingEnc());
  }

  private Map<UUID, UUID> cardAccountsByInvoice(UUID userId) {
    Map<UUID, UUID> result = new HashMap<>();
    for (Invoice invoice : invoiceRepository.findByUserIdOrderByDueDateAsc(userId)) {
      result.put(invoice.getId(), invoice.getCardAccountId());
    }
    return result;
  }

  private Map<UUID, List<InvoiceItem>> allItemsByInvoice(
      UUID userId, List<InvoiceItem> candidates) {
    List<UUID> invoiceIds = candidates.stream().map(InvoiceItem::getInvoiceId).distinct().toList();
    List<InvoiceItem> items =
        itemRepository.findByUserIdAndInvoiceIdInAndRemovedAtIsNullOrderByOccurredOnAscCreatedAtAsc(
            userId, invoiceIds);
    Map<UUID, List<InvoiceItem>> grouped = new LinkedHashMap<>();
    for (InvoiceItem item : items) {
      grouped.computeIfAbsent(item.getInvoiceId(), ignored -> new ArrayList<>()).add(item);
    }
    return grouped;
  }

  private static BigDecimal applyToInvoiceTotal(
      BigDecimal running, InvoiceItem item, BigDecimal amount) {
    boolean mirror = item.getTransactionId() != null;
    if (mirror) {
      if (item.getKind() == InvoiceItemKind.PURCHASE
          || item.getKind() == InvoiceItemKind.INSTALLMENT) {
        return running.add(amount);
      }
      if (item.getKind() == InvoiceItemKind.CREDIT || item.getKind() == InvoiceItemKind.REFUND) {
        return running.subtract(amount.min(running));
      }
      return running.add(amount);
    }
    if (item.getReportingEffect() == ReportingEffect.EXPENSE_INCREASE) {
      return running.add(amount);
    }
    if (item.getReportingEffect() == ReportingEffect.EXPENSE_DECREASE) {
      return running.subtract(amount.min(running));
    }
    return Money.scaled(running);
  }

  private BigDecimal decryptAmount(InvoiceItem item) {
    return encryptedValueReader.readMoney(
        item.getUserId(), ITEM_TABLE, "amount", item.getId(), item.getAmountEnc());
  }

  private BigDecimal decryptPaymentAmount(InvoicePayment payment) {
    return encryptedValueReader.readMoney(
        payment.getUserId(), PAYMENT_TABLE, "amount", payment.getId(), payment.getAmountEnc());
  }

  private String decryptDescription(InvoiceItem item) {
    return encryptedValueReader
        .tryRead(
            item.getUserId(), ITEM_TABLE, "description", item.getId(), item.getDescriptionEnc())
        .orElse(null);
  }
}
