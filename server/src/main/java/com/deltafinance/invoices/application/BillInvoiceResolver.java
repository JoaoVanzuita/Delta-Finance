package com.deltafinance.invoices.application;

import com.deltafinance.accounts.domain.CardProfile;
import com.deltafinance.accounts.domain.CardProfileRepository;
import com.deltafinance.invoices.domain.Invoice;
import com.deltafinance.invoices.domain.InvoiceRepository;
import com.deltafinance.invoices.domain.InvoiceSource;
import com.deltafinance.invoices.domain.InvoiceStatus;
import com.deltafinance.invoices.domain.ProviderBill;
import com.deltafinance.invoices.domain.ProviderBillRepository;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.time.BankingCalendar;
import com.deltafinance.transactions.domain.Transaction;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Resolve a fatura de uma transação a partir das Bills do banco (ADR-0027).
 *
 * <p>No cartão cuja conexão entrega Bills, a fatura do vencimento é a Bill: a compra se vincula
 * pelo mês informado pelo provedor ou, sem ele, pela janela de fechamento da Bill. Nenhum ciclo é
 * inferido pelo dia de fechamento do perfil. Sem Bill aplicável (cartão manual, conexão sem Bills,
 * data fora das janelas), devolve vazio e o ciclo local segue como antes.
 */
@Component
class BillInvoiceResolver {

  private static final String INVOICE_TABLE = "invoice";

  /** Distância máxima entre a data e o fechamento da Bill para a data pertencer à janela dela. */
  private static final int MAX_WINDOW_DAYS = 45;

  /** Fechamento presumido quando o banco não informa: vencimento menos esta margem. */
  private static final int DEFAULT_CLOSING_MARGIN_DAYS = 10;

  private final ProviderBillRepository billRepository;
  private final InvoiceRepository invoiceRepository;
  private final CryptoService cryptoService;
  private final CardProfileRepository cardProfileRepository;

  BillInvoiceResolver(
      ProviderBillRepository billRepository,
      InvoiceRepository invoiceRepository,
      CryptoService cryptoService,
      CardProfileRepository cardProfileRepository) {
    this.cardProfileRepository = cardProfileRepository;
    this.billRepository = billRepository;
    this.invoiceRepository = invoiceRepository;
    this.cryptoService = cryptoService;
  }

  /** Fechamento efetivo da Bill (o informado ou o presumido). */
  static LocalDate closingOf(ProviderBill bill) {
    return bill.getClosingDate() != null
        ? bill.getClosingDate()
        : bill.getDueDate().minusDays(DEFAULT_CLOSING_MARGIN_DAYS);
  }

  /** O cartão tem ao menos uma Bill oficial na moeda informada. */
  boolean deliversBills(UUID userId, UUID cardAccountId, String currency) {
    return !bills(userId, cardAccountId, currency).isEmpty();
  }

  /**
   * Fatura da Bill aplicável à transação, ou vazio quando o ciclo local deve decidir. Faturas pagas
   * não são reescritas por compras: o chamador cai no ciclo aberto seguinte. Para pagamentos a
   * fatura é devolvida mesmo paga, e o chamador decide se ela ainda espera o registro.
   */
  Optional<Invoice> invoiceFor(
      UUID userId, UUID cardAccountId, Transaction transaction, boolean cardPayment) {
    List<ProviderBill> bills = bills(userId, cardAccountId, transaction.getCurrency());
    if (bills.isEmpty()) {
      return Optional.empty();
    }
    ProviderBill target = target(bills, transaction, cardPayment);
    if (target == null) {
      return Optional.empty();
    }
    // Com fechamento adiado, uma data até o fechamento anterior é do ciclo inferido, não desta
    // Bill.
    if (!cardPayment
        && transaction.getProviderBillMonth() == null
        && shiftedClosingDay(userId, cardAccountId) != null
        && !transaction
            .getPostedOn()
            .isAfter(previousClosing(userId, cardAccountId, bills, target, closingOf(target)))) {
      return Optional.empty();
    }
    Invoice invoice = invoiceForBill(userId, cardAccountId, target, bills);
    return !cardPayment && invoice.getStatus() == InvoiceStatus.PAID
        ? Optional.empty()
        : Optional.of(invoice);
  }

