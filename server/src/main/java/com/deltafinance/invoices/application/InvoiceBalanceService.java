package com.deltafinance.invoices.application;

import com.deltafinance.accounts.domain.CardProfile;
import com.deltafinance.accounts.domain.CardProfileRepository;
import com.deltafinance.invoices.domain.Invoice;
import com.deltafinance.invoices.domain.InvoiceItem;
import com.deltafinance.invoices.domain.InvoiceItemKind;
import com.deltafinance.invoices.domain.InvoiceItemRepository;
import com.deltafinance.invoices.domain.InvoiceRepository;
import com.deltafinance.invoices.domain.InvoiceStatus;
import com.deltafinance.invoices.domain.ReportingEffect;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.recalculation.RecalculationBatch;
import com.deltafinance.shared.time.Clock;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Recálculo de totais, saldo devedor, crédito acumulado e status das faturas.
 *
 * <p>Itens espelho compõem o total uma única vez. {@code EXPENSE_DECREASE} sem transação reduz no
 * máximo o total corrente da fatura; o excedente vira crédito para faturas futuras. O crédito
 * acumulado é aplicado à primeira fatura não paga em ordem de vencimento, nunca reabrindo faturas
 * pagas. Pagamentos não criam despesas. A evidência oficial de pagamento da Bill seguinte é
 * combinada com os pagamentos locais pela maior evidência, sem duplicar o mesmo evento.
 */
@Service
public class InvoiceBalanceService {

  private static final String INVOICE_TABLE = "invoice";
  private static final String CARD_TABLE = "card_profile";
  private static final BigDecimal ZERO = Money.scaled(BigDecimal.ZERO);
  private static final BigDecimal CENT_TOLERANCE = new BigDecimal("0.05");

  private final InvoiceRepository invoiceRepository;
  private final InvoiceItemRepository itemRepository;
  private final InvoicePaymentRecognitionService paymentRecognitionService;
  private final CardProfileRepository cardProfileRepository;
  private final ProviderBillService providerBillService;
  private final CryptoService cryptoService;
  private final EncryptedValueReader encryptedValueReader;
  private final Clock clock;
  private final CardHistoryCoverage historyCoverage;

  public InvoiceBalanceService(
      InvoiceRepository invoiceRepository,
      InvoiceItemRepository itemRepository,
      InvoicePaymentRecognitionService paymentRecognitionService,
      CardProfileRepository cardProfileRepository,
      ProviderBillService providerBillService,
      CryptoService cryptoService,
      EncryptedValueReader encryptedValueReader,
      Clock clock,
      CardHistoryCoverage historyCoverage) {
    this.historyCoverage = historyCoverage;
    this.invoiceRepository = invoiceRepository;
    this.itemRepository = itemRepository;
    this.paymentRecognitionService = paymentRecognitionService;
    this.cardProfileRepository = cardProfileRepository;
    this.providerBillService = providerBillService;
    this.cryptoService = cryptoService;
    this.encryptedValueReader = encryptedValueReader;
    this.clock = clock;
  }

