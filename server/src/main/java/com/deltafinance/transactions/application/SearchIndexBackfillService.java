package com.deltafinance.transactions.application;

import com.deltafinance.shared.crypto.IndexHmacService;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.config.SearchProperties;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Backfill do índice de busca em lotes, com lease e checkpoint por usuário.
 *
 * <p>Não bloqueia a lista, não usa endpoint HTTP e preserva o checkpoint em pausa/falha. Cada
 * transação é reindexada de forma idempotente; interromper e retomar não duplica nem omite tokens.
 * {@code FULL} só é registrado após conferir a contagem final de transações.
 */
@Service
public class SearchIndexBackfillService {

  private static final org.slf4j.Logger LOG =
      org.slf4j.LoggerFactory.getLogger(SearchIndexBackfillService.class);
  private static final String WORKER_PREFIX = "search-backfill-";

  private final JdbcTemplate jdbcTemplate;
  private final TransactionRepository transactionRepository;
  private final TransactionSearchIndexService indexService;
  private final SearchIndexStateService stateService;
  private final IndexHmacService hmacService;
  private final SearchProperties properties;
  private final Clock clock;
  private final TransactionTemplate transactionTemplate;
  private final SearchMetrics metrics;
  private final String workerId = WORKER_PREFIX + UUID.randomUUID();

  public SearchIndexBackfillService(
      JdbcTemplate jdbcTemplate,
      TransactionRepository transactionRepository,
      TransactionSearchIndexService indexService,
      SearchIndexStateService stateService,
      IndexHmacService hmacService,
      SearchProperties properties,
      Clock clock,
      PlatformTransactionManager transactionManager,
      SearchMetrics metrics) {
    this.jdbcTemplate = jdbcTemplate;
    this.transactionRepository = transactionRepository;
    this.indexService = indexService;
    this.stateService = stateService;
    this.hmacService = hmacService;
    this.properties = properties;
    this.clock = clock;
    this.transactionTemplate = new TransactionTemplate(transactionManager);
    this.metrics = metrics;
  }

  /** Executa até {@code max-batches-per-tick}; retorna quantos lotes processou. */
  public int runTick() {
    if (!properties.isBackfillEnabled()) {
      pauseWithoutLease();
      return 0;
    }
    ensureStates();
    int batches = 0;
    long started = System.nanoTime();
    for (int index = 0; index < properties.getMaxBatchesPerTick(); index++) {
      if (!processOneBatch()) {
        break;
      }
      batches++;
    }
    metrics.batches(batches, java.time.Duration.ofNanos(System.nanoTime() - started));
    return batches;
  }

  /** Processa um único lote; retorna {@code false} quando não há usuário elegível. */
  public boolean processOneBatch() {
    Claim claim;
    try {
      claim = claimNextUser();
    } catch (RuntimeException failure) {
      // Sem claim não há usuário para registrar; o scheduler tenta novamente no próximo tick.
      LOG.debug("Falha sanitizada ao reservar usuário para o backfill");
      return false;
    }
    if (claim == null) {
      return false;
    }
    try {
      processBatch(claim);
      return true;
    } catch (RuntimeException failure) {
      stateService.recordFailure(claim.userId(), "BACKFILL_FAILED");
      metrics.failure();
      metrics.coverage("DEGRADED");
      releaseLease(claim.userId());
      return false;
    }
  }

  /**
   * Marca como PAUSED os estados em andamento quando a flag operacional é desligada. O checkpoint
   * permanece e a retomada reutiliza o mesmo cursor; não há worker segurando o lease neste caminho.
   */
  private void pauseWithoutLease() {
    jdbcTemplate.update(
        "update transaction_search_index_state"
            + " set status = 'PAUSED', lease_owner = null, lease_until = null, updated_at = ?"
            + " where status in ('RUNNING', 'REBUILDING') and lease_owner is null",
        Timestamp.from(clock.now()));
  }

  /** Marca como PAUSED os estados ainda presos a este worker (shutdown gracioso). */
  public void pauseOwned() {
    jdbcTemplate.update(
        "update transaction_search_index_state"
            + " set status = 'PAUSED', lease_owner = null, lease_until = null, updated_at = ?"
            + " where (lease_owner = ? or lease_owner is null)"
            + " and status in ('RUNNING', 'REBUILDING')",
        Timestamp.from(clock.now()),
        workerId);
  }

