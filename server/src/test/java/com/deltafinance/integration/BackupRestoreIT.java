package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoException;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.KeyRing;
import com.deltafinance.support.PostgresTestBase;
import com.deltafinance.support.TestDataFactory;
import com.deltafinance.support.TwoUserFixture.TestUser;
import com.deltafinance.transactions.application.SearchCoverage;
import com.deltafinance.transactions.application.SearchIndexBackfillService;
import com.deltafinance.transactions.application.SearchIndexStateService;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.testcontainers.containers.Container.ExecResult;

/**
 * Ensaio de backup/restauração em banco limpo (T175).
 *
 * <p>Gera um dump com {@code pg_dump -Fc}, restaura em um banco vazio e prova que (a) as contagens
 * e o histórico Flyway sobrevivem, (b) os campos protegidos continuam cifrados e (c) sem o key ring
 * correto o conteúdo não é legível.
 */
class BackupRestoreIT extends PostgresTestBase {

  private static final String RESTORE_DB = "delta_restore_check";
  private static final String PLAINTEXT = "Categoria sigilosa de backup";
  private static final String DUMP_FILE = "/tmp/delta-backup-check.dump";

  @Autowired private CryptoService cryptoService;
  @Autowired private PasswordEncoder passwordEncoder;
  @Autowired private SearchIndexStateService searchIndexStateService;
  @Autowired private SearchIndexBackfillService searchIndexBackfillService;
  @Autowired private com.deltafinance.shared.crypto.IndexHmacService hmacService;

  private TestUser user;
  private UUID categoryId;
  private UUID accountId;
  private UUID transactionId;

  @BeforeEach
  void setUp() {
    cleanIdentityData();
    user = TestDataFactory.createUser(jdbcTemplate, passwordEncoder, "backup");
    categoryId = UUID.randomUUID();
    accountId = UUID.randomUUID();
    transactionId = UUID.randomUUID();
    Timestamp now = Timestamp.from(Instant.now());
    jdbcTemplate.update(
        """
        insert into category
          (id, user_id, name_enc, normalized_name_hash, kind, active, created_at, updated_at, version)
        values (?, ?, ?, ?, 'EXPENSE', true, ?, ?, 0)
        """,
        categoryId,
        user.id(),
        cryptoService.encrypt(
            PLAINTEXT, new CryptoContext(user.id(), "category", "name", categoryId)),
        new byte[] {1, 2, 3, 4},
        now,
        now);
    jdbcTemplate.update(
        """
        insert into financial_account
          (id, user_id, origin, type, alias_enc, display_name_enc, currency, status,
           created_at, updated_at, version)
        values (?, ?, 'MANUAL', 'CASH', ?, ?, 'BRL', 'ACTIVE', ?, ?, 0)
        """,
        accountId,
        user.id(),
        cryptoService.encrypt(
            "Carteira backup",
            new CryptoContext(user.id(), "financial_account", "alias", accountId)),
        cryptoService.encrypt(
            "Carteira backup",
            new CryptoContext(user.id(), "financial_account", "display_name", accountId)),
        now,
        now);
    jdbcTemplate.update(
        """
        insert into transaction
          (id, user_id, account_id, category_id, source, type, status, posted_on, currency,
           amount_source_enc, amount_effective_enc, description_source_enc,
           description_effective_enc, created_at, updated_at, version)
        values (?, ?, ?, ?, 'MANUAL', 'DEBIT', 'POSTED', '2026-10-01', 'BRL', ?, ?, ?, ?, ?, ?, 0)
        """,
        transactionId,
        user.id(),
        accountId,
        categoryId,
        cryptoService.encrypt(
            "10.00", new CryptoContext(user.id(), "transaction", "amount_source", transactionId)),
        cryptoService.encrypt(
            "10.00",
            new CryptoContext(user.id(), "transaction", "amount_effective", transactionId)),
        cryptoService.encrypt(
            "Mercado restaurado",
            new CryptoContext(user.id(), "transaction", "description_source", transactionId)),
        cryptoService.encrypt(
            "Mercado restaurado",
            new CryptoContext(user.id(), "transaction", "description_effective", transactionId)),
        now,
        now);
    jdbcTemplate.update(
        """
        insert into transaction_search_token
          (id, user_id, transaction_id, field_source, token_kind, token_hmac, key_version, created_at)
        values (?, ?, ?, 'EFFECTIVE', 'EXACT', ?, 1, ?)
        """,
        UUID.randomUUID(),
        user.id(),
        transactionId,
        new byte[32],
        now);
    jdbcTemplate.update(
        """
        insert into transaction_search_index_state
          (user_id, status, key_version, key_fingerprint, processed_count, total_count, completed_at, updated_at, version)
        values (?, 'COMPLETED', 1, ?, 1, 1, ?, ?, 0)
        """,
        user.id(),
        hmacService.indexFingerprint(1),
        now,
        now);
  }

