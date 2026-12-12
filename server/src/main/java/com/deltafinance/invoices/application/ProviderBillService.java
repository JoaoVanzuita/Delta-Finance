package com.deltafinance.invoices.application;

import com.deltafinance.accounts.domain.FinancialAccount;
import com.deltafinance.accounts.domain.FinancialAccountRepository;
import com.deltafinance.invoices.domain.Invoice;
import com.deltafinance.invoices.domain.InvoiceStatus;
import com.deltafinance.invoices.domain.ProviderBill;
import com.deltafinance.invoices.domain.ProviderBillAttribution;
import com.deltafinance.invoices.domain.ProviderBillPayment;
import com.deltafinance.invoices.domain.ProviderBillPaymentRepository;
import com.deltafinance.invoices.domain.ProviderBillRepository;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import com.deltafinance.transactions.domain.TransactionStatus;
import com.deltafinance.transactions.domain.TransactionType;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Associa as Bills oficiais às faturas locais para conciliação.
 *
 * <p>O vínculo é por ciclo: primeiro pela data de fechamento e, quando o provedor não a envia, pelo
 * vencimento. As Bills nunca reescrevem compras locais. Cada Bill é avaliada nas duas
 * interpretações documentadas — pagamento no próprio ciclo e pagamento na Bill seguinte — e cada
 * liquidação é usada uma única vez. Quando as duas são plausíveis, o resultado fica ambíguo para
 * revisão em vez de quitar automaticamente.
 */
@Service
public class ProviderBillService {

  private static final String BILL_TABLE = "provider_bill";
  private static final String PAYMENT_TABLE = "provider_bill_payment";
  private static final String INVOICE_TABLE = "invoice";
  private static final ZoneId ZONE = ZoneId.of("America/Sao_Paulo");
  private static final BigDecimal ZERO = Money.scaled(BigDecimal.ZERO);

  private final ProviderBillRepository billRepository;
  private final ProviderBillPaymentRepository paymentRepository;
  private final InvoicePaymentRecognitionService paymentRecognitionService;
  private final FinancialAccountRepository accountRepository;
  private final EncryptedValueReader encryptedValueReader;
  private final Clock clock;
  private final TransactionRepository transactionRepository;
  private final ProviderPaymentPlausibility plausibility;

  public ProviderBillService(
      ProviderBillRepository billRepository,
      ProviderBillPaymentRepository paymentRepository,
      InvoicePaymentRecognitionService paymentRecognitionService,
      FinancialAccountRepository accountRepository,
      EncryptedValueReader encryptedValueReader,
      Clock clock,
      TransactionRepository transactionRepository,
      ProviderPaymentPlausibility plausibility) {
    this.transactionRepository = transactionRepository;
    this.plausibility = plausibility;
    this.billRepository = billRepository;
    this.paymentRepository = paymentRepository;
    this.paymentRecognitionService = paymentRecognitionService;
    this.accountRepository = accountRepository;
    this.encryptedValueReader = encryptedValueReader;
    this.clock = clock;
  }

  /**
   * Quitação oficial de uma fatura local.
   *
   * <p>{@code officialPayments} é a soma das evidências consideradas na atribuição; {@code
   * appliedToInvoice} limita esse total à obrigação da Bill. {@code attribution} distingue mesmo
   * ciclo, ciclo seguinte, ambiguidade e ausência de evidência. {@code settled} só é verdadeiro
   * quando a interpretação escolhida cobre custos e encargos.
   */
  public record InvoiceSettlement(
      BigDecimal providerTotal,
      BigDecimal officialPayments,
      BigDecimal appliedToInvoice,
      BigDecimal financeCharges,
      boolean settled,
      ProviderBillAttribution.State attribution,
      List<ProviderBillPayment> payments,
      int ignoredPayments) {}

  /** Bills do cartão em ordem crescente de vencimento. */
  public List<ProviderBill> bills(UUID userId, UUID cardAccountId) {
    List<ProviderBill> bills =
        new ArrayList<>(
            billRepository.findByUserIdAndCardAccountIdOrderByDueDateDesc(userId, cardAccountId));
    bills.sort(Comparator.comparing(ProviderBill::getDueDate).thenComparing(ProviderBill::getId));
    return bills;
  }

