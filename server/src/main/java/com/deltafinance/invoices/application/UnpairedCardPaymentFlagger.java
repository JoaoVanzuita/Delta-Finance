package com.deltafinance.invoices.application;

import com.deltafinance.accounts.domain.AccountType;
import com.deltafinance.accounts.domain.FinancialAccount;
import com.deltafinance.accounts.domain.FinancialAccountRepository;
import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.events.BankProcessingCompletedEvent;
import com.deltafinance.transactions.application.TransactionFinancialChangedEvent;
import com.deltafinance.transactions.domain.CategorySource;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import com.deltafinance.transactions.domain.TransactionSource;
import com.deltafinance.transactions.domain.TransactionStatus;
import com.deltafinance.transactions.domain.TransactionType;
import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Trata os pagamentos de cartão que o provedor efetivou sem débito numa conta do titular.
 *
 * <p>Um pagamento assim não quita fatura e fica fora das análises, mas continua nos lançamentos:
 * pode ser legítimo (pago por um banco não conectado ou anterior ao extrato). A marcação é do
 * sistema: se ganhar par, volta a contar; se o titular editou a exclusão, a escolha dele prevalece.
 *
 * <p>Quando vários deles, com a mesma descrição e no mesmo mês, somam mais do que o cartão comporta
 * (ver {@link ProviderPaymentPlausibility}), são invenção do provedor e saem dos lançamentos.
 * Lançamento editado pelo titular nunca sai.
 */
@Component
public class UnpairedCardPaymentFlagger {

  static final String EDITED_FIELD = "excludedFromAnalysis";

  /** Meses anteriores cujas compras ainda podem estar sendo pagas. */
  private static final int PURCHASE_LOOKBACK_MONTHS = 2;

  private final FinancialAccountRepository accountRepository;
  private final TransactionRepository transactionRepository;
  private final CardPaymentClassifier paymentClassifier;
  private final CardPaymentEligibility eligibility;
  private final ProviderPaymentPlausibility plausibility;
  private final EncryptedValueReader encryptedValueReader;
  private final InvoiceBalanceService balanceService;
  private final AuditService auditService;
  private final ApplicationEventPublisher eventPublisher;

  UnpairedCardPaymentFlagger(
      FinancialAccountRepository accountRepository,
      TransactionRepository transactionRepository,
      CardPaymentClassifier paymentClassifier,
      CardPaymentEligibility eligibility,
      ProviderPaymentPlausibility plausibility,
      EncryptedValueReader encryptedValueReader,
      InvoiceBalanceService balanceService,
      AuditService auditService,
      ApplicationEventPublisher eventPublisher) {
    this.accountRepository = accountRepository;
    this.transactionRepository = transactionRepository;
    this.paymentClassifier = paymentClassifier;
    this.eligibility = eligibility;
    this.plausibility = plausibility;
    this.encryptedValueReader = encryptedValueReader;
    this.balanceService = balanceService;
    this.auditService = auditService;
    this.eventPublisher = eventPublisher;
  }

  @EventListener
  @Transactional
  public void onBankProcessingCompleted(BankProcessingCompletedEvent event) {
    flag(event.userId());
  }

  @Transactional
  public int flag(UUID userId) {
    Set<UUID> transferCategoryIds = paymentClassifier.transferCategoryIds(userId);
    int changed = 0;
    for (FinancialAccount account : accountRepository.findByUserIdOrderByCreatedAtAsc(userId)) {
      if (account.getType() != AccountType.CREDIT) {
        continue;
      }
      List<Transaction> transactions =
          transactionRepository.findByUserIdAndAccountIdOrderByPostedOnDescIdDesc(
              userId, account.getId());
      changed += discardPhantomPayments(userId, account, transactions, transferCategoryIds);
      for (Transaction transaction : transactions) {
        if (transaction.isProviderPhantom()
            || transaction.hasEdited(EDITED_FIELD)
            || !paymentClassifier.isCardPayment(transaction, transferCategoryIds)) {
          continue;
        }
        boolean exclude = isEffective(transaction) && !eligibility.isEligible(userId, transaction);
        if (exclude != transaction.isExcludedFromAnalysis()) {
          transaction.setExcludedFromAnalysis(exclude);
          transactionRepository.save(transaction);
          changed++;
        }
      }
    }
    return changed;
  }

