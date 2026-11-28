package com.deltafinance.invoices.application;

import com.deltafinance.invoices.domain.InvoicePayment;
import com.deltafinance.invoices.domain.InvoicePaymentPairDecision;
import com.deltafinance.invoices.domain.InvoicePaymentPairDecisionEntity;
import com.deltafinance.invoices.domain.InvoicePaymentPairDecisionRepository;
import com.deltafinance.invoices.domain.InvoicePaymentRepository;
import com.deltafinance.invoices.domain.InvoicePaymentStatus;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Reconhecimento econômico dos pagamentos de uma fatura.
 *
 * <p>Um par confirmado como a mesma liquidação mantém as duas evidências, mas apenas o registro
 * manual entra no total reconhecido. As demais liquidações continuam somando. A leitura é sempre
 * escopada pelo titular.
 */
@Service
public class InvoicePaymentRecognitionService {

  private static final BigDecimal ZERO = BigDecimal.ZERO;
  private static final String PAYMENT_TABLE = "invoice_payment";

  private final InvoicePaymentRepository paymentRepository;
  private final InvoicePaymentPairDecisionRepository decisionRepository;
  private final EncryptedValueReader encryptedValueReader;

  public InvoicePaymentRecognitionService(
      InvoicePaymentRepository paymentRepository,
      InvoicePaymentPairDecisionRepository decisionRepository,
      EncryptedValueReader encryptedValueReader) {
    this.paymentRepository = paymentRepository;
    this.decisionRepository = decisionRepository;
    this.encryptedValueReader = encryptedValueReader;
  }

  public List<InvoicePayment> confirmed(UUID userId, UUID invoiceId) {
    return paymentRepository
        .findByUserIdAndInvoiceIdOrderByPaidOnAscCreatedAtAsc(userId, invoiceId)
        .stream()
        .filter(payment -> payment.getStatus() == InvoicePaymentStatus.CONFIRMED)
        .toList();
  }

  public BigDecimal amount(InvoicePayment payment) {
    return encryptedValueReader.readMoney(
        payment.getUserId(), PAYMENT_TABLE, "amount", payment.getId(), payment.getAmountEnc());
  }

  /** IDs de pagamentos importados que representam a mesma liquidação de um registro manual. */
  public Set<UUID> samePaymentExcludedIds(UUID userId, UUID invoiceId) {
    Set<UUID> excluded = new HashSet<>();
    for (InvoicePaymentPairDecisionEntity decision :
        decisionRepository.findByUserIdAndInvoiceIdAndInvalidatedAtIsNull(userId, invoiceId)) {
      if (decision.getDecision() == InvoicePaymentPairDecision.SAME_PAYMENT) {
        excluded.add(decision.getImportedPaymentId());
      }
    }
    return excluded;
  }

  public BigDecimal recognizedTotal(UUID userId, UUID invoiceId) {
    return recognizedTotalExcluding(userId, invoiceId, Set.of());
  }

  public BigDecimal recognizedTotalExcluding(
      UUID userId, UUID invoiceId, Set<UUID> excludedPaymentIds) {
    Set<UUID> excluded = new HashSet<>(samePaymentExcludedIds(userId, invoiceId));
    excluded.addAll(excludedPaymentIds);
    BigDecimal total = ZERO;
    for (InvoicePayment payment : confirmed(userId, invoiceId)) {
      if (excluded.contains(payment.getId())) {
        continue;
      }
      total = total.add(amount(payment));
    }
    return total;
  }
}