  @Transactional
  public void recalculateCard(UUID userId, UUID cardAccountId) {
    if (RecalculationBatch.isActive()) {
      RecalculationBatch.markDirty(cardAccountId);
      return;
    }
    CardProfile profile =
        cardProfileRepository.findByAccountIdAndUserId(cardAccountId, userId).orElse(null);
    if (profile == null) {
      return;
    }
    List<Invoice> invoices =
        invoiceRepository.findByUserIdAndCardAccountIdOrderByCycleStartDesc(userId, cardAccountId);
    // O crédito é consumido pela ordem de vencimento, com desempate estável pelo ciclo e pelo ID.
    invoices.sort(
        java.util.Comparator.comparing(Invoice::getDueDate)
            .thenComparing(Invoice::getCycleStart)
            .thenComparing(Invoice::getId));
    BigDecimal creditPool = ZERO;
    LocalDate today = clock.today();
    LocalDate historyStart = historyCoverage.start(userId, cardAccountId).orElse(null);
    Map<UUID, ProviderBillService.InvoiceSettlement> settlements =
        providerBillService.settlementsByInvoice(userId, cardAccountId, invoices);

    for (Invoice invoice : invoices) {
      List<InvoiceItem> items =
          itemRepository.findByUserIdAndInvoiceIdAndRemovedAtIsNullOrderByOccurredOnAscCreatedAtAsc(
              userId, invoice.getId());
      Totals totals = totals(items);
      BigDecimal localPayments = paymentsTotal(userId, invoice.getId());
      ProviderBillService.InvoiceSettlement settlement = settlements.get(invoice.getId());
      BigDecimal officialApplied =
          settlement == null ? ZERO : settlement.appliedToInvoice().min(totals.total()).max(ZERO);
      // Pagamentos locais e evidência oficial podem descrever o mesmo evento; usa-se a maior
      // evidência em vez de somar as duas e duplicar o valor.
      BigDecimal payments = localPayments.max(officialApplied);
      BigDecimal providerTotal = settlement == null ? null : settlement.providerTotal();
      // O provedor pode confirmar um total maior que o local (compras ausentes). O excedente de
      // pagamento só vira crédito sobre a maior obrigação conhecida, nunca sobre dados parciais.
      BigDecimal effectiveTotal = effectiveTotal(totals.total(), providerTotal);
      InvoiceStatus status;

      CreditStep credit =
          applyCredit(
              invoice,
              totals,
              payments,
              effectiveTotal,
              creditPool,
              incompleteCycle(invoice, historyStart));
      creditPool = credit.creditPool();
      BigDecimal applied = credit.applied();
      if (invoice.getStatus() == InvoiceStatus.PAID) {
        // Fatura paga não é reaberta, mas o crédito aplicado é normalizado para manter
        // total = pagamentos + crédito aplicado. Isso corrige históricos em que o crédito
        // ficou menor que o total e o saldo devedor era forçado a zero.
        status = InvoiceStatus.PAID;
      } else {
        BigDecimal outstanding = totals.total().subtract(applied).subtract(payments).max(ZERO);
        status = statusFor(invoice, totals.total(), payments, outstanding, today);
      }
      BigDecimal outstanding =
          status == InvoiceStatus.PAID
              ? ZERO
              : totals.total().subtract(applied).subtract(payments).max(ZERO);
      invoice.applyTotals(
          status,
          encrypt(invoice, "total", totals.total()),
          encrypt(invoice, "payments_total", payments),
          encrypt(invoice, "outstanding", outstanding),
          encrypt(invoice, "applied_credit", applied));
      invoiceRepository.save(invoice);
    }

    profile.updateCreditBalance(
        cryptoService.encrypt(
            Money.plain(creditPool),
            new CryptoContext(userId, CARD_TABLE, "credit_balance", profile.getId())));
    cardProfileRepository.save(profile);
  }

  /**
   * Crédito disponível imediatamente antes da fatura alvo, seguindo a mesma ordem de vencimento e o
   * mesmo consumo de crédito do recálculo. Usado para autorizar uma decisão de identidade em fatura
   * paga sem persistir o vínculo antes de conhecer a cobertura real.
   */
  public BigDecimal availableCreditBefore(UUID userId, UUID cardAccountId, UUID targetInvoiceId) {
    List<Invoice> invoices =
        invoiceRepository.findByUserIdAndCardAccountIdOrderByCycleStartDesc(userId, cardAccountId);
    invoices.sort(
        java.util.Comparator.comparing(Invoice::getDueDate)
            .thenComparing(Invoice::getCycleStart)
            .thenComparing(Invoice::getId));
    Map<UUID, ProviderBillService.InvoiceSettlement> settlements =
        providerBillService.settlementsByInvoice(userId, cardAccountId, invoices);
    BigDecimal creditPool = ZERO;
    LocalDate historyStart = historyCoverage.start(userId, cardAccountId).orElse(null);

    for (Invoice invoice : invoices) {
      if (invoice.getId().equals(targetInvoiceId)) {
        return creditPool.max(ZERO);
      }
      List<InvoiceItem> items =
          itemRepository.findByUserIdAndInvoiceIdAndRemovedAtIsNullOrderByOccurredOnAscCreatedAtAsc(
              userId, invoice.getId());
      Totals totals = totals(items);
      BigDecimal localPayments = paymentRecognitionService.recognizedTotal(userId, invoice.getId());
      ProviderBillService.InvoiceSettlement settlement = settlements.get(invoice.getId());
      BigDecimal officialApplied =
          settlement == null ? ZERO : settlement.appliedToInvoice().min(totals.total()).max(ZERO);
      BigDecimal payments = localPayments.max(officialApplied);
      BigDecimal providerTotal = settlement == null ? null : settlement.providerTotal();
      BigDecimal effectiveTotal = effectiveTotal(totals.total(), providerTotal);
      // Mesmo passo do recálculo: o crédito consumido por esta fatura sai do pool antes de chegar
      // à fatura alvo, sem confiar no valor de crédito aplicado persistido.
      creditPool =
          applyCredit(
                  invoice,
                  totals,
                  payments,
                  effectiveTotal,
                  creditPool,
                  incompleteCycle(invoice, historyStart))
              .creditPool();
    }
    return creditPool.max(ZERO);
  }

