package com.deltafinance.invoices.application;

import com.deltafinance.invoices.domain.Invoice;
import com.deltafinance.invoices.domain.InvoicePayment;
import com.deltafinance.invoices.domain.InvoicePaymentRepository;
import com.deltafinance.invoices.domain.InvoiceRepository;
import com.deltafinance.reconciliation.application.InternalMatchConfirmedEvent;
import com.deltafinance.reconciliation.application.InternalMatchUndoneEvent;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import java.math.BigDecimal;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Usa o movimento interno para registrar a conta que efetivamente pagou a fatura.
 *
 * <p>O pagamento importado nasce ligado à conta do cartão. Quando o reconhecimento indica a perna
 * bancária, a conta pagadora passa a ser a outra ponta. O desfazer reverte somente essa atribuição,
 * preservando compras, valores e o pagamento em si.
 */
@Component
public class InvoicePaymentMatchListener {

  private final InvoicePaymentRepository paymentRepository;
  private final InvoiceRepository invoiceRepository;
  private final TransactionRepository transactionRepository;
  private final EncryptedValueReader encryptedValueReader;

  public InvoicePaymentMatchListener(
      InvoicePaymentRepository paymentRepository,
      InvoiceRepository invoiceRepository,
      TransactionRepository transactionRepository,
      EncryptedValueReader encryptedValueReader) {
    this.paymentRepository = paymentRepository;
    this.invoiceRepository = invoiceRepository;
    this.transactionRepository = transactionRepository;
    this.encryptedValueReader = encryptedValueReader;
  }

  @EventListener
  @Transactional
  public void onConfirmed(InternalMatchConfirmedEvent event) {
    if (event.creditTransactionId() == null) {
      attributeInvoiceTarget(event.userId(), event.debitTransactionId());
      return;
    }
    // O crédito é o pagamento no cartão; o débito é a saída bancária.
    attribute(event.userId(), event.creditTransactionId(), event.debitTransactionId());
  }

  @EventListener
  @Transactional
  public void onUndone(InternalMatchUndoneEvent event) {
    if (event.creditTransactionId() == null) {
      return;
    }
    Transaction bank =
        transactionRepository
            .findByIdAndUserId(event.debitTransactionId(), event.userId())
            .orElse(null);
    if (bank == null || bank.getAccountId() == null) {
      return;
    }
    InvoicePayment payment =
        paymentRepository
            .findByUserIdAndSourceTransactionId(event.userId(), event.creditTransactionId())
            .orElse(null);
    if (payment == null
        || payment.getPaymentAccountId() == null
        || !payment.getPaymentAccountId().equals(bank.getAccountId())) {
      return;
    }
    Invoice invoice =
        invoiceRepository.findByIdAndUserId(payment.getInvoiceId(), event.userId()).orElse(null);
    if (invoice != null) {
      payment.updatePaymentAccountId(invoice.getCardAccountId());
      paymentRepository.save(payment);
    }
  }

  private void attribute(UUID userId, UUID paymentTransactionId, UUID payingTransactionId) {
    if (paymentTransactionId == null || payingTransactionId == null) {
      return;
    }
    InvoicePayment payment =
        paymentRepository
            .findByUserIdAndSourceTransactionId(userId, paymentTransactionId)
            .orElse(null);
    if (payment == null) {
      return;
    }
    Transaction paying =
        transactionRepository.findByIdAndUserId(payingTransactionId, userId).orElse(null);
    if (paying == null || paying.getAccountId() == null) {
      return;
    }
    if (paying.getAccountId().equals(payment.getPaymentAccountId())) {
      return;
    }
    payment.updatePaymentAccountId(paying.getAccountId());
    paymentRepository.save(payment);
  }

  /**
   * Sem crédito importado, a fatura fechada identifica o pagamento; a atribuição usa os registros
   * de pagamento já existentes no ciclo, sem criar um segundo pagamento.
   */
  private void attributeInvoiceTarget(UUID userId, UUID debitTransactionId) {
    Transaction bank =
        transactionRepository.findByIdAndUserId(debitTransactionId, userId).orElse(null);
    if (bank == null || bank.getAccountId() == null) {
      return;
    }
    BigDecimal amount =
        encryptedValueReader
            .tryReadMoney(
                userId,
                "transaction",
                "amount_effective",
                bank.getId(),
                bank.getAmountEffectiveEnc())
            .orElse(null);
    if (amount == null) {
      return;
    }
    for (InvoicePayment payment :
        paymentRepository
            .findByUserIdAndPaidOnGreaterThanEqualAndPaidOnLessThanOrderByPaidOnAscIdAsc(
                userId, bank.getPostedOn(), bank.getPostedOn().plusDays(1))) {
      BigDecimal paymentAmount =
          encryptedValueReader
              .tryReadMoney(
                  userId, "invoice_payment", "amount", payment.getId(), payment.getAmountEnc())
              .orElse(null);
      if (paymentAmount != null
          && paymentAmount.abs().compareTo(amount.abs()) == 0
          && !bank.getAccountId().equals(payment.getPaymentAccountId())) {
        payment.updatePaymentAccountId(bank.getAccountId());
        paymentRepository.save(payment);
      }
    }
  }
}
