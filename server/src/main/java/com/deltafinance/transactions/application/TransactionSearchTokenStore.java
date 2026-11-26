package com.deltafinance.transactions.application;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Persistência JDBC da projeção de busca.
 *
 * <p>Sem entidade JPA e sem log de token. Escrita em lote por transação; leitura por {@code
 * (user_id, key_version, token_kind, token_hmac)}. Nenhum método retorna texto.
 */
@Repository
public class TransactionSearchTokenStore {

  private final JdbcTemplate jdbcTemplate;
  private final com.deltafinance.shared.time.Clock clock;

  public TransactionSearchTokenStore(
      JdbcTemplate jdbcTemplate, com.deltafinance.shared.time.Clock clock) {
    this.jdbcTemplate = jdbcTemplate;
    this.clock = clock;
  }

  /**
   * Substitui todos os tokens de uma transação pela versão de chave informada.
   *
   * <p>Idempotente: apaga todas as versões antes de inserir e usa {@code on conflict do nothing}
   * como salvaguarda. Apagar versões antigas evita que uma correção de descrição durante a rotação
   * continue casando com o texto anterior.
   */
  public void replaceForTransaction(
      UUID userId, UUID transactionId, int keyVersion, Collection<SearchToken> tokens) {
    deleteByTransaction(userId, transactionId);
    if (tokens == null || tokens.isEmpty()) {
      return;
    }
    Instant now = clock.now();
    List<Object[]> rows = new ArrayList<>(tokens.size());
    for (SearchToken token : tokens) {
      rows.add(
          new Object[] {
            UUID.randomUUID(),
            userId,
            transactionId,
            token.fieldSource().name(),
            token.tokenKind().name(),
            token.tokenHmac(),
            keyVersion,
            Timestamp.from(now)
          });
    }
    jdbcTemplate.batchUpdate(
        """
        insert into transaction_search_token
            (id, user_id, transaction_id, field_source, token_kind, token_hmac, key_version, created_at)
        values (?, ?, ?, ?, ?, ?, ?, ?)
        on conflict (user_id, transaction_id, field_source, token_kind, token_hmac, key_version)
        do nothing
        """,
        rows);
  }

  public void deleteByTransaction(UUID userId, UUID transactionId) {
    jdbcTemplate.update(
        "delete from transaction_search_token where user_id = ? and transaction_id = ?",
        userId,
        transactionId);
  }

  /** IDs de transações que possuem o token HMAC informado. */
  public List<UUID> findTransactionIds(
      UUID userId, int keyVersion, SearchTokenKind kind, byte[] tokenHmac) {
    return jdbcTemplate.query(
        "select distinct transaction_id from transaction_search_token"
            + " where user_id = ? and key_version = ? and token_kind = ? and token_hmac = ?",
        (rs, rowNum) -> rs.getObject("transaction_id", UUID.class),
        userId,
        keyVersion,
        kind.name(),
        tokenHmac);
  }

  public long countByTransaction(UUID userId, UUID transactionId) {
    Long count =
        jdbcTemplate.queryForObject(
            "select count(*) from transaction_search_token"
                + " where user_id = ? and transaction_id = ?",
            Long.class,
            userId,
            transactionId);
    return count == null ? 0 : count;
  }

  /** Indica se o usuário tem alguma linha de índice utilizável. */
  public boolean hasAnyTokens(UUID userId) {
    Boolean exists =
        jdbcTemplate.queryForObject(
            "select exists (select 1 from transaction_search_token where user_id = ?)",
            Boolean.class,
            userId);
    return Boolean.TRUE.equals(exists);
  }

  /** Remove tokens de versões que já não estão disponíveis no key ring. */
  public int deleteVersionsOutside(UUID userId, Collection<Integer> keepVersions) {
    if (keepVersions == null || keepVersions.isEmpty()) {
      return jdbcTemplate.update("delete from transaction_search_token where user_id = ?", userId);
    }
    String placeholders = String.join(",", java.util.Collections.nCopies(keepVersions.size(), "?"));
    List<Object> args = new ArrayList<>();
    args.add(userId);
    args.addAll(keepVersions);
    return jdbcTemplate.update(
        "delete from transaction_search_token where user_id = ?"
            + " and key_version not in ("
            + placeholders
            + ")",
        args.toArray());
  }
}
