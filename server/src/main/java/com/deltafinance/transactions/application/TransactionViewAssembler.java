package com.deltafinance.transactions.application;

import com.deltafinance.categories.application.CategoryTaxonomy;
import com.deltafinance.categories.domain.Category;
import com.deltafinance.categories.domain.CategoryRepository;
import com.deltafinance.categories.tags.application.TagService;
import com.deltafinance.categories.tags.application.TagView;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.transactions.domain.CategorizationRule;
import com.deltafinance.transactions.domain.CategorizationRuleRepository;
import com.deltafinance.transactions.domain.CategorySource;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import com.deltafinance.transactions.domain.TransactionType;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/**
 * Monta {@link TransactionView} em lote.
 *
 * <p>Carrega categorias da página em uma consulta e elimina o N+1 de {@code toView}. Nunca expõe
 * token HMAC, ciphertext ou ID externo integral.
 */
@Component
public class TransactionViewAssembler {

  private static final String TABLE = "transaction";

  private final CategoryRepository categoryRepository;
  private final EncryptedValueReader encryptedValueReader;
  private final LocalCategorizationService localCategorization;
  private final CategorizationRuleRepository ruleRepository;
  private final TransactionRepository transactionRepository;
  private final TransactionMatchingService matchingService;
  private final TagService tagService;

  public TransactionViewAssembler(
      CategoryRepository categoryRepository,
      EncryptedValueReader encryptedValueReader,
      LocalCategorizationService localCategorization,
      CategorizationRuleRepository ruleRepository,
      TransactionRepository transactionRepository,
      TransactionMatchingService matchingService,
      TagService tagService) {
    this.categoryRepository = categoryRepository;
    this.encryptedValueReader = encryptedValueReader;
    this.localCategorization = localCategorization;
    this.ruleRepository = ruleRepository;
    this.transactionRepository = transactionRepository;
    this.matchingService = matchingService;
    this.tagService = tagService;
  }

  public List<TransactionView> assemble(UUID userId, List<Transaction> transactions) {
    if (transactions.isEmpty()) {
      return List.of();
    }
    Map<UUID, String> categoryNames = loadCategoryNames(userId, transactions);
    Map<UUID, LocalDate> dueDates = loadDueDates(userId, transactions);
    Map<UUID, TransactionMatchingView> matching =
        matchingService.matchingFor(userId, transactions.stream().map(Transaction::getId).toList());
    Map<UUID, List<TagView>> tags =
        tagService.tagsByTransaction(
            userId, transactions.stream().map(Transaction::getId).toList());
    Set<UUID> internalCategories = loadInternalCategoryIds(userId, transactions);
    Map<UUID, UUID> legAccounts = loadLegAccounts(userId, matching.values());
    return transactions.stream()
        .map(
            transaction ->
                withTransfer(
                    toView(
                        transaction,
                        categoryNames,
                        dueDates,
                        matching.get(transaction.getId()),
                        tags,
                        false),
                    internalCategories,
                    legAccounts))
        .toList();
  }

  /**
   * Montagem para apuração: não carrega o vencimento da fatura, que os relatórios resolvem pelo
   * próprio calendário.
   */
  public List<TransactionView> assembleForAnalysis(UUID userId, List<Transaction> transactions) {
    if (transactions.isEmpty()) {
      return List.of();
    }
    Map<UUID, String> categoryNames = loadCategoryNames(userId, transactions);
    // A projeção analítica não precisa dos nomes das tags: só os candidatos já filtrados no SQL.
    return transactions.stream()
        .map(transaction -> toView(transaction, categoryNames, Map.of(), null, Map.of(), false))
        .toList();
  }