  @SuppressWarnings("unused")
  public String workerId() {
    return workerId;
  }

  private void ensureStates() {
    jdbcTemplate.update(
        """
        insert into transaction_search_index_state
            (user_id, status, key_version, key_fingerprint, processed_count, total_count, updated_at, version)
        select u.id, 'PENDING', ?, ?, 0, 0, ?, 0 from app_user u
        on conflict (user_id) do nothing
        """,
        hmacService.activeKeyVersion(),
        hmacService.indexFingerprint(hmacService.activeKeyVersion()),
        Timestamp.from(clock.now()));
  }

  private Claim claimNextUser() {
    return transactionTemplate.execute(
        status -> {
          List<Claim> rows =
              jdbcTemplate.query(
                  """
                  select user_id, status, key_version, key_fingerprint, cursor_created_at, cursor_id,
                         processed_count, total_count
                    from transaction_search_index_state
                   where (status in ('PENDING', 'RUNNING', 'PAUSED', 'DEGRADED', 'FAILED', 'REBUILDING')
                          or (status = 'COMPLETED' and key_version <> ?))
                     and (lease_until is null or lease_until < now() or lease_owner = ?)
                   order by updated_at asc
                   limit 1
                   for update skip locked
                  """,
                  (rs, rowNum) ->
                      new Claim(
                          rs.getObject("user_id", UUID.class),
                          rs.getString("status"),
                          rs.getInt("key_version"),
                          rs.getString("key_fingerprint"),
                          instant(rs.getTimestamp("cursor_created_at")),
                          rs.getObject("cursor_id", UUID.class),
                          rs.getLong("processed_count"),
                          rs.getLong("total_count")),
                  hmacService.activeKeyVersion(),
                  workerId);
          if (rows.isEmpty()) {
            return null;
          }
          Claim row = rows.getFirst();
          int activeVersion = hmacService.activeKeyVersion();
          long total = transactionRepository.countByUserId(row.userId());
          String activeFingerprint = hmacService.indexFingerprint(activeVersion);
          boolean fingerprintMismatch =
              row.keyFingerprint() == null || !row.keyFingerprint().equals(activeFingerprint);
          boolean keyRotation = row.keyVersion() != activeVersion;
          boolean rebuilding =
              keyRotation || fingerprintMismatch || "REBUILDING".equals(row.status());
          // Uma reconstrução já iniciada tem checkpoint e precisa continuar dele. Só reinicia
          // quando a versão da chave mudou, o fingerprint não confere ou o estado foi resetado
          // explicitamente.
          boolean reset =
              keyRotation
                  || fingerprintMismatch
                  || (rebuilding
                      && row.cursorCreatedAt() == null
                      && row.cursorId() == null
                      && row.processedCount() == 0);
          Instant nextCursorCreatedAt = reset ? null : row.cursorCreatedAt();
          UUID nextCursorId = reset ? null : row.cursorId();
          long nextProcessed = reset ? 0L : row.processedCount();
          jdbcTemplate.update(
              """
              update transaction_search_index_state
                 set status = ?, key_version = ?, key_fingerprint = ?, cursor_created_at = ?, cursor_id = ?,
                     processed_count = ?, total_count = ?, lease_owner = ?, lease_until = ?,
                     started_at = coalesce(started_at, ?), completed_at = null,
                     last_error_code = null, updated_at = ?, version = version + 1
               where user_id = ?
              """,
              rebuilding ? "REBUILDING" : "RUNNING",
              activeVersion,
              activeFingerprint,
              nextCursorCreatedAt == null ? null : Timestamp.from(nextCursorCreatedAt),
              nextCursorId,
              nextProcessed,
              total,
              workerId,
              Timestamp.from(clock.now().plus(properties.getLease())),
              Timestamp.from(clock.now()),
              Timestamp.from(clock.now()),
              row.userId());
          return new Claim(
              row.userId(),
              rebuilding ? "REBUILDING" : "RUNNING",
              activeVersion,
              activeFingerprint,
              nextCursorCreatedAt,
              nextCursorId,
              nextProcessed,
              total);
        });
  }

