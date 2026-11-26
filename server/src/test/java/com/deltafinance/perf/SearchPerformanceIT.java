package com.deltafinance.perf;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.IndexHmacService;
import com.deltafinance.shared.pagination.PageRequest;
import com.deltafinance.support.PostgresTestBase;
import com.deltafinance.support.TestDataFactory;
import com.deltafinance.support.TwoUserFixture.TestUser;
import com.deltafinance.transactions.api.CategoryBatchPreviewRequest;
import com.deltafinance.transactions.api.CategoryBatchView;
import com.deltafinance.transactions.application.CategoryBatchService;
import com.deltafinance.transactions.application.SearchCriteria;
import com.deltafinance.transactions.application.TransactionSearchQueryService;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * Evidência de performance F04 (T112). Executar com {@code -Df04.perf=true
 * -Dtest=SearchPerformanceIT}.
 *
 * <p>Semeia 10.000 transações sintéticas e mede a primeira página da busca e o preview de lote. Não
 * faz parte do gate normal; os limites funcionais continuam cobertos pelos ITs.
 */
@EnabledIfSystemProperty(named = "f04.perf", matches = "true")
@org.springframework.test.context.TestPropertySource(properties = "delta.search.query-timeout=30s")
class SearchPerformanceIT extends PostgresTestBase {

  private static final int TOTAL = 10_000;

  @Autowired private CryptoService cryptoService;
  @Autowired private IndexHmacService hmacService;
  @Autowired private TransactionSearchQueryService searchQueryService;
  @Autowired private CategoryBatchService batchService;
  @Autowired private PasswordEncoder passwordEncoder;