  public TransactionView assembleOne(Transaction transaction) {
    Map<UUID, String> names = loadCategoryNames(transaction.getUserId(), List.of(transaction));
    Map<UUID, LocalDate> dueDates = loadDueDates(transaction.getUserId(), List.of(transaction));
    Map<UUID, TransactionMatchingView> matching =
        matchingService.matchingFor(transaction.getUserId(), List.of(transaction.getId()));
    return withTransfer(
        toView(
            transaction,
            names,
            dueDates,
            matching.get(transaction.getId()),
            tagService.tagsByTransaction(transaction.getUserId(), List.of(transaction.getId())),
            true),
        loadInternalCategoryIds(transaction.getUserId(), List.of(transaction)),
        loadLegAccounts(transaction.getUserId(), matching.values()));
  }

  /** Categorias "Transferências internas" entre as usadas pela página. */
  private Set<UUID> loadInternalCategoryIds(UUID userId, List<Transaction> transactions) {
    Collection<UUID> categoryIds =
        transactions.stream()
            .map(Transaction::getCategoryId)
            .filter(Objects::nonNull)
            .distinct()
            .toList();
    if (categoryIds.isEmpty()) {
      return Set.of();
    }
    return categoryRepository.findByUserIdAndIdIn(userId, categoryIds).stream()
        .filter(category -> CategoryTaxonomy.TRANSFERENCIAS.equals(category.getPredefinedKey()))
        .map(Category::getId)
        .collect(Collectors.toSet());
  }

  /** Conta de cada perna dos pares confirmados, em uma consulta. */
  private Map<UUID, UUID> loadLegAccounts(
      UUID userId, Collection<TransactionMatchingView> matchings) {
    Set<UUID> ids =
        matchings.stream()
            .filter(TransactionViewAssembler::isConfirmedTransfer)
            .flatMap(
                view ->
                    java.util.stream.Stream.of(
                        view.debitTransactionId(), view.creditTransactionId()))
            .filter(Objects::nonNull)
            .collect(Collectors.toSet());
    if (ids.isEmpty()) {
      return Map.of();
    }
    return transactionRepository.findByUserIdAndIdIn(userId, ids).stream()
        .collect(Collectors.toMap(Transaction::getId, Transaction::getAccountId));
  }

  private static boolean isConfirmedTransfer(TransactionMatchingView view) {
    return view != null
        && "TRANSFER".equals(view.kind())
        && view.actions() != null
        && !view.actions().contains("CONFIRM");
  }

  private static TransactionView withTransfer(
      TransactionView view, Set<UUID> internalCategories, Map<UUID, UUID> legAccounts) {
    TransferInfo transfer = transferInfo(view, internalCategories, legAccounts);
    return transfer == null ? view : view.withTransfer(transfer);
  }

  /**
   * Movimento entre contas do titular, corretora ou cofrinho. Pagamento de fatura fica de fora: já
   * tem agrupamento e rótulo próprios.
   */
  public static TransferInfo transferInfo(
      TransactionView view, Set<UUID> internalCategories, Map<UUID, UUID> legAccounts) {
    if (view.invoiceId() != null
        || (view.matching() != null && "CARD_PAYMENT".equals(view.matching().kind()))
        || CardPaymentDescription.looksLikePayment(view.description())) {
      return null;
    }
    BigDecimal amount = view.amount() == null ? BigDecimal.ZERO : new BigDecimal(view.amount());
    String direction = amount.signum() < 0 ? "OUT" : "IN";
    TransactionMatchingView matching = view.matching();
    if (isConfirmedTransfer(matching)) {
      UUID otherLeg =
          view.id().equals(matching.debitTransactionId())
              ? matching.creditTransactionId()
              : matching.debitTransactionId();
      UUID counterpartAccount = otherLeg == null ? null : legAccounts.get(otherLeg);
      if (counterpartAccount != null) {
        return new TransferInfo(direction, "ACCOUNT", counterpartAccount);
      }
    }
    boolean userCategory =
        "USER_OVERRIDE".equals(view.categorySource()) || "USER_RULE".equals(view.categorySource());
    boolean internal =
        "TRANSFER".equals(view.type())
            || (view.categoryId() != null && internalCategories.contains(view.categoryId()))
            || (!userCategory
                && CategoryTaxonomy.isInternalTransferDescription(view.description()));
    if (!internal) {
      return null;
    }
    String kind =
        CategoryTaxonomy.isReserveMovementDescription(view.description())
            ? "RESERVE"
            : "UNCONNECTED";
    return new TransferInfo(direction, kind, null);
  }

