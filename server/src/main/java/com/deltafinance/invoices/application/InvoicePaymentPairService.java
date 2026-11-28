package com.deltafinance.invoices.application;

import com.deltafinance.invoices.api.InvoicePaymentPairDecisionRequest;
import com.deltafinance.invoices.domain.Invoice;
import com.deltafinance.invoices.domain.InvoicePayment;
import com.deltafinance.invoices.domain.InvoicePaymentPairDecision;
import com.deltafinance.invoices.domain.InvoicePaymentPairDecisionEntity;
import com.deltafinance.invoices.domain.InvoicePaymentPairDecisionRepository;
import com.deltafinance.invoices.domain.InvoicePaymentRepository;
import com.deltafinance.invoices.domain.InvoicePaymentSource;
import com.deltafinance.invoices.domain.InvoicePaymentStatus;
import com.deltafinance.invoices.domain.InvoiceRepository;
import com.deltafinance.invoices.domain.InvoiceStatus;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.ConflictException;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.time.Clock;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Decisão do titular sobre um par manual/importado de mesmo valor e data.
 *
 * <p>A sinalização nunca altera totais. Confirmar a identidade conserva as duas evidências e reduz
 * o reconhecimento econômico a uma liquidação; manter separados preserva as duas. Em fatura paga, a
 * confirmação exige cobertura pelos pagamentos reconhecidos, crédito comprovado de ciclos
 * anteriores ou evidência oficial da Bill. Sem cobertura, a decisão inteira é rejeitada e o par
 * permanece para revisão.
 */
@Service
public class InvoicePaymentPairService {

  private static final String DECISION_TABLE = "invoice_payment_pair_decision";
  private static final String INVOICE_TABLE = "invoice";
  private static final BigDecimal ZERO = BigDecimal.ZERO;

  private final InvoiceRepository invoiceRepository;
  private final InvoicePaymentRepository paymentRepository;
  private final InvoicePaymentPairDecisionRepository decisionRepository;
  private final InvoicePaymentRecognitionService recognitionService;
  private final ProviderBillService providerBillService;
  private final InvoiceBalanceService balanceService;
  private final CryptoService cryptoService;
  private final EncryptedValueReader encryptedValueReader;
  private final Clock clock;

  public InvoicePaymentPairService(
      InvoiceRepository invoiceRepository,
      InvoicePaymentRepository paymentRepository,
      InvoicePaymentPairDecisionRepository decisionRepository,
      InvoicePaymentRecognitionService recognitionService,
      ProviderBillService providerBillService,
      InvoiceBalanceService balanceService,
      CryptoService cryptoService,
      EncryptedValueReader encryptedValueReader,
      Clock clock) {
    this.invoiceRepository = invoiceRepository;
    this.paymentRepository = paymentRepository;
    this.decisionRepository = decisionRepository;
    this.recognitionService = recognitionService;
    this.providerBillService = providerBillService;
    this.balanceService = balanceService;
    this.cryptoService = cryptoService;
    this.encryptedValueReader = encryptedValueReader;
    this.clock = clock;
  }