  private void processBatch(Claim claim) {
    long total = transactionRepository.countByUserId(claim.userId());
    List<UUID> ids = nextBatch(claim);
    long processed = claim.processedCount();
    Instant cursorCreatedAt = claim.cursorCreatedAt();
    UUID cursorId = claim.cursorId();

    if (!ids.isEmpty()) {
      for (Transaction transaction :
          transactionRepository.findByUserIdAndIdIn(claim.userId(), ids)) {
        indexService.reindex(transaction);
      }
      Transaction last = latest(claim.userId(), ids);
      if (last != null) {
        cursorCreatedAt = last.getCreatedAt();
        cursorId = last.getId();
      }
      processed += ids.size();
    }

    jdbcTemplate.update(
        "update transaction_search_index_state"
            + " set processed_count = ?, total_count = ?, cursor_created_at = ?, cursor_id = ?,"
            + " lease_owner = null, lease_until = null, updated_at = ?, version = version + 1"
            + " where user_id = ?",
        processed,
        total,
        cursorCreatedAt == null ? null : Timestamp.from(cursorCreatedAt),
        cursorId,
        Timestamp.from(clock.now()),
        claim.userId());

    long indexed = indexedTransactions(claim.userId(), claim.keyVersion());
    if (ids.isEmpty()) {
      if (indexed >= total) {
        stateService.markCompleted(claim.userId(), total, total);
        cleanupOldVersions(claim.userId());
        metrics.coverage("COMPLETED");
      } else {
        // Reinicia a varredura para capturar linhas que possam ter ficado para trás; a
        // reindexação é idempotente.
        jdbcTemplate.update(
            "update transaction_search_index_state"
                + " set cursor_created_at = null, cursor_id = null, processed_count = 0,"
                + " total_count = ?, updated_at = ?, version = version + 1 where user_id = ?",
            total,
            Timestamp.from(clock.now()),
            claim.userId());
      }
    } else if (processed >= total && indexed >= total) {
      stateService.markCompleted(claim.userId(), total, total);
      cleanupOldVersions(claim.userId());
      metrics.coverage("COMPLETED");
    }
  }

  private void cleanupOldVersions(UUID userId) {
    // Após a conferência final, todas as transações já têm tokens da versão ativa; versões
    // anteriores podem ser removidas sem perder resultado.
    jdbcTemplate.update(
        "delete from transaction_search_token where user_id = ? and key_version <> ?",
        userId,
        hmacService.activeKeyVersion());
  }

  private List<UUID> nextBatch(Claim claim) {
    if (claim.cursorCreatedAt() == null || claim.cursorId() == null) {
      return jdbcTemplate.query(
          "select id from transaction where user_id = ? order by created_at asc, id asc limit ?",
          (rs, rowNum) -> rs.getObject("id", UUID.class),
          claim.userId(),
          properties.getBatchSize());
    }
    return jdbcTemplate.query(
        "select id from transaction where user_id = ?"
            + " and (created_at, id) > (?, ?) order by created_at asc, id asc limit ?",
        (rs, rowNum) -> rs.getObject("id", UUID.class),
        claim.userId(),
        Timestamp.from(claim.cursorCreatedAt()),
        claim.cursorId(),
        properties.getBatchSize());
  }

  private Transaction latest(UUID userId, List<UUID> ids) {
    List<Transaction> rows = transactionRepository.findByUserIdAndIdIn(userId, ids);
    return rows.stream()
        .max(
            java.util.Comparator.comparing(Transaction::getCreatedAt)
                .thenComparing(Transaction::getId))
        .orElse(null);
  }

  private long indexedTransactions(UUID userId, int keyVersion) {
    Long count =
        jdbcTemplate.queryForObject(
            "select count(distinct transaction_id) from transaction_search_token"
                + " where user_id = ? and key_version = ?",
            Long.class,
            userId,
            keyVersion);
    return count == null ? 0 : count;
  }

  private void releaseLease(UUID userId) {
    jdbcTemplate.update(
        "update transaction_search_index_state set lease_owner = null, lease_until = null,"
            + " updated_at = ? where user_id = ? and lease_owner = ?",
        Timestamp.from(clock.now()),
        userId,
        workerId);
  }

  private static Instant instant(Timestamp value) {
    return value == null ? null : value.toInstant();
  }

  private record Claim(
      UUID userId,
      String status,
      int keyVersion,
      String keyFingerprint,
      Instant cursorCreatedAt,
      UUID cursorId,
      long processedCount,
      long totalCount) {}
}