  @Test
  void medeBuscaEPreviewDeLoteEmDezMilTransacoes() throws Exception {
    TestUser user = TestDataFactory.createUser(jdbcTemplate, passwordEncoder, "perf.f04");
    UUID categoryId = createCategory(user.id());
    UUID accountId = createAccount(user.id());
    UUID ruleId = createRule(user.id(), accountId, categoryId);
    Timestamp now = Timestamp.from(Instant.now());
    seedTransactions(user.id(), accountId, categoryId, now);
    seedIndex(user.id(), now);
    jdbcTemplate.execute("analyze transaction");
    jdbcTemplate.execute("analyze transaction_search_token");
    jdbcTemplate.execute("analyze transaction_search_index_state");

    SearchCriteria criteria =
        new SearchCriteria(
            List.of("mercado", "compra"),
            false,
            null,
            null,
            false,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null);

    // Aquecimento (JIT/connection) sem contar na amostra.
    searchQueryService.search(user.id(), PageRequest.of(50, null), criteria);

    List<Long> searchNanos = new ArrayList<>();
    for (int run = 0; run < 10; run++) {
      long start = System.nanoTime();
      TransactionSearchQueryService.SearchResult result =
          searchQueryService.search(user.id(), PageRequest.of(50, null), criteria);
      long elapsed = System.nanoTime() - start;
      searchNanos.add(elapsed);
      assertThat(result.items()).hasSize(50);
      assertThat(result.total()).isEqualTo(TOTAL);
    }
    long average = searchNanos.stream().mapToLong(Long::longValue).sum() / searchNanos.size();
    long p95 =
        searchNanos.stream().sorted().toList().get((int) Math.ceil(searchNanos.size() * 0.95) - 1);

    int keyVersion = hmacService.activeKeyVersion();
    byte[] purchase = hmacService.searchToken(user.id(), keyVersion, "compra");
    byte[] market = hmacService.searchToken(user.id(), keyVersion, "mercado");
    long sqlStart = System.nanoTime();
    Long sqlCount =
        jdbcTemplate.queryForObject(
            """
            select count(*) from transaction t
             where t.user_id = ?
               and exists (select 1 from transaction_search_token st
                            where st.user_id = t.user_id and st.transaction_id = t.id
                              and st.key_version = ? and st.token_kind = 'EXACT'
                              and st.token_hmac = ?)
               and exists (select 1 from transaction_search_token st
                            where st.user_id = t.user_id and st.transaction_id = t.id
                              and st.key_version = ? and st.token_kind = 'EXACT'
                              and st.token_hmac = ?)
            """,
            Long.class,
            user.id(),
            keyVersion,
            purchase,
            keyVersion,
            market);
    long sqlMillis = (System.nanoTime() - sqlStart) / 1_000_000;
    assertThat(sqlCount).isEqualTo(TOTAL);

    CategoryBatchPreviewRequest previewRequest =
        new CategoryBatchPreviewRequest(
            "ALL_FILTER",
            categoryId,
            null,
            null,
            null,
            null,
            null,
            false,
            null,
            null,
            null,
            null,
            null,
            "BRL",
            null,
            null,
            null,
            null,
            false,
            null);
    long batchStart = System.nanoTime();
    CategoryBatchView preview = batchService.preview(user.id(), previewRequest);
    long batchMillis = (System.nanoTime() - batchStart) / 1_000_000;
    assertThat(preview.candidateCount()).isEqualTo(TOTAL);

    CategoryBatchPreviewRequest rulePreviewRequest =
        new CategoryBatchPreviewRequest(
            "RULE",
            categoryId,
            null,
            null,
            ruleId,
            null,
            null,
            false,
            null,
            null,
            null,
            null,
            null,
            "BRL",
            null,
            null,
            null,
            null,
            false,
            null);
    long ruleBatchStart = System.nanoTime();
    CategoryBatchView rulePreview = batchService.preview(user.id(), rulePreviewRequest);
    long ruleBatchMillis = (System.nanoTime() - ruleBatchStart) / 1_000_000;
    assertThat(rulePreview.candidateCount()).isEqualTo(TOTAL);

    System.out.printf("F04_PERF searchFirstPageAvgMs=%.1f%n", average / 1_000_000.0);
    System.out.printf("F04_PERF searchFirstPageP95Ms=%.1f%n", p95 / 1_000_000.0);
    System.out.printf("F04_PERF searchCountSqlMs=%d%n", sqlMillis);
    System.out.printf("F04_PERF batchPreview10kMs=%d%n", batchMillis);
    System.out.printf("F04_PERF batchRulePreview10kMs=%d%n", ruleBatchMillis);
    System.out.printf(
        "F04_PERF tokens=%d categories=%d%n",
        jdbcTemplate.queryForObject(
            "select count(*) from transaction_search_token where user_id = ?",
            Long.class,
            user.id()),
        TOTAL);
  }

  private UUID createRule(UUID userId, UUID accountId, UUID categoryId) {
    UUID id = UUID.randomUUID();
    Timestamp now = Timestamp.from(Instant.now());
    jdbcTemplate.update(
        """
        insert into categorization_rule
          (id, user_id, name_enc, matcher_kind, matcher_value_enc, category_id, account_id,
           transaction_type, priority, definition_version, active, created_at, updated_at, version)
        values (?, ?, ?, null, null, ?, ?, null, 500, 1, true, ?, ?, 0)
        """,
        id,
        userId,
        cryptoService.encrypt(
            "Regra performance", new CryptoContext(userId, "categorization_rule", "name", id)),
        categoryId,
        accountId,
        now,
        now);
    return id;
  }

  private UUID createCategory(UUID userId) {
    UUID id = UUID.randomUUID();
    Timestamp now = Timestamp.from(Instant.now());
    jdbcTemplate.update(
        """
        insert into category
          (id, user_id, name_enc, normalized_name_hash, kind, active, created_at, updated_at, version)
        values (?, ?, ?, ?, 'EXPENSE', true, ?, ?, 0)
        """,
        id,
        userId,
        cryptoService.encrypt(
            "Categoria performance", new CryptoContext(userId, "category", "name", id)),
        new byte[32],
        now,
        now);
    return id;
  }