  private ProviderBill target(List<ProviderBill> bills, Transaction transaction, boolean payment) {
    LocalDate billMonth = transaction.getProviderBillMonth();
    if (billMonth != null) {
      YearMonth month = YearMonth.from(billMonth);
      if (payment) {
        month = month.minusMonths(1);
      }
      for (ProviderBill bill : bills) {
        if (YearMonth.from(closingOf(bill)).equals(month)) {
          return bill;
        }
      }
      // O provedor apontou um mês sem Bill (histórico anterior ou ciclo ainda sem Bill).
      return null;
    }
    LocalDate postedOn = transaction.getPostedOn();
    if (payment) {
      // O pagamento quita a Bill imediatamente anterior ao ciclo em que foi feito.
      ProviderBill previous = null;
      for (ProviderBill bill : bills) {
        if (closingOf(bill).isBefore(postedOn)) {
          previous = bill;
        }
      }
      return previous != null
              && ChronoUnit.DAYS.between(closingOf(previous), postedOn) <= MAX_WINDOW_DAYS
          ? previous
          : null;
    }
    for (ProviderBill bill : bills) {
      LocalDate closing = closingOf(bill);
      if (!closing.isBefore(postedOn)) {
        return ChronoUnit.DAYS.between(postedOn, closing) <= MAX_WINDOW_DAYS ? bill : null;
      }
    }
    return null;
  }

  /** A única fatura do vencimento da Bill; criada com as datas da Bill quando falta. */
  Invoice invoiceForBill(
      UUID userId, UUID cardAccountId, ProviderBill bill, List<ProviderBill> bills) {
    List<Invoice> sameDue =
        invoiceRepository.findByUserIdAndCardAccountIdAndDueDateOrderByCycleStartAscIdAsc(
            userId, cardAccountId, bill.getDueDate());
    LocalDate closing = closingOf(bill);
    for (Invoice invoice : sameDue) {
      if (closing.equals(invoice.getClosingDate())) {
        return invoice;
      }
    }
    if (!sameDue.isEmpty()) {
      return sameDue.getFirst();
    }
    LocalDate cycleStart = previousClosing(userId, cardAccountId, bills, bill, closing).plusDays(1);
    Optional<Invoice> sameStart =
        invoiceRepository.findByUserIdAndCardAccountIdAndCycleStart(
            userId, cardAccountId, cycleStart);
    if (sameStart.isPresent()) {
      return sameStart.get();
    }
    UUID id = UUID.randomUUID();
    Invoice invoice =
        new Invoice(
            id,
            userId,
            cardAccountId,
            cycleStart,
            closing,
            closing,
            bill.getDueDate(),
            InvoiceSource.LOCAL,
            encrypt(userId, id, "total", "0.00"));
    invoice.applyTotals(
        InvoiceStatus.OPEN,
        encrypt(userId, id, "total", "0.00"),
        encrypt(userId, id, "payments_total", "0.00"),
        encrypt(userId, id, "outstanding", "0.00"),
        encrypt(userId, id, "applied_credit", "0.00"));
    return invoiceRepository.save(invoice);
  }

  /** Dia nominal de fechamento quando o cartão o adia para dia útil; senão {@code null}. */
  private Integer shiftedClosingDay(UUID userId, UUID cardAccountId) {
    return cardProfileRepository
        .findByAccountIdAndUserId(cardAccountId, userId)
        .filter(CardProfile::isClosingShiftsToBusinessDay)
        .map(CardProfile::getClosingDay)
        .orElse(null);
  }

  private LocalDate previousClosing(
      UUID userId,
      UUID cardAccountId,
      List<ProviderBill> bills,
      ProviderBill bill,
      LocalDate closing) {
    LocalDate previous = null;
    for (ProviderBill candidate : bills) {
      if (candidate.getId().equals(bill.getId())) {
        break;
      }
      previous = closingOf(candidate);
    }
    if (previous != null && ChronoUnit.DAYS.between(previous, closing) <= MAX_WINDOW_DAYS) {
      return previous;
    }
    Integer day = shiftedClosingDay(userId, cardAccountId);
    if (day == null) {
      return closing.minusMonths(1);
    }
    YearMonth month = YearMonth.from(closing).minusMonths(1);
    return BankingCalendar.nextBusinessDay(month.atDay(Math.min(day, month.lengthOfMonth())));
  }

  private List<ProviderBill> bills(UUID userId, UUID cardAccountId, String currency) {
    return billRepository
        .findByUserIdAndCardAccountIdOrderByDueDateDesc(userId, cardAccountId)
        .stream()
        .filter(bill -> currency != null && currency.equalsIgnoreCase(bill.getCurrency()))
        .sorted(
            Comparator.comparing(BillInvoiceResolver::closingOf)
                .thenComparing(ProviderBill::getDueDate)
                .thenComparing(ProviderBill::getId))
        .toList();
  }

  private byte[] encrypt(UUID userId, UUID invoiceId, String column, String value) {
    return cryptoService.encrypt(
        value, new CryptoContext(userId, INVOICE_TABLE, column, invoiceId));
  }
}
