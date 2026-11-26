package com.deltafinance.transactions.application;

import com.deltafinance.shared.crypto.IndexHmacService;
import com.deltafinance.shared.time.Clock;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Estado do índice de busca e tradução para {@link SearchCoverage}.
 *
 * <p>Uma linha por usuário. O estado é operacional (IDs, status e contadores), sem PII financeira.
 * As transições nunca expõem {@code FULL} com backfill incompleto ou contagem desatualizada.
 */
@Service
public class SearchIndexStateService {

  private static final String TABLE = "transaction_search_index_state";

  private final JdbcTemplate jdbcTemplate;
  private final IndexHmacService hmacService;
  private final TransactionSearchTokenStore tokenStore;
  private final com.deltafinance.transactions.domain.TransactionRepository transactionRepository;
  private final Clock clock;

  public SearchIndexStateService(
      JdbcTemplate jdbcTemplate,
      IndexHmacService hmacService,
      TransactionSearchTokenStore tokenStore,
      com.deltafinance.transactions.domain.TransactionRepository transactionRepository,
      Clock clock) {
    this.jdbcTemplate = jdbcTemplate;
    this.hmacService = hmacService;
    this.tokenStore = tokenStore;
    this.transactionRepository = transactionRepository;
    this.clock = clock;
  }

  public record State(
      UUID userId,
      String status,
      int keyVersion,
      String keyFingerprint,
      Instant cursorCreatedAt,
      UUID cursorId,
      long processedCount,
      long totalCount,
      String leaseOwner,
      Instant leaseUntil,
      String lastErrorCode,
      Instant startedAt,
      Instant completedAt) {}

  @Transactional
  public void ensureState(UUID userId) {
    jdbcTemplate.update(
        """
        insert into transaction_search_index_state
            (user_id, status, key_version, key_fingerprint, processed_count, total_count, updated_at, version)
        values (?, 'PENDING', ?, ?, 0, ?, ?, 0)
        on conflict (user_id) do nothing
        """,
        userId,
        hmacService.activeKeyVersion(),
        hmacService.indexFingerprint(hmacService.activeKeyVersion()),
        transactionRepository.countByUserId(userId),
        Timestamp.from(clock.now()));
  }

  public SearchCoverage coverage(UUID userId) {
    long total = transactionRepository.countByUserId(userId);
    if (total == 0) {
      return new SearchCoverage(SearchCoverage.FULL, 0, 0);
    }
    State state = findState(userId);
    List<Integer> versions = hmacService.availableIndexVersions(Integer.MAX_VALUE);
    long indexed = countIndexedTransactions(userId, versions);
    if (state == null) {
      return new SearchCoverage(SearchCoverage.UNKNOWN, indexed, total);
    }
    if (SearchCoverage.REBUILDING.equals(state.status())) {
      return new SearchCoverage(SearchCoverage.REBUILDING, indexed, total);
    }
    // Falha de indexação sem nenhum token utilizável torna a busca indisponível; com tokens, a
    // cobertura parcial continua explícita em vez de esconder o histórico já indexado (FR-020).
    boolean indexFailed = "FAILED".equals(state.status()) || "DEGRADED".equals(state.status());
    if (indexFailed && !tokenStore.hasAnyTokens(userId)) {
      return new SearchCoverage(SearchCoverage.UNAVAILABLE, 0, total);
    }
    boolean activeVersion = state.keyVersion() == hmacService.activeKeyVersion();
    if (activeVersion) {
      String activeFingerprint = hmacService.indexFingerprint(hmacService.activeKeyVersion());
      boolean fingerprintMismatch =
          state.keyFingerprint() == null || !state.keyFingerprint().equals(activeFingerprint);
      if (fingerprintMismatch) {
        // Estado restaurado com o mesmo número de versão, mas material de chave diferente, não
        // pode ser anunciado como FULL: a consulta produziria HMACs que não casam com os tokens.
        if ("COMPLETED".equals(state.status())) {
          recordFailure(userId, "KEY_FINGERPRINT_MISMATCH");
        }
        return new SearchCoverage(SearchCoverage.PARTIAL, Math.min(indexed, total), total);
      }
    }
    if ("COMPLETED".equals(state.status())
        && activeVersion
        && state.completedAt() != null
        && indexed >= total) {
      // Nova transação indexada após a conclusão: confere e atualiza a contagem final uma vez,
      // mantendo processed_count == total_count antes de expor FULL.
      if (state.processedCount() < total || state.totalCount() != total) {
        markCompleted(userId, total, total);
      }
      return new SearchCoverage(SearchCoverage.FULL, total, total);
    }
    if ("COMPLETED".equals(state.status()) && activeVersion && indexed < total) {
      // Estado concluído com tokens ausentes (restore parcial, remoção manual ou crash entre
      // persistência e indexação) precisa voltar à fila do backfill em vez de ficar PARTIAL para
      // sempre.
      recordFailure(userId, "INDEX_INCOMPLETE");
    }
    return new SearchCoverage(SearchCoverage.PARTIAL, Math.min(indexed, total), total);
  }

