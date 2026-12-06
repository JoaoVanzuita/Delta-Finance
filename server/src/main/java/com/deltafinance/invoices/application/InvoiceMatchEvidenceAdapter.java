package com.deltafinance.invoices.application;

import com.deltafinance.accounts.domain.FinancialAccount;
import com.deltafinance.accounts.domain.FinancialAccountRepository;
import com.deltafinance.invoices.domain.Invoice;
import com.deltafinance.invoices.domain.InvoiceRepository;
import com.deltafinance.invoices.domain.InvoiceStatus;
import com.deltafinance.reconciliation.application.InvoiceEvidencePort;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Evidências de pagamento de fatura para o reconhecimento interno.
 *
 * <p>Usa o classificador existente e os totais já recalculados. Nenhum item, crédito, pagamento ou
 * baixa é criado; a porta apenas informa o que o extrato e a fatura já comprovam.
 */
@Component
public class InvoiceMatchEvidenceAdapter implements InvoiceEvidencePort {

  private static final String INVOICE_TABLE = "invoice";

  private final CardPaymentClassifier classifier;
  private final TransactionRepository transactionRepository;
  private final InvoiceRepository invoiceRepository;
  private final FinancialAccountRepository accountRepository;
  private final EncryptedValueReader encryptedValueReader;
  private final InvoicePaymentRecognitionService recognitionService;

  public InvoiceMatchEvidenceAdapter(
      CardPaymentClassifier classifier,
      TransactionRepository transactionRepository,
      InvoiceRepository invoiceRepository,
      FinancialAccountRepository accountRepository,
      EncryptedValueReader encryptedValueReader,
      InvoicePaymentRecognitionService recognitionService) {
    this.classifier = classifier;
    this.transactionRepository = transactionRepository;
    this.invoiceRepository = invoiceRepository;
    this.accountRepository = accountRepository;
    this.encryptedValueReader = encryptedValueReader;
    this.recognitionService = recognitionService;
  }

  @Override
  public Set<UUID> cardPaymentTransactionIds(UUID userId, Collection<UUID> transactionIds) {
    if (transactionIds == null || transactionIds.isEmpty()) {
      return Set.of();
    }
    Set<UUID> transferCategoryIds = classifier.transferCategoryIds(userId);
    Set<UUID> payments = new HashSet<>();
    for (Transaction transaction :
        transactionRepository.findByUserIdAndIdIn(userId, transactionIds)) {
      if (classifier.isCardPayment(transaction, transferCategoryIds)) {
        payments.add(transaction.getId());
      }
    }
    return payments;
  }

  @Override
  public List<InvoiceTarget> closedTargets(
      UUID userId, String currency, BigDecimal amount, LocalDate from, LocalDate to) {
    if (currency == null || currency.isBlank() || amount == null || from == null || to == null) {
      return List.of();
    }
    Map<UUID, FinancialAccount> accounts = accounts(userId);
    List<InvoiceTarget> targets = new java.util.ArrayList<>();
    for (Invoice invoice :
        invoiceRepository.findByUserIdAndDueDateGreaterThanEqualAndDueDateLessThanOrderByDueDateAsc(
            userId, from, to.plusDays(1))) {
      if (invoice.getStatus() == InvoiceStatus.OPEN) {
        continue;
      }
      InvoiceTarget target = target(userId, invoice, accounts);
      if (target == null
          || !target.currency().equalsIgnoreCase(currency)
          || target.total().compareTo(amount) != 0) {
        continue;
      }
      targets.add(target);
    }
    return targets;
  }

  @Override
  public Optional<InvoiceTarget> target(UUID userId, UUID invoiceId) {
    return invoiceRepository
        .findByIdAndUserId(invoiceId, userId)
        .map(invoice -> target(userId, invoice, accounts(userId)));
  }

  private Map<UUID, FinancialAccount> accounts(UUID userId) {
    Map<UUID, FinancialAccount> accounts = new HashMap<>();
    for (FinancialAccount account : accountRepository.findByUserIdOrderByCreatedAtAsc(userId)) {
      accounts.put(account.getId(), account);
    }
    return accounts;
  }

  private InvoiceTarget target(UUID userId, Invoice invoice, Map<UUID, FinancialAccount> accounts) {
    FinancialAccount card = accounts.get(invoice.getCardAccountId());
    if (card == null || card.getCurrency() == null || card.getCurrency().isBlank()) {
      return null;
    }
    BigDecimal total =
        encryptedValueReader.readMoney(
            userId, INVOICE_TABLE, "total", invoice.getId(), invoice.getTotalEnc());
    // Uma fatura já quitada por outro pagamento não deve ser reaproveitada como evidência nova;
    // a própria decisão existente continua preservada.
    boolean settled =
        invoice.getStatus() == InvoiceStatus.PAID
            || recognitionService.recognizedTotal(userId, invoice.getId()).compareTo(total) >= 0;
    return new InvoiceTarget(
        invoice.getId(),
        invoice.getCardAccountId(),
        invoice.getDueDate(),
        card.getCurrency(),
        total,
        settled);
  }
}