  private String loadCategoryName(UUID userId, UUID categoryId) {
    return categoryRepository
        .findByIdAndUserId(categoryId, userId)
        .map(
            category ->
                encryptedValueReader
                    .tryRead(userId, "category", "name", category.getId(), category.getNameEnc())
                    .orElse(null))
        .orElse(null);
  }

  private Map<UUID, String> loadCategoryNames(UUID userId, List<Transaction> transactions) {
    Collection<UUID> categoryIds =
        transactions.stream()
            .map(Transaction::getCategoryId)
            .filter(Objects::nonNull)
            .distinct()
            .toList();
    if (categoryIds.isEmpty()) {
      return Map.of();
    }
    Map<UUID, String> names = new HashMap<>();
    for (Category category : categoryRepository.findByUserIdAndIdIn(userId, categoryIds)) {
      names.put(
          category.getId(),
          encryptedValueReader
              .tryRead(userId, "category", "name", category.getId(), category.getNameEnc())
              .orElse(null));
    }
    return names;
  }

  private Map<UUID, LocalDate> loadDueDates(UUID userId, List<Transaction> transactions) {
    Collection<UUID> invoiceIds =
        transactions.stream()
            .map(Transaction::getInvoiceId)
            .filter(Objects::nonNull)
            .distinct()
            .toList();
    if (invoiceIds.isEmpty()) {
      return Map.of();
    }
    return transactionRepository.findInvoiceDueDates(userId, invoiceIds).stream()
        .collect(
            Collectors.toMap(
                TransactionRepository.InvoiceDueDate::getId,
                TransactionRepository.InvoiceDueDate::getDueDate));
  }

