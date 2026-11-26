package com.deltafinance.categories.application;

import com.deltafinance.categories.domain.CategoryKind;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.shared.errors.ErrorCode;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Protege a natureza financeira das transações contra mudanças de categoria que não passam pelo
 * fluxo de correção/lote.
 *
 * <p>Transferências e pagamentos de fatura não podem receber categoria de receita/despesa. Este
 * guard cobre os caminhos de gestão de categorias (`kind` e desativação com reassociação), que
 * gravam a categoria em massa sem passar por {@code CategoryNatureGuard}.
 */
@Component
class CategoryMovementGuard {

  private final JdbcTemplate jdbcTemplate;
  private final EncryptedValueReader encryptedValueReader;

  CategoryMovementGuard(JdbcTemplate jdbcTemplate, EncryptedValueReader encryptedValueReader) {
    this.jdbcTemplate = jdbcTemplate;
    this.encryptedValueReader = encryptedValueReader;
  }

  /** Valida uma mudança de {@code kind} antes de aplicá-la à categoria inteira. */
  void validateKindChange(UUID userId, UUID categoryId, CategoryKind nextKind) {
    CategoryKind currentKind = currentKind(userId, categoryId);
    boolean leavingTransfer =
        currentKind == CategoryKind.TRANSFER && nextKind != CategoryKind.TRANSFER;
    if (!leavingTransfer && !isIncomeOrExpense(nextKind)) {
      return;
    }
    validateTransactions(userId, categoryId, currentKind == CategoryKind.TRANSFER);
    Long transferRules =
        jdbcTemplate.queryForObject(
            """
            select count(*) from categorization_rule
             where user_id = ? and category_id = ? and active = true and deleted_at is null
               and transaction_type = 'TRANSFER'
            """,
            Long.class,
            userId,
            categoryId);
    if (transferRules != null && transferRules > 0) {
      throw natureConflict();
    }
  }

  /** Valida a reassociação em massa feita ao desativar uma categoria. */
  void validateReassignment(UUID userId, UUID fromCategoryId, CategoryKind targetKind) {
    CategoryKind currentKind = currentKind(userId, fromCategoryId);
    if (isIncomeOrExpense(targetKind)
        || (currentKind == CategoryKind.TRANSFER && targetKind != CategoryKind.TRANSFER)) {
      validateTransactions(userId, fromCategoryId, currentKind == CategoryKind.TRANSFER);
    }
  }

  /**
   * Valida a desativação sem destino. Como a categoria de transferência é o marcador de natureza,
   * removê-la de uma perna importada (DEBIT/CREDIT não confirmada) permitiria classificá-la como
   * receita/despesa depois, sem passar pela reconciliação.
   */
  void validateRemoval(UUID userId, UUID categoryId) {
    if (currentKind(userId, categoryId) != CategoryKind.TRANSFER) {
      return;
    }
    List<Movement> movements = movements(userId, categoryId);
    for (Movement movement : movements) {
      boolean independentlyProtected =
          "TRANSFER".equals(movement.type()) || "MATCHED".equals(movement.reconciliationState());
      if (!independentlyProtected) {
        throw natureConflict();
      }
    }
  }

  private CategoryKind currentKind(UUID userId, UUID categoryId) {
    String kind =
        jdbcTemplate.query(
            "select kind from category where user_id = ? and id = ?",
            rs -> rs.next() ? rs.getString("kind") : null,
            userId,
            categoryId);
    return kind == null ? null : CategoryKind.valueOf(kind);
  }

  private void validateTransactions(UUID userId, UUID categoryId, boolean categoryIsTransfer) {
    for (Movement movement : movements(userId, categoryId)) {
      if (categoryIsTransfer || protectedMovement(userId, movement)) {
        throw natureConflict();
      }
    }
  }

  private List<Movement> movements(UUID userId, UUID categoryId) {
    return jdbcTemplate.query(
        """
        select id, type, description_effective_enc, reconciliation_state
          from transaction
         where user_id = ? and category_id = ?
        """,
        (rs, rowNum) ->
            new Movement(
                rs.getObject("id", UUID.class),
                rs.getString("type"),
                rs.getString("reconciliation_state"),
                rs.getBytes("description_effective_enc")),
        userId,
        categoryId);
  }

  private boolean protectedMovement(UUID userId, Movement movement) {
    if ("TRANSFER".equals(movement.type()) || "MATCHED".equals(movement.reconciliationState())) {
      return true;
    }
    if (!"DEBIT".equals(movement.type())) {
      return false;
    }
    String description =
        encryptedValueReader
            .tryRead(
                userId,
                "transaction",
                "description_effective",
                movement.id(),
                movement.descriptionEffectiveEnc())
            .orElse(null);
    if (description == null) {
      // Sem conseguir ler a descrição não é possível afastar pagamento de fatura; recusa.
      return true;
    }
    return CategoryTaxonomy.isCardInvoicePaymentDescription(description);
  }

  private static boolean isIncomeOrExpense(CategoryKind kind) {
    return kind == CategoryKind.INCOME || kind == CategoryKind.EXPENSE;
  }

  private static ApiException natureConflict() {
    return new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCode.CATEGORY_NATURE_CONFLICT,
        "A categoria não é compatível com transferências ou pagamentos de fatura.");
  }

  private record Movement(
      UUID id, String type, String reconciliationState, byte[] descriptionEffectiveEnc) {}
}