  private UUID createAccount(UUID userId) {
    UUID id = UUID.randomUUID();
    Timestamp now = Timestamp.from(Instant.now());
    jdbcTemplate.update(
        """
        insert into financial_account
          (id, user_id, origin, type, alias_enc, display_name_enc, currency, status,
           created_at, updated_at, version)
        values (?, ?, 'MANUAL', 'CASH', ?, ?, 'BRL', 'ACTIVE', ?, ?, 0)
        """,
        id,
        userId,
        cryptoService.encrypt(
            "Conta performance", new CryptoContext(userId, "financial_account", "alias", id)),
        cryptoService.encrypt(
            "Conta performance",
            new CryptoContext(userId, "financial_account", "display_name", id)),
        now,
        now);
    return id;
  }

  private void seedTransactions(UUID userId, UUID accountId, UUID categoryId, Timestamp now) {
    List<Object[]> args = new ArrayList<>(TOTAL);
    LocalDate start = LocalDate.of(2024, 1, 1);
    for (int index = 0; index < TOTAL; index++) {
      UUID id = UUID.randomUUID();
      String description = "Compra mercado sintetica " + index;
      args.add(
          new Object[] {
            id,
            userId,
            accountId,
            categoryId,
            java.sql.Date.valueOf(start.plusDays(index % 700L)),
            cryptoService.encrypt(
                "-10.00", new CryptoContext(userId, "transaction", "amount_source", id)),
            cryptoService.encrypt(
                "-10.00", new CryptoContext(userId, "transaction", "amount_effective", id)),
            cryptoService.encrypt(
                description, new CryptoContext(userId, "transaction", "description_source", id)),
            cryptoService.encrypt(
                description, new CryptoContext(userId, "transaction", "description_effective", id)),
            now,
            now
          });
    }
    jdbcTemplate.batchUpdate(
        """
        insert into transaction
          (id, user_id, account_id, category_id, source, type, status, posted_on, currency,
           amount_source_enc, amount_effective_enc, description_source_enc,
           description_effective_enc, created_at, updated_at, version)
        values (?, ?, ?, ?, 'MANUAL', 'DEBIT', 'POSTED', ?, 'BRL', ?, ?, ?, ?, ?, ?, 0)
        """,
        args);
  }

  private void seedIndex(UUID userId, Timestamp now) {
    int keyVersion = hmacService.activeKeyVersion();
    byte[] purchase = hmacService.searchToken(userId, keyVersion, "compra");
    byte[] market = hmacService.searchToken(userId, keyVersion, "mercado");
    List<UUID> transactionIds =
        jdbcTemplate.queryForList(
            "select id from transaction where user_id = ?", UUID.class, userId);
    List<Object[]> tokens = new ArrayList<>(transactionIds.size() * 2);
    for (UUID transactionId : transactionIds) {
      tokens.add(
          new Object[] {
            UUID.randomUUID(), userId, transactionId, "EXACT", purchase, keyVersion, now
          });
      tokens.add(
          new Object[] {
            UUID.randomUUID(), userId, transactionId, "EXACT", market, keyVersion, now
          });
    }
    jdbcTemplate.batchUpdate(
        """
        insert into transaction_search_token
          (id, user_id, transaction_id, field_source, token_kind, token_hmac, key_version, created_at)
        values (?, ?, ?, 'EFFECTIVE', ?, ?, ?, ?)
        """,
        tokens);
    jdbcTemplate.update(
        """
        insert into transaction_search_index_state
          (user_id, status, key_version, key_fingerprint, processed_count, total_count, completed_at, updated_at, version)
        values (?, 'COMPLETED', ?, ?, ?, ?, ?, ?, 0)
        """,
        userId,
        keyVersion,
        hmacService.indexFingerprint(keyVersion),
        TOTAL,
        TOTAL,
        now,
        now);
  }
}
