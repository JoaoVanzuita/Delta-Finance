package com.deltafinance.transactions.application;

import com.deltafinance.categories.application.CategoryTaxonomy;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.transactions.domain.CategorySource;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import com.deltafinance.transactions.domain.TransactionStatus;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Leitura estreita de fatos do extrato, sempre por titular e filtrada antes da decifragem. */
@Service
public class TransactionFactService {

  private static final String TABLE = "transaction";

  private final TransactionRepository transactionRepository;
  private final TransactionMaterialRevisionService revisionService;
  private final EncryptedValueReader encryptedValueReader;
  private final JdbcTemplate jdbcTemplate;

  public TransactionFactService(
      TransactionRepository transactionRepository,
      TransactionMaterialRevisionService revisionService,
      EncryptedValueReader encryptedValueReader,
      JdbcTemplate jdbcTemplate) {
    this.jdbcTemplate = jdbcTemplate;
    this.transactionRepository = transactionRepository;
    this.revisionService = revisionService;
    this.encryptedValueReader = encryptedValueReader;
  }

  /** Fatos existentes entre os IDs pedidos; IDs alheios ou excluídos ficam ausentes. */
  public List<TransactionFact> byIds(UUID userId, Collection<UUID> ids) {
    if (ids.isEmpty()) {
      return List.of();
    }
    return toFacts(userId, transactionRepository.findByUserIdAndIdIn(userId, ids));
  }

  /** IDs dos lançamentos das contas, para expurgo antes da remoção. */
  public List<UUID> idsByAccounts(UUID userId, Collection<UUID> accountIds) {
    if (accountIds.isEmpty()) {
      return List.of();
    }
    return jdbcTemplate.queryForList(
        "select id from transaction where user_id = ? and account_id = any(?)",
        UUID.class,
        userId,
        accountIds.toArray(UUID[]::new));
  }

  /** Lançamentos efetivados de uma conta no intervalo inclusivo de efetivação. */
  public List<TransactionFact> effectiveInWindow(
      UUID userId, UUID accountId, LocalDate from, LocalDate to) {
    return toFacts(
        userId,
        transactionRepository.findForReporting(
            userId,
            from,
            to.plusDays(1),
            accountId,
            null,
            null,
            null,
            List.of(TransactionStatus.POSTED, TransactionStatus.RECONCILED),
            null));
  }

  private List<TransactionFact> toFacts(UUID userId, List<Transaction> rows) {
    Map<UUID, Long> revisions =
        revisionService.revisions(userId, rows.stream().map(Transaction::getId).toList());
    return rows.stream().map(row -> toFact(row, revisions.getOrDefault(row.getId(), 0L))).toList();
  }

  private TransactionFact toFact(Transaction row, long revision) {
    String description =
        encryptedValueReader.read(
            row.getUserId(),
            TABLE,
            "description_effective",
            row.getId(),
            row.getDescriptionEffectiveEnc());
    boolean userCategory =
        row.hasEdited("category")
            || row.getCategorySource() == CategorySource.USER_OVERRIDE
            || row.getCategorySource() == CategorySource.USER_RULE;
    String operation =
        row.getOperationType() == null ? "" : row.getOperationType().toUpperCase(Locale.ROOT);
    return new TransactionFact(
        row.getId(),
        row.getAccountId(),
        row.getCategoryId(),
        row.getSource().name(),
        row.getType().name(),
        row.getStatus().name(),
        row.getReconciliationState().name(),
        row.getPostedOn(),
        row.getCurrency(),
        encryptedValueReader.readMoney(
            row.getUserId(), TABLE, "amount_effective", row.getId(), row.getAmountEffectiveEnc()),
        description,
        operation.contains("PAGAMENTO_FATURA")
            || operation.equals("CREDIT_CARD_PAYMENT")
            || CardPaymentDescription.looksLikeBillPayment(description),
        !userCategory && CategoryTaxonomy.isInternalTransferDescription(description),
        revision);
  }
}