  public State findState(UUID userId) {
    List<State> rows =
        jdbcTemplate.query(
            "select * from transaction_search_index_state where user_id = ?",
            (rs, rowNum) ->
                new State(
                    rs.getObject("user_id", UUID.class),
                    rs.getString("status"),
                    rs.getInt("key_version"),
                    rs.getString("key_fingerprint"),
                    instant(rs.getTimestamp("cursor_created_at")),
                    rs.getObject("cursor_id", UUID.class),
                    rs.getLong("processed_count"),
                    rs.getLong("total_count"),
                    rs.getString("lease_owner"),
                    instant(rs.getTimestamp("lease_until")),
                    rs.getString("last_error_code"),
                    instant(rs.getTimestamp("started_at")),
                    instant(rs.getTimestamp("completed_at"))),
            userId);
    return rows.isEmpty() ? null : rows.getFirst();
  }

  @Transactional(propagation = org.springframework.transaction.annotation.Propagation.REQUIRES_NEW)
  public void recordFailure(UUID userId, String code) {
    jdbcTemplate.update(
        "insert into transaction_search_index_state"
            + " (user_id, status, key_version, key_fingerprint, processed_count, total_count, last_error_code,"
            + " updated_at, version) values (?, 'DEGRADED', ?, ?, 0, ?, ?, ?, 0)"
            + " on conflict (user_id) do update set status = 'DEGRADED',"
            + " last_error_code = excluded.last_error_code, lease_owner = null, lease_until = null,"
            + " completed_at = null,"
            + " updated_at = excluded.updated_at, version = transaction_search_index_state.version + 1",
        userId,
        hmacService.activeKeyVersion(),
        hmacService.indexFingerprint(hmacService.activeKeyVersion()),
        transactionRepository.countByUserId(userId),
        sanitize(code),
        Timestamp.from(clock.now()));
  }

  public void markRebuilding(UUID userId, int keyVersion) {
    ensureState(userId);
    jdbcTemplate.update(
        "update transaction_search_index_state"
            + " set status = 'REBUILDING', key_version = ?, key_fingerprint = ?, cursor_created_at = null,"
            + " cursor_id = null, processed_count = 0, total_count = ?, completed_at = null,"
            + " started_at = ?, updated_at = ?, version = version + 1 where user_id = ?",
        keyVersion,
        hmacService.indexFingerprint(keyVersion),
        transactionRepository.countByUserId(userId),
        Timestamp.from(clock.now()),
        Timestamp.from(clock.now()),
        userId);
  }

  public void markCompleted(UUID userId, long processedCount, long totalCount) {
    ensureState(userId);
    Timestamp now = Timestamp.from(clock.now());
    jdbcTemplate.update(
        "update transaction_search_index_state"
            + " set status = 'COMPLETED', processed_count = ?, total_count = ?, key_fingerprint = ?,"
            + " cursor_created_at = null, cursor_id = null, completed_at = ?,"
            + " lease_owner = null, lease_until = null, last_error_code = null,"
            + " updated_at = ?, version = version + 1 where user_id = ?",
        processedCount,
        totalCount,
        hmacService.indexFingerprint(hmacService.activeKeyVersion()),
        now,
        now,
        userId);
  }

  private long countIndexedTransactions(UUID userId, List<Integer> versions) {
    if (versions.isEmpty()) {
      return 0;
    }
    String placeholders = String.join(",", java.util.Collections.nCopies(versions.size(), "?"));
    java.util.List<Object> args = new java.util.ArrayList<>();
    args.add(userId);
    args.addAll(versions);
    Long count =
        jdbcTemplate.queryForObject(
            "select count(distinct transaction_id) from transaction_search_token"
                + " where user_id = ? and key_version in ("
                + placeholders
                + ")",
            Long.class,
            args.toArray());
    return count == null ? 0 : count;
  }

  private static Instant instant(Timestamp timestamp) {
    return timestamp == null ? null : timestamp.toInstant();
  }

  private static String sanitize(String code) {
    if (code == null || code.isBlank()) {
      return "SEARCH_INDEX_FAILED";
    }
    String sanitized = code.replaceAll("[^A-Za-z0-9_]", "_");
    return sanitized.length() > 64 ? sanitized.substring(0, 64) : sanitized;
  }
}