  /** Pares possíveis ainda não decididos e decisões já persistidas, inclusive invalidadas. */
  public List<InvoicePaymentPairView> pairs(UUID userId, UUID invoiceId) {
    Invoice invoice =
        invoiceRepository.findByIdAndUserId(invoiceId, userId).orElseThrow(NotFoundException::new);
    List<InvoicePayment> payments = recognitionService.confirmed(userId, invoiceId);
    List<InvoicePaymentPairDecisionEntity> decisions =
        decisionRepository.findByUserIdAndInvoiceIdOrderByDecidedAtAscIdAsc(userId, invoiceId);
    Set<UUID> decided = new HashSet<>();
    for (InvoicePaymentPairDecisionEntity decision : decisions) {
      if (decision.isActive()) {
        decided.add(decision.getManualPaymentId());
        decided.add(decision.getImportedPaymentId());
      }
    }

    List<InvoicePaymentPairView> result = new ArrayList<>();
    for (InvoicePaymentPairDecisionEntity decision : decisions) {
      InvoicePayment manual = payment(decision.getManualPaymentId(), userId);
      result.add(
          new InvoicePaymentPairView(
              decision.getId(),
              decision.getManualPaymentId(),
              decision.getImportedPaymentId(),
              Money.plain(recognitionService.amount(manual)),
              manual.getPaidOn(),
              decision.getDecision().name(),
              decision.getDecidedAt(),
              decision.getInvalidatedAt()));
    }

    List<InvoicePayment> manuals =
        new ArrayList<>(
            payments.stream()
                .filter(payment -> payment.getSource() == InvoicePaymentSource.MANUAL)
                .toList());
    List<InvoicePayment> imported =
        new ArrayList<>(
            payments.stream()
                .filter(payment -> payment.getSource() == InvoicePaymentSource.IMPORTED)
                .toList());
    manuals.sort(Comparator.comparing(InvoicePayment::getPaidOn));
    imported.sort(Comparator.comparing(InvoicePayment::getPaidOn));
    for (InvoicePayment manual : manuals) {
      if (decided.contains(manual.getId())) {
        continue;
      }
      for (InvoicePayment candidate : imported) {
        if (decided.contains(candidate.getId())) {
          continue;
        }
        if (!manual.getPaidOn().equals(candidate.getPaidOn())) {
          continue;
        }
        BigDecimal manualAmount = recognitionService.amount(manual);
        BigDecimal importedAmount = recognitionService.amount(candidate);
        if (manualAmount.compareTo(importedAmount) != 0) {
          continue;
        }
        result.add(
            new InvoicePaymentPairView(
                null,
                manual.getId(),
                candidate.getId(),
                Money.plain(manualAmount),
                manual.getPaidOn(),
                "POSSIBLE",
                null,
                null));
      }
    }
    return List.copyOf(result);
  }

  /**
   * Persiste a decisão e recalcula o cartão na mesma transação. Reenviar a mesma decisão é
   * idempotente; uma decisão conflitante ou sem cobertura em fatura paga é rejeitada por inteiro.
   */
  @Transactional
  public void decide(UUID userId, UUID invoiceId, InvoicePaymentPairDecisionRequest request) {
    Invoice invoice =
        invoiceRepository.findByIdAndUserId(invoiceId, userId).orElseThrow(NotFoundException::new);
    InvoicePayment manual = payment(request.manualPaymentId(), userId);
    InvoicePayment imported = payment(request.importedPaymentId(), userId);
    if (!manual.getInvoiceId().equals(invoiceId) || !imported.getInvoiceId().equals(invoiceId)) {
      throw new NotFoundException();
    }
    if (manual.getSource() != InvoicePaymentSource.MANUAL
        || imported.getSource() != InvoicePaymentSource.IMPORTED) {
      throw new ValidationException(
          "payments", "Selecione um pagamento manual e um pagamento importado.");
    }
    if (manual.getStatus() != InvoicePaymentStatus.CONFIRMED
        || imported.getStatus() != InvoicePaymentStatus.CONFIRMED) {
      throw new ConflictException(
          "PAYMENT_PAIR_NOT_CONFIRMED", "Os dois registros precisam estar confirmados.");
    }
    BigDecimal manualAmount = recognitionService.amount(manual);
    BigDecimal importedAmount = recognitionService.amount(imported);
    if (!manual.getPaidOn().equals(imported.getPaidOn())
        || manualAmount.compareTo(importedAmount) != 0) {
      throw new ValidationException(
          "payments", "Os dois registros precisam ter o mesmo valor e a mesma data.");
    }
    InvoicePaymentPairDecision decision = parseDecision(request.decision());

    InvoicePaymentPairDecisionEntity existing =
        decisionRepository
            .findByUserIdAndInvoiceIdAndManualPaymentIdAndImportedPaymentIdAndInvalidatedAtIsNull(
                userId, invoiceId, manual.getId(), imported.getId())
            .orElse(null);
    if (existing != null) {
      if (existing.getDecision() == decision) {
        return;
      }
      throw new ConflictException(
          "PAYMENT_PAIR_ALREADY_DECIDED",
          "Este par já possui uma decisão diferente. Reveja a decisão existente.");
    }
    if (!decisionRepository.findActiveByPayment(userId, manual.getId()).isEmpty()
        || !decisionRepository.findActiveByPayment(userId, imported.getId()).isEmpty()) {
      throw new ConflictException(
          "PAYMENT_ALREADY_IN_PAIR", "Um dos pagamentos já participa de outro par decidido.");
    }

    if (decision == InvoicePaymentPairDecision.SAME_PAYMENT
        && invoice.getStatus() == InvoiceStatus.PAID) {
      assertPaidCoverage(userId, invoice, imported.getId());
    }

    UUID id = UUID.randomUUID();
    byte[] reasonEnc =
        request.reason() == null || request.reason().isBlank()
            ? null
            : cryptoService.encrypt(
                request.reason().trim(), new CryptoContext(userId, DECISION_TABLE, "reason", id));
    try {
      decisionRepository.saveAndFlush(
          new InvoicePaymentPairDecisionEntity(
              id,
              userId,
              invoiceId,
              manual.getId(),
              imported.getId(),
              decision,
              reasonEnc,
              clock.now()));
    } catch (DataIntegrityViolationException collision) {
      // Corrida entre duas confirmações: os índices ativos de V029 mantêm um único par/pagamento.
      throw new ConflictException(
          "PAYMENT_ALREADY_IN_PAIR",
          "Um dos pagamentos passou a participar de outro par decidido. Revise o estado atual.");
    }
    balanceService.recalculateCard(userId, invoice.getCardAccountId());
  }