  /** Mapeia cada fatura local para a Bill oficial correspondente, quando existir. */
  public Map<UUID, ProviderBillView> views(
      UUID userId, UUID cardAccountId, List<Invoice> invoices) {
    List<ProviderBill> bills = bills(userId, cardAccountId);
    Map<UUID, ProviderBill> matches = matches(invoices, bills, null);
    String cardCurrency = cardCurrency(userId, cardAccountId);
    Map<UUID, Attribution> attributions = attributions(userId, bills);
    Map<UUID, ProviderBillView> result = new HashMap<>();
    for (Invoice invoice : invoices) {
      ProviderBill bill = matches.get(invoice.getId());
      if (bill != null) {
        result.put(invoice.getId(), view(invoice, attributions.get(bill.getId()), cardCurrency));
      }
    }
    return result;
  }

  /** Bill oficial casada com a fatura local, ou {@code null} quando o conector não a informou. */
  public ProviderBillView viewFor(UUID userId, Invoice invoice) {
    List<ProviderBill> bills = bills(userId, invoice.getCardAccountId());
    ProviderBill bill = matches(List.of(invoice), bills, null).get(invoice.getId());
    if (bill == null) {
      return null;
    }
    return view(
        invoice,
        attributions(userId, bills).get(bill.getId()),
        cardCurrency(userId, invoice.getCardAccountId()));
  }

  /**
   * Fatura administrada pelo provedor: o total exibido vem do banco e itens e pagamentos são da
   * importação, não de inclusão manual.
   */
  public boolean managedByProvider(UUID userId, Invoice invoice) {
    return InvoiceTotalSource.of(viewFor(userId, invoice)).isProviderBill();
  }

  /**
   * Bills oficiais sem fatura local. São lidas como histórico oficial, sem criar compra, item ou
   * ajuste e sem habilitar pagamento: o detalhamento local é explicitamente incompleto.
   */
  public Map<UUID, ProviderBillView> orphanViews(
      UUID userId, UUID cardAccountId, List<Invoice> invoices) {
    Map<UUID, ProviderBill> matches = matches(invoices, bills(userId, cardAccountId), null);
    Set<UUID> matchedBillIds =
        new HashSet<>(matches.values().stream().map(ProviderBill::getId).toList());
    String cardCurrency = cardCurrency(userId, cardAccountId);
    List<ProviderBill> bills = bills(userId, cardAccountId);
    Map<UUID, Attribution> attributions = attributions(userId, bills);
    Map<UUID, ProviderBillView> result = new HashMap<>();
    for (ProviderBill bill : bills) {
      if (!matchedBillIds.contains(bill.getId())) {
        result.put(bill.getId(), orphanView(bill, attributions.get(bill.getId()), cardCurrency));
      }
    }
    return result;
  }

  /** Bills oficiais sem fatura local, já projetadas como faturas de origem oficial. */
  public List<InvoiceView> orphanInvoices(UUID userId, UUID cardAccountId, List<Invoice> invoices) {
    Map<UUID, ProviderBillView> views = orphanViews(userId, cardAccountId, invoices);
    List<InvoiceView> result = new ArrayList<>();
    for (Map.Entry<UUID, ProviderBillView> entry : views.entrySet()) {
      ProviderBill bill = billRepository.findByIdAndUserId(entry.getKey(), userId).orElse(null);
      if (bill != null) {
        result.add(officialOnlyInvoice(bill, entry.getValue()));
      }
    }
    return result;
  }

  /** Detalhe de uma Bill sem fatura local, por identificador estável da Bill. */
  public InvoiceView orphanInvoice(UUID userId, UUID billId) {
    ProviderBill bill =
        billRepository.findByIdAndUserId(billId, userId).orElseThrow(NotFoundException::new);
    Map<UUID, Attribution> attributions =
        attributions(userId, bills(userId, bill.getCardAccountId()));
    Attribution attribution = attributions.get(bill.getId());
    return officialOnlyInvoice(
        bill, orphanView(bill, attribution, cardCurrency(userId, bill.getCardAccountId())));
  }

