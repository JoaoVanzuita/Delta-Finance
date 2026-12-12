package com.deltafinance.invoices.application;

import com.deltafinance.accounts.domain.AccountType;
import com.deltafinance.accounts.domain.FinancialAccount;
import com.deltafinance.accounts.domain.FinancialAccountRepository;
import com.deltafinance.shared.events.BankProcessingCompletedEvent;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import com.deltafinance.transactions.domain.TransactionStatus;
import com.deltafinance.transactions.domain.TransactionType;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Acerta, a cada processamento, o que já estava gravado nas faturas: estornos pendentes sem item,
 * pagamentos presos em ciclos futuros e o crédito acumulado. É idempotente.
 */
@Component
class CardInvoiceRepair {

  private final FinancialAccountRepository accountRepository;
  private final TransactionRepository transactionRepository;
  private final InvoiceGenerationService generationService;
  private final CardPaymentReconciler paymentReconciler;
  private final InvoiceBalanceService balanceService;

  CardInvoiceRepair(
      FinancialAccountRepository accountRepository,
      TransactionRepository transactionRepository,
      InvoiceGenerationService generationService,
      CardPaymentReconciler paymentReconciler,
      InvoiceBalanceService balanceService) {
    this.accountRepository = accountRepository;
    this.transactionRepository = transactionRepository;
    this.generationService = generationService;
    this.paymentReconciler = paymentReconciler;
    this.balanceService = balanceService;
  }

  @EventListener
  @Transactional
  public void onBankProcessingCompleted(BankProcessingCompletedEvent event) {
    UUID userId = event.userId();
    for (FinancialAccount account : accountRepository.findByUserIdOrderByCreatedAtAsc(userId)) {
      if (account.getType() != AccountType.CREDIT) {
        continue;
      }
      for (Transaction transaction :
          transactionRepository.findByUserIdAndAccountIdOrderByPostedOnDescIdDesc(
              userId, account.getId())) {
        if (isUnallocatedPendingReversal(transaction)) {
          generationService.ensureInvoiceForTransaction(userId, transaction);
        }
      }
      paymentReconciler.relocateFuturePayments(userId, account.getId());
      balanceService.recalculateCard(userId, account.getId());
    }
  }

  private static boolean isUnallocatedPendingReversal(Transaction transaction) {
    return transaction.getStatus() == TransactionStatus.PENDING
        && transaction.getInvoiceId() == null
        && (transaction.getType() == TransactionType.REFUND
            || transaction.getType() == TransactionType.CHARGEBACK);
  }
}