  private static boolean incompleteCycle(Invoice invoice, LocalDate historyStart) {
    return historyStart != null && invoice.getCycleStart().isBefore(historyStart);
  }

  /** Diferença de arredondamento prevalece o total oficial; senão, a maior obrigação conhecida. */
  private static BigDecimal effectiveTotal(BigDecimal local, BigDecimal provider) {
    if (provider == null) {
      return local;
    }
    return local.subtract(provider).abs().compareTo(CENT_TOLERANCE) <= 0
        ? provider
        : local.max(provider);
  }

  /**
   * Passo único de apuração de crédito por ciclo, compartilhado pelo recálculo e pela leitura de
   * crédito disponível. Fatura paga normaliza o crédito aplicado por total menos pagamentos; fatura
   * aberta consome o pool até o total. O excedente de redução e de pagamento volta ao pool, salvo o
   * de pagamento em ciclo anterior ao histórico importado: faltam compras, não sobra dinheiro.
   */
  private CreditStep applyCredit(
      Invoice invoice,
      Totals totals,
      BigDecimal payments,
      BigDecimal effectiveTotal,
      BigDecimal creditPool,
      boolean incompleteCycle) {
    BigDecimal applied =
        invoice.getStatus() == InvoiceStatus.PAID
            ? totals.total().subtract(payments).max(ZERO).min(totals.total())
            : creditPool.min(totals.total()).max(ZERO);
    // Só o que saiu do pool conta na sobra de pagamento: o ajuste de arredondamento da fatura
    // paga não é crédito e, contado de novo, viraria um centavo para o ciclo seguinte.
    BigDecimal consumed = applied.min(creditPool).max(ZERO);
    BigDecimal nextPool = creditPool.subtract(consumed).add(totals.overflow());
    if (!incompleteCycle) {
      nextPool = nextPool.add(excessPayment(effectiveTotal, consumed, payments));
    }
    return new CreditStep(applied, nextPool);
  }

  /**
   * Saldo ainda sem pagamento registrado, calculado na hora: durante a sincronização os totais
   * gravados atrasam. Fatura dada como paga só pela evidência do banco continua aceitando o
   * pagamento que a quitou; a coberta por crédito, não.
   */
  boolean hasOutstanding(UUID userId, Invoice invoice) {
    BigDecimal covered =
        invoice.getStatus() == InvoiceStatus.PAID
            ? decryptInvoice(invoice, "applied_credit")
            : ZERO;
    List<InvoiceItem> items =
        itemRepository.findByUserIdAndInvoiceIdAndRemovedAtIsNullOrderByOccurredOnAscCreatedAtAsc(
            userId, invoice.getId());
    BigDecimal open =
        totals(items).total().subtract(covered).subtract(paymentsTotal(userId, invoice.getId()));
    return open.compareTo(CENT_TOLERANCE) > 0;
  }

  @Transactional
  public void recalculateInvoice(UUID userId, UUID invoiceId) {
    Invoice invoice =
        invoiceRepository.findByIdAndUserId(invoiceId, userId).orElseThrow(NotFoundException::new);
    recalculateCard(userId, invoice.getCardAccountId());
  }