  private InvoiceView officialOnlyInvoice(ProviderBill bill, ProviderBillView providerBill) {
    BigDecimal total = new BigDecimal(providerBill.total());
    BigDecimal paid =
        providerBill.paymentsTotal() == null ? ZERO : new BigDecimal(providerBill.paymentsTotal());
    BigDecimal outstanding = total.subtract(paid).max(ZERO);
    LocalDate closing =
        bill.getClosingDate() == null ? bill.getDueDate().minusMonths(1) : bill.getClosingDate();
    LocalDate cycleStart = closing.minusMonths(1).plusDays(1);
    InvoiceStatus status;
    if (outstanding.signum() == 0 && total.signum() > 0) {
      status = InvoiceStatus.PAID;
    } else if (bill.getDueDate().isBefore(clock.today())) {
      status = InvoiceStatus.OVERDUE;
    } else if (!closing.isAfter(clock.today())) {
      status = InvoiceStatus.CLOSED;
    } else {
      status = InvoiceStatus.OPEN;
    }
    return new InvoiceView(
        bill.getId(),
        bill.getCardAccountId(),
        cycleStart,
        closing,
        bill.getClosingDate(),
        bill.getDueDate(),
        status.name(),
        providerBill.total(),
        InvoiceTotalSource.PROVIDER_BILL.name(),
        providerBill.paymentsTotal(),
        format(outstanding),
        format(ZERO),
        providerBill.minimumPayment(),
        "PROVIDER_BILL",
        false,
        0,
        providerBill,
        false,
        true);
  }

  /** Moeda do cartão; ausência significa que nenhuma evidência em outra moeda é comparável. */
  private String cardCurrency(UUID userId, UUID cardAccountId) {
    return accountRepository
        .findByIdAndUserId(cardAccountId, userId)
        .map(FinancialAccount::getCurrency)
        .orElse(null);
  }

  private static boolean comparable(String cardCurrency, ProviderBill bill) {
    return cardCurrency != null
        && bill.getCurrency() != null
        && cardCurrency.equalsIgnoreCase(bill.getCurrency());
  }

  /** Quitação oficial por fatura local, usada pelo cálculo de saldo e status. */
  public Map<UUID, InvoiceSettlement> settlementsByInvoice(
      UUID userId, UUID cardAccountId, List<Invoice> invoices) {
    List<ProviderBill> bills = bills(userId, cardAccountId);
    Map<UUID, ProviderBill> matches = matches(invoices, bills, cardCurrency(userId, cardAccountId));
    Map<UUID, Attribution> attributions = attributions(userId, bills);
    Map<UUID, InvoiceSettlement> result = new HashMap<>();
    for (Invoice invoice : invoices) {
      ProviderBill bill = matches.get(invoice.getId());
      if (bill != null) {
        result.put(invoice.getId(), settlement(attributions.get(bill.getId())));
      }
    }
    return result;
  }

  /** Resultado da atribuição com as entidades de pagamento que formaram a evidência. */
  private record Attribution(
      ProviderBill bill,
      ProviderBillAttribution.Result result,
      List<ProviderBillPayment> payments) {}

