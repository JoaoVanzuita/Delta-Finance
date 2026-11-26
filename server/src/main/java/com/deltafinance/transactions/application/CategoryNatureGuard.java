package com.deltafinance.transactions.application;

import com.deltafinance.categories.application.CategoryTaxonomy;
import com.deltafinance.categories.domain.Category;
import com.deltafinance.categories.domain.CategoryKind;
import com.deltafinance.categories.domain.CategoryRepository;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.transactions.domain.ReconciliationState;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionType;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Impede categoria de receita/despesa em transferência interna confirmada ou pagamento de fatura.
 *
 * <p>Transferências e pagamentos de fatura não compõem receita nem despesa; aceitar uma categoria
 * de despesa quebraria `INV-FIN-003`. Categorias {@code TRANSFER}/{@code OTHER} continuam válidas.
 *
 * <p>A proteção também é preservada quando a categoria de transferência seria removida ou trocada
 * por {@code OTHER}/null: nesse caso a transação perderia o único marcador de natureza. O histórico
 * do provedor ({@code provider_category}) é consultado para reconhecer transferências importadas
 * mesmo depois de uma alteração de categoria.
 */
@Component
public class CategoryNatureGuard {

  private final com.deltafinance.categories.application.CategoryService categoryService;
  private final CategoryRepository categoryRepository;
  private final EncryptedValueReader encryptedValueReader;

  public CategoryNatureGuard(
      com.deltafinance.categories.application.CategoryService categoryService,
      CategoryRepository categoryRepository,
      EncryptedValueReader encryptedValueReader) {
    this.categoryService = categoryService;
    this.categoryRepository = categoryRepository;
    this.encryptedValueReader = encryptedValueReader;
  }

  public Category validateForTransaction(
      UUID userId, Transaction transaction, UUID categoryId, String description) {
    Category category = categoryService.requireActiveForCategorization(userId, categoryId);
    validateAssignment(category, transaction, description);
    return category;
  }

  /** Variante com a categoria já carregada, sem consulta por item. */
  public void validateForTransaction(
      Category category, Transaction transaction, String description) {
    validateAssignment(category, transaction, description);
  }

  /**
   * Valida a limpeza da categoria. Quando a categoria é o único marcador da natureza de
   * transferência, removê-la permitiria que uma correção posterior a transformasse em
   * receita/despesa sem passar pela reconciliação.
   */
  public void validateRemoval(UUID userId, Transaction transaction) {
    boolean transferCategory = hasTransferCategory(userId, transaction);
    boolean providerTransfer = providerCategoryIsTransfer(userId, transaction);
    if ((transferCategory || providerTransfer) && !hasIndependentProtection(transaction)) {
      throw natureConflict(
          "A categoria de transferência interna não pode ser removida sem passar pela reconciliação.");
    }
  }

  public Category validateForType(UUID userId, TransactionType type, UUID categoryId) {
    return validate(userId, categoryId, type == TransactionType.TRANSFER);
  }

  /**
   * Valida uma categoria candidata antes de a transação existir (importação). Transferências,
   * débitos que pagam fatura e movimentos atualmente classificados como transferência não podem
   * receber categoria de receita/despesa.
   */
  public Category validateForMovement(
      UUID userId,
      TransactionType type,
      String description,
      UUID currentCategoryId,
      UUID categoryId) {
    Category category = categoryService.requireActiveForCategorization(userId, categoryId);
    boolean currentTransfer =
        currentCategoryId != null
            && categoryRepository
                .findByIdAndUserId(currentCategoryId, userId)
                .map(current -> current.getKind() == CategoryKind.TRANSFER)
                .orElse(false);
    boolean internalTransfer = type == TransactionType.TRANSFER;
    boolean cardInvoicePayment =
        type == TransactionType.DEBIT
            && CategoryTaxonomy.isCardInvoicePaymentDescription(description);
    if (currentTransfer && category.getKind() != CategoryKind.TRANSFER) {
      throw natureConflict(
          "A regra não pode remover a natureza de transferência interna sem passar pela reconciliação.");
    }
    validateCategory(category, currentTransfer || internalTransfer || cardInvoicePayment);
    return category;
  }

  public Category validateForMovement(
      UUID userId, TransactionType type, String description, UUID categoryId) {
    return validateForMovement(userId, type, description, null, categoryId);
  }

  private void validateAssignment(Category category, Transaction transaction, String description) {
    boolean transferMarker =
        hasTransferCategory(transaction.getUserId(), transaction)
            || providerCategoryIsTransfer(transaction.getUserId(), transaction);
    if (transferMarker
        && category.getKind() != CategoryKind.TRANSFER
        && !hasIndependentProtection(transaction)) {
      throw natureConflict(
          "A categoria de transferência interna não pode ser trocada por outra natureza sem passar pela reconciliação.");
    }
    validateCategory(
        category, protectedMovement(transaction.getUserId(), transaction, description));
  }

  private boolean protectedMovement(UUID userId, Transaction transaction, String description) {
    if (transaction.getReconciliationState() == ReconciliationState.MATCHED) {
      return true;
    }
    if (hasTransferCategory(userId, transaction)
        || providerCategoryIsTransfer(userId, transaction)) {
      return true;
    }
    boolean internalTransfer = transaction.getType() == TransactionType.TRANSFER;
    boolean cardInvoicePayment =
        transaction.getType() == TransactionType.DEBIT
            && CategoryTaxonomy.isCardInvoicePaymentDescription(description);
    return internalTransfer || cardInvoicePayment;
  }

  private boolean hasTransferCategory(UUID userId, Transaction transaction) {
    return transaction.getCategoryId() != null
        && categoryRepository
            .findByIdAndUserId(transaction.getCategoryId(), userId)
            .map(category -> category.getKind() == CategoryKind.TRANSFER)
            .orElse(false);
  }

  private boolean providerCategoryIsTransfer(UUID userId, Transaction transaction) {
    if (transaction.getProviderCategoryEnc() == null) {
      return false;
    }
    return encryptedValueReader
        .tryRead(
            userId,
            "transaction",
            "provider_category",
            transaction.getId(),
            transaction.getProviderCategoryEnc())
        .map(CategoryTaxonomy::canonicalKey)
        .map(CategoryTaxonomy::isTransferKey)
        .orElse(false);
  }

  /** Proteção que permanece mesmo sem a categoria (tipo de transferência ou par confirmado). */
  private static boolean hasIndependentProtection(Transaction transaction) {
    return transaction.getType() == TransactionType.TRANSFER
        || transaction.getReconciliationState() == ReconciliationState.MATCHED;
  }

  private Category validate(UUID userId, UUID categoryId, boolean protectedMovement) {
    Category category = categoryService.requireActiveForCategorization(userId, categoryId);
    validateCategory(category, protectedMovement);
    return category;
  }

  private static void validateCategory(Category category, boolean protectedMovement) {
    if (protectedMovement
        && (category.getKind() == CategoryKind.INCOME
            || category.getKind() == CategoryKind.EXPENSE)) {
      throw natureConflict(
          "Transferências e pagamentos de fatura não aceitam categoria de receita ou despesa.");
    }
  }

  private static ApiException natureConflict(String message) {
    return new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.CATEGORY_NATURE_CONFLICT, message);
  }
}