  private Totals totals(List<InvoiceItem> items) {
    BigDecimal running = ZERO;
    BigDecimal overflow = ZERO;
    for (InvoiceItem item : items) {
      BigDecimal amount = decryptItem(item);
      boolean mirror = item.getTransactionId() != null;
      if (mirror) {
        if (item.getKind() == InvoiceItemKind.PURCHASE
            || item.getKind() == InvoiceItemKind.INSTALLMENT) {
          running = running.add(amount);
        } else if (item.getKind() == InvoiceItemKind.CREDIT
            || item.getKind() == InvoiceItemKind.REFUND) {
          BigDecimal applied = amount.min(running);
          running = running.subtract(applied);
          overflow = overflow.add(amount.subtract(applied));
        } else {
          running = running.add(amount);
        }
        continue;
      }
      if (item.getReportingEffect() == ReportingEffect.EXPENSE_INCREASE) {
        running = running.add(amount);
      } else if (item.getReportingEffect() == ReportingEffect.EXPENSE_DECREASE) {
        BigDecimal applied = amount.min(running);
        running = running.subtract(applied);
        overflow = overflow.add(amount.subtract(applied));
      }
    }
    return new Totals(Money.scaled(running), Money.scaled(overflow));
  }

  /**
   * Excedente de pagamento que deve virar crédito para faturas futuras.
   *
   * <p>Limitado a faturas com obrigação conhecida maior que zero: faturas históricas sem compras
   * locais (total zero) normalmente indicam lacuna do conector, não crédito real.
   */
  private static BigDecimal excessPayment(
      BigDecimal total, BigDecimal applied, BigDecimal payments) {
    if (total.signum() <= 0) {
      return ZERO;
    }
    BigDecimal obligation = total.subtract(applied).max(ZERO);
    return payments.subtract(obligation).max(ZERO);
  }

  private BigDecimal paymentsTotal(UUID userId, UUID invoiceId) {
    // A decisão de identidade do par manual/importado entra aqui: as duas evidências permanecem,
    // mas apenas uma liquidação é reconhecida quando o titular confirma que são o mesmo pagamento.
    return paymentRecognitionService.recognizedTotal(userId, invoiceId);
  }

  private InvoiceStatus statusFor(
      Invoice invoice,
      BigDecimal total,
      BigDecimal payments,
      BigDecimal outstanding,
      LocalDate today) {
    if (total.signum() <= 0) {
      return today.isAfter(invoice.getClosingDate()) ? InvoiceStatus.CLOSED : InvoiceStatus.OPEN;
    }
    if (outstanding.signum() == 0
        || (payments.signum() > 0 && outstanding.compareTo(CENT_TOLERANCE) <= 0)) {
      return InvoiceStatus.PAID;
    }
    if (invoice.getDueDate().isBefore(today)) {
      // Atraso prevalece sobre pagamento parcial: a dívida restante já venceu.
      return InvoiceStatus.OVERDUE;
    }
    if (payments.signum() > 0) {
      return InvoiceStatus.PARTIALLY_PAID;
    }
    if (today.isAfter(invoice.getClosingDate())) {
      return InvoiceStatus.CLOSED;
    }
    return InvoiceStatus.OPEN;
  }

  private BigDecimal decryptInvoice(Invoice invoice, String column, byte[] value) {
    return encryptedValueReader.readMoney(
        invoice.getUserId(), INVOICE_TABLE, column, invoice.getId(), value);
  }

  private BigDecimal decryptInvoice(Invoice invoice, String column) {
    return switch (column) {
      case "applied_credit" -> decryptInvoice(invoice, column, invoice.getAppliedCreditEnc());
      default -> throw new IllegalArgumentException("coluna inválida: " + column);
    };
  }

  private byte[] encrypt(Invoice invoice, String column, BigDecimal value) {
    return cryptoService.encrypt(
        Money.plain(value),
        new CryptoContext(invoice.getUserId(), INVOICE_TABLE, column, invoice.getId()));
  }

  private BigDecimal decryptItem(InvoiceItem item) {
    return encryptedValueReader.readMoney(
        item.getUserId(), "invoice_item", "amount", item.getId(), item.getAmountEnc());
  }

  private record Totals(BigDecimal total, BigDecimal overflow) {}

  private record CreditStep(BigDecimal applied, BigDecimal creditPool) {}
}