  @Test
  void dumpRestauradoEmBancoLimpoPreservaDadosEContinuaIlegivelSemKeyRing() throws Exception {
    dropRestoreDatabase();
    exec("psql", "-U", "delta", "-d", "delta_finance", "-c", "create database " + RESTORE_DB);
    exec("pg_dump", "-U", "delta", "-d", "delta_finance", "-Fc", "-f", DUMP_FILE);
    exec("pg_restore", "-U", "delta", "-d", RESTORE_DB, "--no-owner", DUMP_FILE);

    Integer categories =
        queryRestore("select count(*) from category where id = '" + categoryId + "'");
    Integer users = queryRestore("select count(*) from app_user where id = '" + user.id() + "'");
    Integer baselineMigrations =
        queryRestore(
            "select count(*) from flyway_schema_history"
                + " where success = true and version = '001' and description = 'baseline'");

    assertThat(users).isEqualTo(1);
    assertThat(categories).isEqualTo(1);
    assertThat(baselineMigrations).isEqualTo(1);
    assertThat(queryRestore("select count(*) from transaction where id = '" + transactionId + "'"))
        .isEqualTo(1);
    assertThat(
            queryRestore(
                "select count(*) from transaction_search_token where transaction_id = '"
                    + transactionId
                    + "'"))
        .isEqualTo(1);
    assertThat(
            queryRestore(
                "select count(*) from transaction_search_index_state where user_id = '"
                    + user.id()
                    + "' and status = 'COMPLETED' and key_version = 1"))
        .isEqualTo(1);

    byte[] restored =
        jdbcTemplate.queryForObject(
            "select name_enc from category where id = ?", byte[].class, categoryId);
    assertThat(restored).isNotNull();
    assertThat(new String(restored, StandardCharsets.UTF_8)).doesNotContain(PLAINTEXT);
    assertThat(
            cryptoService.decryptString(
                restored, new CryptoContext(user.id(), "category", "name", categoryId)))
        .isEqualTo(PLAINTEXT);

    // Um key ring diferente (mesmo formato e versão) não decifra o dump restaurado.
    KeyRing wrongRing = new KeyRing(Map.of(1, randomKey()), 1, Map.of(1, randomKey()), 1);
    CryptoService withoutOriginalKeys = new CryptoService(wrongRing);
    assertThatThrownBy(
            () ->
                withoutOriginalKeys.decryptString(
                    restored, new CryptoContext(user.id(), "category", "name", categoryId)))
        .isInstanceOf(CryptoException.class);

    dropRestoreDatabase();
  }

  private Integer queryRestore(String sql) throws Exception {
    ExecResult result =
        postgres().execInContainer("psql", "-U", "delta", "-d", RESTORE_DB, "-tAc", sql);
    if (result.getExitCode() != 0) {
      throw new IllegalStateException("Consulta no banco restaurado falhou: " + result.getStderr());
    }
    return Integer.parseInt(result.getStdout().trim());
  }

  @Test
  void indiceRestauradoComVersaoIncompativelReconstroiAntesDeDeclararFull() {
    UUID userId = user.id();
    jdbcTemplate.update(
        "update transaction_search_token set key_version = 2 where user_id = ?", userId);
    jdbcTemplate.update(
        """
        update transaction_search_index_state
           set status = 'COMPLETED', key_version = 2, key_fingerprint = 'fingerprint-v2',
               processed_count = 1, total_count = 1, completed_at = now()
         where user_id = ?
        """,
        userId);

    assertThat(searchIndexStateService.coverage(userId).status()).isEqualTo(SearchCoverage.PARTIAL);

    for (int attempt = 0; attempt < 10; attempt++) {
      if (searchIndexBackfillService.runTick() == 0) {
        break;
      }
    }

    assertThat(searchIndexStateService.coverage(userId).status()).isEqualTo(SearchCoverage.FULL);
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from transaction_search_token where user_id = ? and key_version = 2",
                Long.class,
                userId))
        .isZero();
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from transaction_search_token where user_id = ? and key_version = 1",
                Long.class,
                userId))
        .isPositive();
  }

  private void exec(String... command) throws Exception {
    ExecResult result = postgres().execInContainer(command);
    if (result.getExitCode() != 0) {
      throw new IllegalStateException(
          "Comando de backup/restauração falhou ("
              + result.getExitCode()
              + "): "
              + String.join(" ", List.of(command))
              + "\n"
              + result.getStderr());
    }
  }

  private void dropRestoreDatabase() throws Exception {
    ExecResult result =
        postgres()
            .execInContainer(
                "psql",
                "-U",
                "delta",
                "-d",
                "postgres",
                "-c",
                "drop database if exists " + RESTORE_DB + " with (force)");
    if (result.getExitCode() != 0) {
      throw new IllegalStateException(
          "Falha ao remover banco de restauração: " + result.getStderr());
    }
  }

  private static SecretKey randomKey() {
    byte[] material = new byte[32];
    new SecureRandom().nextBytes(material);
    return new SecretKeySpec(material, "AES");
  }
}