  private int discardPhantomPayments(
      UUID userId,
      FinancialAccount account,
      List<Transaction> transactions,
      Set<UUID> transferCategoryIds) {
    BigDecimal limit = plausibility.creditLimit(userId, account.getId()).orElse(null);
    if (limit == null) {
      return 0;
    }
    // Os já descartados continuam contando: uma linha reenviada depois pertence à mesma rajada.
    Map<Burst, List<Transaction>> bursts = new HashMap<>();
    for (Transaction transaction : transactions) {
      if (transaction.getSource() == TransactionSource.IMPORTED
          && (transaction.isProviderPhantom() || isEffective(transaction))
          && paymentClassifier.isCardPayment(transaction, transferCategoryIds)
          && !eligibility.isEligible(userId, transaction)) {
        bursts
            .computeIfAbsent(
                new Burst(YearMonth.from(transaction.getPostedOn()), description(transaction)),
                ignored -> new ArrayList<>())
            .add(transaction);
      }
    }
    int discarded = 0;
    for (Map.Entry<Burst, List<Transaction>> burst : bursts.entrySet()) {
      List<Transaction> payments = burst.getValue();
      BigDecimal sum = payments.stream().map(this::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
      if (!ProviderPaymentPlausibility.impossiblePayments(
          payments.size(), sum, limit, purchases(transactions, burst.getKey().month()))) {
        continue;
      }
      for (Transaction payment : payments) {
        if (payment.isProviderPhantom() || touchedByUser(payment)) {
          continue;
        }
        payment.discardAsProviderPhantom();
        transactionRepository.save(payment);
        auditService.record(
            userId,
            AuditEventType.TRANSACTION_SOURCE_REMOVED,
            "transaction",
            payment.getId(),
            Map.of("automatic", true));
        eventPublisher.publishEvent(new TransactionFinancialChangedEvent(userId, payment.getId()));
        discarded++;
      }
    }
    if (discarded > 0) {
      balanceService.recalculateCard(userId, account.getId());
    }
    return discarded;
  }

  private BigDecimal purchases(List<Transaction> transactions, YearMonth month) {
    LocalDate from = month.minusMonths(PURCHASE_LOOKBACK_MONTHS).atDay(1);
    LocalDate to = month.atEndOfMonth();
    return transactions.stream()
        .filter(
            transaction ->
                transaction.getType() == TransactionType.DEBIT
                    && transaction.getStatus() != TransactionStatus.SOURCE_REMOVED
                    && !transaction.getPostedOn().isBefore(from)
                    && !transaction.getPostedOn().isAfter(to))
        .map(this::amount)
        .reduce(BigDecimal.ZERO, BigDecimal::add);
  }

  private BigDecimal amount(Transaction transaction) {
    return encryptedValueReader
        .readMoney(
            transaction.getUserId(),
            "transaction",
            "amount_effective",
            transaction.getId(),
            transaction.getAmountEffectiveEnc())
        .abs();
  }

  private String description(Transaction transaction) {
    String description =
        encryptedValueReader
            .tryRead(
                transaction.getUserId(),
                "transaction",
                "description_effective",
                transaction.getId(),
                transaction.getDescriptionEffectiveEnc())
            .orElse("");
    return Normalizer.normalize(description, Normalizer.Form.NFD)
        .replaceAll("\\p{M}", "")
        .toLowerCase(Locale.ROOT)
        .trim();
  }

  private static boolean touchedByUser(Transaction transaction) {
    return !transaction.getEditedFields().isEmpty()
        || transaction.getCategorySource() == CategorySource.USER_OVERRIDE;
  }

  private static boolean isEffective(Transaction transaction) {
    return transaction.getStatus() == TransactionStatus.POSTED
        || transaction.getStatus() == TransactionStatus.RECONCILED;
  }

  private record Burst(YearMonth month, String description) {}
}
