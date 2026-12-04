package com.deltafinance.transactions.application;

import com.deltafinance.categories.application.CategoryTaxonomy;
import java.math.BigDecimal;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Revisão material por titular e lançamento.
 *
 * <p>Colunas em claro são observadas por gatilhos do banco. Valor efetivo e descrição são cifrados,
 * então quem os altera compara o texto em claro aqui, na mesma transação da escrita. A revisão
 * sobrevive ao retorno do fato ao valor original e à exclusão física.
 */
@Service
public class TransactionMaterialRevisionService {

  private final JdbcTemplate jdbcTemplate;

  public TransactionMaterialRevisionService(JdbcTemplate jdbcTemplate) {
    this.jdbcTemplate = jdbcTemplate;
  }

  /** Lançamentos sem linha estão na revisão de base zero. */
  public Map<UUID, Long> revisions(UUID userId, Collection<UUID> transactionIds) {
    Map<UUID, Long> result = new HashMap<>();
    if (transactionIds.isEmpty()) {
      return result;
    }
    jdbcTemplate.query(
        "select transaction_id, revision from transaction_material_revision"
            + " where user_id = ? and transaction_id = any(?)",
        row -> {
          result.put(row.getObject("transaction_id", UUID.class), row.getLong("revision"));
        },
        userId,
        transactionIds.toArray(UUID[]::new));
    return result;
  }

  /**
   * Avança a revisão quando o valor muda ou a descrição muda a natureza econômica.
   *
   * <p>{@code null} em um par significa campo preservado. Descrição com a mesma natureza e
   * reimportação idêntica não avançam.
   */
  void recordEncryptedChange(
      UUID userId,
      UUID transactionId,
      String previousAmount,
      String nextAmount,
      String previousDescription,
      String nextDescription) {
    boolean amountChanged =
        previousAmount != null
            && new BigDecimal(previousAmount).compareTo(new BigDecimal(nextAmount)) != 0;
    boolean natureChanged =
        previousDescription != null
            && (CategoryTaxonomy.isInternalTransferDescription(previousDescription)
                    != CategoryTaxonomy.isInternalTransferDescription(nextDescription)
                || CardPaymentDescription.looksLikeBillPayment(previousDescription)
                    != CardPaymentDescription.looksLikeBillPayment(nextDescription));
    if (amountChanged || natureChanged) {
      jdbcTemplate.query(
          "select bump_transaction_material_revision(?, ?)", row -> {}, userId, transactionId);
    }
  }
}