  private TransactionView toView(
      Transaction transaction,
      Map<UUID, String> categoryNames,
      Map<UUID, LocalDate> dueDates,
      TransactionMatchingView matching,
      Map<UUID, List<TagView>> tags,
      boolean withSuggestion) {
    UUID userId = transaction.getUserId();
    UUID id = transaction.getId();
    String effectiveDescription =
        decrypt(userId, "description_effective", id, transaction.getDescriptionEffectiveEnc());
    String sourceDescription =
        decrypt(userId, "description_source", id, transaction.getDescriptionSourceEnc());
    String amountSource = decrypt(userId, "amount_source", id, transaction.getAmountSourceEnc());
    String externalId =
        decrypt(userId, "external_transaction_id", id, transaction.getExternalTransactionIdEnc());
    String sourceCurrency =
        transaction.getSourceCurrency() != null
                && !transaction.getSourceCurrency().equals(transaction.getCurrency())
            ? transaction.getSourceCurrency()
            : null;
    String providerCategory =
        decrypt(userId, "provider_category", id, transaction.getProviderCategoryEnc());
    CategorizationRule suggestion =
        withSuggestion && effectiveDescription != null
            ? localCategorization.winningRule(
                userId, transaction.getAccountId(), transaction.getType(), effectiveDescription)
            : null;
    if (suggestion != null
        && (transaction.getCategorySource() == CategorySource.USER_OVERRIDE
            || transaction.getCategorySource() == CategorySource.USER_RULE)) {
      // Nada a decidir: override não é reclassificável e a categoria já veio de uma regra.
      suggestion = null;
    }
    String suggestionCategoryName =
        suggestion == null ? null : categoryNames.get(suggestion.getCategoryId());
    if (suggestion != null && suggestionCategoryName == null) {
      suggestionCategoryName = loadCategoryName(userId, suggestion.getCategoryId());
    }
    String suggestionRuleName =
        suggestion == null
            ? null
            : encryptedValueReader
                .tryRead(
                    userId,
                    "categorization_rule",
                    "name",
                    suggestion.getId(),
                    suggestion.getNameEnc())
                .orElse(null);
    CategorizationRule appliedRule =
        withSuggestion && transaction.getCategoryRuleId() != null
            ? ruleRepository.findByIdAndUserId(transaction.getCategoryRuleId(), userId).orElse(null)
            : null;
    String appliedRuleName =
        appliedRule == null
            ? null
            : encryptedValueReader
                .tryRead(
                    userId,
                    "categorization_rule",
                    "name",
                    appliedRule.getId(),
                    appliedRule.getNameEnc())
                .orElse(null);
    String appliedRuleMatcherValue =
        appliedRule == null || appliedRule.getMatcherKind() == null
            ? null
            : encryptedValueReader
                .tryRead(
                    userId,
                    "categorization_rule",
                    "matcher_value",
                    appliedRule.getId(),
                    appliedRule.getMatcherValueEnc())
                .orElse(null);
    return new TransactionView(
        id,
        transaction.getAccountId(),
        transaction.getCategoryId(),
        transaction.getCategoryId() == null ? null : categoryNames.get(transaction.getCategoryId()),
        transaction.getSource().name(),
        transaction.getType().name(),
        transaction.getStatus().name(),
        transaction.getPostedOn(),
        decrypt(userId, "amount_effective", id, transaction.getAmountEffectiveEnc()),
        transaction.getCurrency(),
        effectiveDescription,
        transaction.getEditedFields(),
        transaction.getReconciliationState().name(),
        decrypt(userId, "notes", id, transaction.getNotesEnc()),
        decrypt(userId, "adjustment_reason", id, transaction.getAdjustmentReasonEnc()),
        transaction.getType() == TransactionType.TRANSFER
            ? null
            : transaction.getRelatedTransactionId(),
        transaction.getType() == TransactionType.TRANSFER
            ? transaction.getRelatedTransactionId()
            : null,
        transaction.getInvoiceId(),
        transaction.getCategorySource() == null ? null : transaction.getCategorySource().name(),
        transaction.getCategoryRuleId(),
        appliedRuleName,
        transaction.getCategoryRuleVersion(),
        appliedRule == null ? null : appliedRule.getPriority(),
        appliedRule == null || appliedRule.getMatcherKind() == null
            ? null
            : appliedRule.getMatcherKind().name(),
        appliedRuleMatcherValue,
        appliedRule == null ? null : appliedRule.getDefinitionVersion(),
        providerCategory,
        sourceDescription != null
                && !sourceDescription.isBlank()
                && !sourceDescription.equals(effectiveDescription)
            ? sourceDescription
            : null,
        amountSource,
        sourceCurrency,
        maskExternalId(externalId),
        suggestion == null ? null : suggestion.getCategoryId(),
        suggestionCategoryName,
        suggestion == null
            ? null
            : "Regra " + (suggestionRuleName == null ? "" : suggestionRuleName),
        suggestion == null ? null : suggestion.getId(),
        suggestion == null ? null : suggestion.getDefinitionVersion(),
        transaction.getInvoiceId() == null ? null : dueDates.get(transaction.getInvoiceId()),
        transaction.isExcludedFromAnalysis(),
        matching,
        tags.getOrDefault(id, List.of()),
        null);
  }

  /** Apenas os últimos 4 caracteres; o ID integral nunca sai da API. */
  static String maskExternalId(String externalId) {
    if (externalId == null || externalId.isBlank()) {
      return null;
    }
    if (externalId.length() <= 4) {
      return "••••";
    }
    return externalId.substring(externalId.length() - 4);
  }

  private String decrypt(UUID userId, String column, UUID id, byte[] value) {
    return encryptedValueReader.tryRead(userId, TABLE, column, id, value).orElse(null);
  }

  /** Valor absoluto para faixa de busca; nunca converte moeda. */
  static BigDecimal absolute(BigDecimal value) {
    return value == null ? null : value.abs();
  }
}