  /**
   * Resolve todas as Bills do cartão em conjunto, para que a mesma liquidação não seja usada pela
   * Bill do próprio ciclo e pela anterior.
   */
  private Map<UUID, Attribution> attributions(UUID userId, List<ProviderBill> bills) {
    Map<UUID, List<ProviderBillPayment>> paymentsByBill = new HashMap<>();
    Map<UUID, ProviderBillPayment> paymentById = new HashMap<>();
    BigDecimal limit =
        bills.isEmpty()
            ? null
            : plausibility.creditLimit(userId, bills.getFirst().getCardAccountId()).orElse(null);
    BigDecimal previousTotal = ZERO;
    for (ProviderBill bill : bills) {
      List<ProviderBillPayment> payments =
          paymentRepository.findByUserIdAndProviderBillIdOrderByPaymentDateAscCreatedAtAsc(
              userId, bill.getId());
      BigDecimal total = decryptBill(bill, "total", bill.getTotalEnc());
      payments = plausiblePayments(bill, payments, limit, total.add(previousTotal));
      previousTotal = total;
      paymentsByBill.put(bill.getId(), payments);
      for (ProviderBillPayment payment : payments) {
        paymentById.put(payment.getId(), payment);
      }
    }
    List<ProviderBillAttribution.Bill> inputs =
        bills.stream()
            .map(
                bill ->
                    new ProviderBillAttribution.Bill(
                        bill.getId(),
                        bill.getClosingDate(),
                        bill.getDueDate(),
                        bill.getCurrency(),
                        decryptBill(bill, "total", bill.getTotalEnc()),
                        plausibleCharges(bill, limit)))
            .toList();
    Map<UUID, List<ProviderBillAttribution.Payment>> inputPayments = new HashMap<>();
    for (ProviderBill bill : bills) {
      inputPayments.put(
          bill.getId(),
          paymentsByBill.get(bill.getId()).stream()
              .map(
                  payment ->
                      new ProviderBillAttribution.Payment(
                          payment.getId(),
                          payment.getPaymentDate(),
                          decryptPayment(payment),
                          payment.getCurrency()))
              .toList());
    }
    Map<UUID, ProviderBillAttribution.Result> results =
        ProviderBillAttribution.resolve(inputs, inputPayments);
    Map<UUID, Attribution> attributions = new HashMap<>();
    for (int index = 0; index < bills.size(); index++) {
      ProviderBill bill = bills.get(index);
      ProviderBillAttribution.Result result = results.get(bill.getId());
      Set<UUID> evidenceIds = new java.util.LinkedHashSet<>(result.paymentIds());
      LocalDate start =
          bill.getClosingDate() == null
              ? bill.getDueDate().minusDays(37)
              : bill.getClosingDate().minusDays(7);
      LocalDate ownEnd = bill.getDueDate().plusDays(1);
      for (ProviderBillPayment payment : paymentsByBill.get(bill.getId())) {
        if (payment.getPaymentDate() != null
            && !payment.getPaymentDate().isBefore(start)
            && payment.getPaymentDate().isBefore(ownEnd)) {
          evidenceIds.add(payment.getId());
        }
      }
      if (index + 1 < bills.size()) {
        ProviderBill next = bills.get(index + 1);
        if (consecutive(bill, next)) {
          Set<UUID> nextUsed = new HashSet<>(results.get(next.getId()).paymentIds());
          LocalDate nextEnd = next.getDueDate().plusDays(1);
          for (ProviderBillPayment payment : paymentsByBill.getOrDefault(next.getId(), List.of())) {
            if (payment.getPaymentDate() != null
                && !payment.getPaymentDate().isBefore(start)
                && payment.getPaymentDate().isBefore(nextEnd)
                && !nextUsed.contains(payment.getId())) {
              evidenceIds.add(payment.getId());
            }
          }
        }
      }
      List<ProviderBillPayment> evidence =
          evidenceIds.stream().map(paymentById::get).filter(java.util.Objects::nonNull).toList();
      attributions.put(bill.getId(), new Attribution(bill, result, evidence));
    }
    return attributions;
  }

