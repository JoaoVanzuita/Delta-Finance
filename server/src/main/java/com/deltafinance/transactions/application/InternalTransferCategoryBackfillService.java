package com.deltafinance.transactions.application;

import com.deltafinance.accounts.domain.AccountType;
import com.deltafinance.accounts.domain.FinancialAccount;
import com.deltafinance.accounts.domain.FinancialAccountRepository;
import com.deltafinance.categories.application.CategoryService;
import com.deltafinance.categories.application.CategoryTaxonomy;
import com.deltafinance.categories.application.CategoryView;
import com.deltafinance.categories.domain.CategoryKind;
import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import com.deltafinance.transactions.domain.TransactionType;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reclassifica movimentos que o provedor rotulou como transferência externa, mas cuja descrição
 * identifica uma conta do próprio titular.
 *
 * <p>O caso típico é um crédito na conta corrente com descrição “Transferência recebida da conta
 * investimento”. O rótulo genérico {@code Transfers} virava {@code Transferências externas} e o
 * crédito entrava nas receitas. A reclassificação usa a mesma evidência da importação, respeita
 * edições manuais e nunca sobrescreve uma categoria de transferência já existente.
 */
@Service
public class InternalTransferCategoryBackfillService {

  private final TransactionRepository transactionRepository;
  private final FinancialAccountRepository accountRepository;
  private final CategoryService categoryService;
  private final EncryptedValueReader encryptedValueReader;
  private final AuditService auditService;

  public InternalTransferCategoryBackfillService(
      TransactionRepository transactionRepository,
      FinancialAccountRepository accountRepository,
      CategoryService categoryService,
      EncryptedValueReader encryptedValueReader,
      AuditService auditService) {
    this.transactionRepository = transactionRepository;
    this.accountRepository = accountRepository;
    this.categoryService = categoryService;
    this.encryptedValueReader = encryptedValueReader;
    this.auditService = auditService;
  }

  public record Report(boolean dryRun, int reclassified, BigDecimal amount) {}

  @Transactional
  public Report backfillUser(UUID userId, boolean dryRun) {
    Map<UUID, FinancialAccount> accounts = new HashMap<>();
    for (FinancialAccount account : accountRepository.findByUserIdOrderByCreatedAtAsc(userId)) {
      accounts.put(account.getId(), account);
    }
    Map<UUID, CategoryKind> categoryKinds = new HashMap<>();
    for (CategoryView category : categoryService.listExisting(userId)) {
      categoryKinds.put(category.id(), CategoryKind.valueOf(category.kind()));
    }
    UUID transferId = categoryService.canonicalCategoryId(userId, CategoryTaxonomy.TRANSFERENCIAS);
    int reclassified = 0;
    BigDecimal amount = BigDecimal.ZERO;
    for (Transaction transaction : transactionRepository.findByUserIdOrderByCreatedAtDesc(userId)) {
      if ((transaction.getType() != TransactionType.CREDIT
              && transaction.getType() != TransactionType.DEBIT)
          || transaction.hasEdited("category")
          || transaction.getCategorySource()
              == com.deltafinance.transactions.domain.CategorySource.USER_RULE
          || transaction.getCategorySource()
              == com.deltafinance.transactions.domain.CategorySource.USER_OVERRIDE
          || transferId.equals(transaction.getCategoryId())) {
        continue;
      }
      FinancialAccount account = accounts.get(transaction.getAccountId());
      if (account == null || account.getType() == AccountType.CREDIT) {
        continue;
      }
      if (categoryKinds.get(transaction.getCategoryId()) == CategoryKind.TRANSFER) {
        continue;
      }
      String description =
          encryptedValueReader.read(
              userId,
              "transaction",
              "description_effective",
              transaction.getId(),
              transaction.getDescriptionEffectiveEnc());
      if (!CategoryTaxonomy.isInternalTransferDescription(description)) {
        continue;
      }
      BigDecimal value =
          encryptedValueReader.readMoney(
              userId,
              "transaction",
              "amount_effective",
              transaction.getId(),
              transaction.getAmountEffectiveEnc());
      reclassified++;
      amount = amount.add(value.abs());
      if (!dryRun) {
        transaction.setCategoryId(transferId);
        transaction.applyCategoryProvenance(
            com.deltafinance.transactions.domain.CategorySource.DEFAULT_TAXONOMY, null, null);
        transactionRepository.save(transaction);
        auditService.record(
            userId,
            AuditEventType.TRANSACTION_CORRECTED,
            "transaction",
            transaction.getId(),
            Map.of("field", "category", "reason", "internal-transfer-description"));
      }
    }
    return new Report(dryRun, reclassified, amount);
  }
}