  /**
   * Invalida decisões ativas de um pagamento cuja origem mudou de valor, data ou fatura. A decisão
   * permanece no histórico e o par volta a ser sinalizado para revisão.
   */
  @Transactional
  public void invalidateForPaymentChanged(UUID userId, UUID paymentId) {
    List<InvoicePaymentPairDecisionEntity> decisions =
        decisionRepository.findActiveByPayment(userId, paymentId);
    if (decisions.isEmpty()) {
      return;
    }
    for (InvoicePaymentPairDecisionEntity decision : decisions) {
      decision.invalidate(clock.now());
      decisionRepository.save(decision);
    }
  }

  private void assertPaidCoverage(UUID userId, Invoice invoice, UUID excludedPaymentId) {
    BigDecimal total =
        encryptedValueReader.readMoneyOrZero(
            invoice.getUserId(), INVOICE_TABLE, "total", invoice.getId(), invoice.getTotalEnc());
    BigDecimal local =
        recognitionService.recognizedTotalExcluding(
            userId, invoice.getId(), Set.of(excludedPaymentId));
    BigDecimal availableCredit =
        balanceService.availableCreditBefore(userId, invoice.getCardAccountId(), invoice.getId());
    List<Invoice> invoices =
        invoiceRepository.findByUserIdAndCardAccountIdOrderByCycleStartDesc(
            userId, invoice.getCardAccountId());
    ProviderBillService.InvoiceSettlement settlement =
        providerBillService
            .settlementsByInvoice(userId, invoice.getCardAccountId(), invoices)
            .get(invoice.getId());
    BigDecimal official = settlement == null ? ZERO : settlement.appliedToInvoice();
    BigDecimal coverage = local.max(official).add(availableCredit);
    if (coverage.compareTo(total) < 0) {
      throw new ConflictException(
          "PAYMENT_PAIR_COVERAGE_INSUFFICIENT",
          "A confirmação retiraria a cobertura da fatura paga. O par permanece para revisão.");
    }
  }

  private InvoicePayment payment(UUID id, UUID userId) {
    return paymentRepository.findByIdAndUserId(id, userId).orElseThrow(NotFoundException::new);
  }

  private static InvoicePaymentPairDecision parseDecision(String value) {
    try {
      return InvoicePaymentPairDecision.valueOf(value.trim());
    } catch (RuntimeException exception) {
      throw new ValidationException(
          "decision", "Decisão inválida. Use SAME_PAYMENT ou DISTINCT_PAYMENTS.");
    }
  }
}