  /**
   * O provedor pode encher uma Bill de pagamentos que não existem. Quando a soma passa do que o
   * cartão comporta, só valem os que têm um lançamento correspondente nos registros.
   */
  private List<ProviderBillPayment> plausiblePayments(
      ProviderBill bill, List<ProviderBillPayment> payments, BigDecimal limit, BigDecimal charged) {
    BigDecimal sum = payments.stream().map(this::decryptPayment).reduce(ZERO, BigDecimal::add);
    if (limit == null
        || !ProviderPaymentPlausibility.impossiblePayments(payments.size(), sum, limit, charged)) {
      return payments;
    }
    List<Transaction> credits =
        new ArrayList<>(
            transactionRepository
                .findByUserIdAndAccountIdOrderByPostedOnDescIdDesc(
                    bill.getUserId(), bill.getCardAccountId())
                .stream()
                .filter(
                    transaction ->
                        transaction.getType() != TransactionType.DEBIT
                            && transaction.getStatus() != TransactionStatus.SOURCE_REMOVED)
                .toList());
    List<ProviderBillPayment> backed = new ArrayList<>();
    for (ProviderBillPayment payment : payments) {
      BigDecimal amount = decryptPayment(payment);
      for (int index = 0; index < credits.size(); index++) {
        Transaction credit = credits.get(index);
        if (credit.getPostedOn().equals(payment.getPaymentDate())
            && encryptedValueReader
                    .readMoney(
                        credit.getUserId(),
                        "transaction",
                        "amount_effective",
                        credit.getId(),
                        credit.getAmountEffectiveEnc())
                    .abs()
                    .compareTo(amount)
                == 0) {
          // Cada lançamento comprova um único pagamento.
          credits.remove(index);
          backed.add(payment);
          break;
        }
      }
    }
    return backed;
  }

  /** Nenhum encargo de um ciclo passa do próprio limite; acima disso o dado é descartado. */
  private BigDecimal plausibleCharges(ProviderBill bill, BigDecimal limit) {
    BigDecimal charges =
        decryptBill(bill, "finance_charges_total", bill.getFinanceChargesTotalEnc());
    return limit != null && charges.compareTo(limit) > 0 ? ZERO : charges;
  }

  private static boolean consecutive(ProviderBill current, ProviderBill next) {
    LocalDate currentDate =
        current.getClosingDate() == null ? current.getDueDate() : current.getClosingDate();
    LocalDate nextDate = next.getClosingDate() == null ? next.getDueDate() : next.getClosingDate();
    long days = java.time.temporal.ChronoUnit.DAYS.between(currentDate, nextDate);
    return days > 0 && days <= 45;
  }

  private Map<UUID, ProviderBill> matches(
      List<Invoice> invoices, List<ProviderBill> bills, String cardCurrency) {
    Map<UUID, ProviderBill> result = new HashMap<>();
    if (bills.isEmpty() || invoices.isEmpty()) {
      return result;
    }
    Set<UUID> used = new HashSet<>();
    for (Invoice invoice : invoices) {
      ProviderBill bill = match(invoice, bills, used);
      if (bill == null) {
        continue;
      }
      used.add(bill.getId());
      if (cardCurrency == null || comparable(cardCurrency, bill)) {
        result.put(invoice.getId(), bill);
      }
    }
    return result;
  }

  private ProviderBillView view(Invoice invoice, Attribution attribution, String cardCurrency) {
    ProviderBill bill = attribution.bill();
    InvoiceSettlement settlement = settlement(attribution);
    boolean comparable = comparable(cardCurrency, bill);
    BigDecimal localTotal = decryptInvoice(invoice, "total", invoice.getTotalEnc());
    // O lado Delta da comparação usa as liquidações confirmadas nos registros, após as decisões de
    // identidade; não o Pago consolidado da fatura, que pode ter sido elevado pela Bill oficial.
    BigDecimal localPayments =
        paymentRecognitionService.recognizedTotal(invoice.getUserId(), invoice.getId());
    BigDecimal providerMinimum =
        bill.getMinimumPaymentEnc() == null
            ? null
            : decryptBill(bill, "minimum_payment", bill.getMinimumPaymentEnc());
    BigDecimal totalDifference = null;
    BigDecimal paymentsDifference = null;
    boolean reconciled = false;
    if (comparable) {
      totalDifference = localTotal.subtract(settlement.providerTotal());
      paymentsDifference = localPayments.subtract(settlement.appliedToInvoice());
      reconciled = totalDifference.signum() == 0 && paymentsDifference.signum() == 0;
    }

    return new ProviderBillView(
        bill.getClosingDate(),
        bill.getDueDate(),
        bill.getCurrency(),
        comparable,
        format(settlement.providerTotal()),
        providerMinimum == null ? null : format(providerMinimum),
        format(localPayments),
        format(settlement.appliedToInvoice()),
        format(settlement.financeCharges()),
        comparable && settlement.settled(),
        totalDifference == null ? null : format(totalDifference),
        paymentsDifference == null ? null : format(paymentsDifference),
        reconciled,
        settlement.ignoredPayments(),
        settlement.attribution(),
        true,
        bill.getSyncedAt().atZone(ZONE).toLocalDate(),
        settlement.payments().stream().map(this::paymentView).toList());
  }

  /** Bill sem fatura local: total oficial, sem lado Delta e sem habilitar ações de pagamento. */
  private ProviderBillView orphanView(
      ProviderBill bill, Attribution attribution, String cardCurrency) {
    InvoiceSettlement settlement = settlement(attribution);
    BigDecimal providerMinimum =
        bill.getMinimumPaymentEnc() == null
            ? null
            : decryptBill(bill, "minimum_payment", bill.getMinimumPaymentEnc());
    return new ProviderBillView(
        bill.getClosingDate(),
        bill.getDueDate(),
        bill.getCurrency(),
        comparable(cardCurrency, bill),
        format(settlement.providerTotal()),
        providerMinimum == null ? null : format(providerMinimum),
        format(ZERO),
        format(settlement.appliedToInvoice()),
        format(settlement.financeCharges()),
        settlement.settled(),
        null,
        null,
        false,
        settlement.ignoredPayments(),
        settlement.attribution(),
        false,
        bill.getSyncedAt().atZone(ZONE).toLocalDate(),
        settlement.payments().stream().map(this::paymentView).toList());
  }

  private InvoiceSettlement settlement(Attribution attribution) {
    ProviderBillAttribution.Result result = attribution.result();
    BigDecimal providerTotal =
        decryptBill(attribution.bill(), "total", attribution.bill().getTotalEnc());
    return new InvoiceSettlement(
        providerTotal,
        result.officialPayments(),
        result.appliedToInvoice(),
        result.financeCharges(),
        result.settled(),
        result.state(),
        attribution.payments(),
        result.ignoredPayments());
  }

  private ProviderBill match(Invoice invoice, List<ProviderBill> bills, Set<UUID> used) {
    for (ProviderBill bill : bills) {
      if (used.contains(bill.getId()) || bill.getClosingDate() == null) {
        continue;
      }
      if (bill.getClosingDate().equals(invoice.getClosingDate())) {
        return bill;
      }
    }
    for (ProviderBill bill : bills) {
      if (used.contains(bill.getId()) || bill.getClosingDate() == null) {
        continue;
      }
      if (YearMonth.from(bill.getClosingDate()).equals(YearMonth.from(invoice.getClosingDate()))) {
        return bill;
      }
    }
    for (ProviderBill bill : bills) {
      if (used.contains(bill.getId())) {
        continue;
      }
      if (bill.getDueDate().equals(invoice.getDueDate())) {
        return bill;
      }
    }
    for (ProviderBill bill : bills) {
      if (used.contains(bill.getId())) {
        continue;
      }
      if (YearMonth.from(bill.getDueDate()).equals(YearMonth.from(invoice.getDueDate()))) {
        return bill;
      }
    }
    return null;
  }

  private ProviderBillPaymentView paymentView(ProviderBillPayment payment) {
    return new ProviderBillPaymentView(
        payment.getPaymentDate(),
        format(decryptPayment(payment)),
        payment.getCurrency(),
        payment.getPaymentMode(),
        payment.getValueType());
  }

  private BigDecimal decryptInvoice(Invoice invoice, String column, byte[] value) {
    return encryptedValueReader.readMoney(
        invoice.getUserId(), INVOICE_TABLE, column, invoice.getId(), value);
  }

  private BigDecimal decryptBill(ProviderBill bill, String column, byte[] value) {
    if (value == null) {
      return ZERO;
    }
    return encryptedValueReader.readMoney(
        bill.getUserId(), BILL_TABLE, column, bill.getId(), value);
  }

  private BigDecimal decryptPayment(ProviderBillPayment payment) {
    return encryptedValueReader.readMoney(
        payment.getUserId(), PAYMENT_TABLE, "amount", payment.getId(), payment.getAmountEnc());
  }

  private static String format(BigDecimal value) {
    return Money.plain(value);
  }
}
