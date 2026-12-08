package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.goals.application.GoalMigrationService;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.support.PostgresTestBase;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Conversão de metas legadas (F20 US3).
 *
 * <p>Exercita base populada da versão anterior, vínculo único por titular, conversão para manual,
 * congelamento de pausadas, falha estrita por titular e reexecução idempotente.
 */
class GoalMigrationIT extends PostgresTestBase {

  @Autowired private GoalMigrationService migrationService;
  @Autowired private CryptoService cryptoService;

  @AfterEach
  void restoreSchema() {
    cleanDatabase();
    migrate();
  }

  @Test
  void vinculaUmaFonteEConverteDemaisMetasParaManualPreservandoValores() {
    cleanDatabase();
    migrateTo("038");

    UUID userId = insertUser("migration.goals.convert");
    UUID accountId = insertAccount(userId, "1000.00", "BRL", "ACTIVE");
    UUID duplicateAccountId = insertAccount(userId, "2000.00", "BRL", "ACTIVE");
    UUID closedAccountId = insertAccount(userId, "300.00", "BRL", "CLOSED");
    UUID pausedAccountId = insertAccount(userId, "400.00", "BRL", "ACTIVE");
    UUID otherUser = insertUser("migration.goals.networth");
    insertManualAsset(otherUser, "8245.32");

    UUID linkedId = insertGoal(userId, "Vinculada", "500.00", "ACTIVE", "ALLOCATIONS", 0);
    insertAllocation(userId, linkedId, "ACCOUNT", accountId, "PERCENTAGE", null, "1.000000");
    UUID duplicateId = insertGoal(userId, "Duplicada", "300.00", "ACTIVE", "ALLOCATIONS", 1);
    insertAllocation(userId, duplicateId, "ACCOUNT", accountId, "PERCENTAGE", null, "1.000000");
    UUID fixedId = insertGoal(userId, "Fixa", "1000.00", "ACTIVE", "ALLOCATIONS", 2);
    insertAllocation(userId, fixedId, "MANUAL", null, "FIXED_AMOUNT", "1200.00", null);
    UUID emptyId = insertGoal(userId, "Sem alocação", "1000.00", "ACTIVE", "ALLOCATIONS", 3);
    UUID ineligibleId =
        insertGoal(userId, "Conta encerrada", "1000.00", "ACTIVE", "ALLOCATIONS", 4);
    insertAllocation(
        userId, ineligibleId, "ACCOUNT", closedAccountId, "PERCENTAGE", null, "1.000000");
    UUID duplicateSourceId =
        insertGoal(userId, "Outra conta", "300.00", "ACTIVE", "ALLOCATIONS", 5);
    insertAllocation(
        userId, duplicateSourceId, "ACCOUNT", duplicateAccountId, "PERCENTAGE", null, "1.000000");
    UUID pausedId = insertGoal(userId, "Pausada", "500.00", "PAUSED", "ALLOCATIONS", 6);
    insertAllocation(userId, pausedId, "ACCOUNT", pausedAccountId, "PERCENTAGE", null, "1.000000");
    insertSnapshot(userId, pausedId, "700.00");
    UUID netWorthId = insertGoal(otherUser, "Patrimônio", "1000.00", "ACTIVE", "NET_WORTH", 0);

    migrate();
    GoalMigrationService.MigrationReport report = migrationService.migrateAll(false);

    assertThat(report.usersFailed()).isZero();
    assertThat(report.pendingGoals()).isZero();
    assertThat(report.constraintsValidated()).isTrue();

    assertThat(sourceType(linkedId)).isEqualTo("ACCOUNT");
    assertThat(sourceId(linkedId)).isEqualTo(accountId);
    assertThat(sourceSince(linkedId)).isNotNull();

    assertManual(duplicateId, "SOURCE_IN_USE", "300.00");
    assertManual(fixedId, "ALLOCATION_PATTERN", "1200.00");
    assertManual(emptyId, "ALLOCATION_PATTERN", "0.00");
    assertManual(ineligibleId, "SOURCE_INELIGIBLE", "300.00");
    assertManual(netWorthId, "NET_WORTH", "8245.32");

    // Duas metas com 100% da mesma fonte: só a mais antiga recebe o vínculo automático.
    assertThat(sourceType(duplicateSourceId)).isEqualTo("ACCOUNT");
    assertThat(sourceId(duplicateSourceId)).isEqualTo(duplicateAccountId);

    assertThat(sourceType(pausedId)).isEqualTo("ACCOUNT");
    assertThat(status(pausedId)).isEqualTo("PAUSED");
    assertThat(frozenAmount(pausedId)).isEqualByComparingTo("700.00");
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from financial_goal where user_id = ? and source_type = 'ACCOUNT'"
                    + " and source_id = ?",
                Integer.class,
                userId,
                accountId))
        .isEqualTo(1);
  }

  @Test
  void reexecucaoPreservaValoresAvisoConfirmadoEEdicaoManual() {
    cleanDatabase();
    migrateTo("038");

    UUID userId = insertUser("migration.goals.rerun");
    UUID goalId = insertGoal(userId, "Fixa", "1000.00", "ACTIVE", "ALLOCATIONS", 0);
    insertAllocation(userId, goalId, "MANUAL", null, "FIXED_AMOUNT", "100.00", null);

    migrate();
    migrationService.migrateAll(false);
    assertManual(goalId, "ALLOCATION_PATTERN", "100.00");
    jdbcTemplate.update(
        "update financial_goal set migration_notice_ack_at = now(),"
            + " manual_amount_enc = ? where id = ?",
        encrypt(userId, goalId, "financial_goal", "manual_amount", "123.45"),
        goalId);

    migrationService.migrateAll(false);

    assertThat(sourceType(goalId)).isEqualTo("MANUAL");
    assertThat(manualAmount(goalId)).isEqualByComparingTo("123.45");
    assertThat(
            jdbcTemplate.queryForObject(
                "select migration_notice_ack_at is not null from financial_goal where id = ?",
                Boolean.class,
                goalId))
        .isTrue();
  }

  @Test
  void falhaEstritaNaoConfirmaLoteParcialDoTitular() {
    cleanDatabase();
    migrateTo("038");

    UUID userId = insertUser("migration.goals.failure");
    UUID validId = insertGoal(userId, "Válida", "1000.00", "ACTIVE", "ALLOCATIONS", 0);
    insertAllocation(userId, validId, "MANUAL", null, "FIXED_AMOUNT", "100.00", null);
    UUID brokenId = insertGoal(userId, "Quebrada", "1000.00", "ACTIVE", "ALLOCATIONS", 1);
    insertAllocation(userId, brokenId, "MANUAL", null, "FIXED_AMOUNT", null, null, new byte[] {9});

    migrate();
    GoalMigrationService.MigrationReport report = migrationService.migrateAll(false);

    assertThat(report.usersFailed()).isEqualTo(1);
    assertThat(report.pendingGoals()).isEqualTo(2);
    assertThat(sourceType(validId)).isNull();
    assertThat(sourceType(brokenId)).isNull();
  }

  private void assertManual(UUID goalId, String reason, String amount) {
    assertThat(sourceType(goalId)).isEqualTo("MANUAL");
    assertThat(
            jdbcTemplate.queryForObject(
                "select migration_notice_reason from financial_goal where id = ?",
                String.class,
                goalId))
        .isEqualTo(reason);
    assertThat(manualAmount(goalId)).isEqualByComparingTo(amount);
  }

  private UUID insertUser(String username) {
    UUID id = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into app_user (id, username_normalized, username_display, password_hash, status,"
            + " created_at, updated_at, version) values (?, ?, ?, 'hash', 'ACTIVE', now(), now(), 0)",
        id,
        username,
        username);
    return id;
  }

  private UUID insertAccount(UUID userId, String balance, String currency, String status) {
    UUID id = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into financial_account (id, user_id, origin, type, currency, balance_enc,"
            + " balance_reference_at, status, created_at, updated_at, version)"
            + " values (?, ?, 'MANUAL', 'BANK', ?, ?, now(), ?, now(), now(), 0)",
        id,
        userId,
        currency,
        encrypt(userId, id, "financial_account", "balance", balance),
        status);
    return id;
  }

  private void insertManualAsset(UUID userId, String value) {
    UUID id = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into manual_asset_liability (id, user_id, kind, type, description_enc,"
            + " reference_value_enc, reference_date, created_at, updated_at, version)"
            + " values (?, ?, 'ASSET', 'IMOVEL', ?, ?, current_date, now(), now(), 0)",
        id,
        userId,
        encrypt(userId, id, "manual_asset_liability", "description", "Ativo"),
        encrypt(userId, id, "manual_asset_liability", "reference_value", value));
  }

  private UUID insertGoal(
      UUID userId, String name, String target, String status, String rule, long order) {
    UUID id = UUID.randomUUID();
    Timestamp createdAt = Timestamp.from(Instant.parse("2026-01-01T12:00:00Z").plusSeconds(order));
    jdbcTemplate.update(
        "insert into financial_goal (id, user_id, name_enc, type, target_amount_enc, status,"
            + " progress_rule, created_at, updated_at, version)"
            + " values (?, ?, ?, 'TRAVEL', ?, ?, ?, ?, ?, 0)",
        id,
        userId,
        encrypt(userId, id, "financial_goal", "name", name),
        encrypt(userId, id, "financial_goal", "target_amount", target),
        status,
        rule,
        createdAt,
        createdAt);
    return id;
  }

  private void insertAllocation(
      UUID userId,
      UUID goalId,
      String sourceType,
      UUID sourceId,
      String mode,
      String amount,
      String ratio) {
    insertAllocation(userId, goalId, sourceType, sourceId, mode, amount, ratio, null);
  }

  private void insertAllocation(
      UUID userId,
      UUID goalId,
      String sourceType,
      UUID sourceId,
      String mode,
      String amount,
      String ratio,
      byte[] explicitAmountEnc) {
    UUID id = UUID.randomUUID();
    byte[] amountEnc =
        explicitAmountEnc != null
            ? explicitAmountEnc
            : amount == null
                ? null
                : encrypt(userId, id, "goal_allocation", "allocated_amount", amount);
    jdbcTemplate.update(
        "insert into goal_allocation (id, user_id, goal_id, ordinal, source_type, source_id,"
            + " allocation_mode, allocated_amount_enc, allocation_ratio, effective_from,"
            + " created_at, updated_at, version)"
            + " values (?, ?, ?, 0, ?, ?, ?, ?, ?, current_date, now(), now(), 0)",
        id,
        userId,
        goalId,
        sourceType,
        sourceId,
        mode,
        amountEnc,
        ratio == null ? null : new BigDecimal(ratio));
  }

  private void insertSnapshot(UUID userId, UUID goalId, String value) {
    UUID id = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into goal_progress_snapshot (id, user_id, goal_id, reference_date,"
            + " current_value_enc, percentage, remaining_enc, rule_version,"
            + " created_at, updated_at, version)"
            + " values (?, ?, ?, current_date, ?, 70.00, ?, 'v1', now(), now(), 0)",
        id,
        userId,
        goalId,
        encrypt(userId, id, "goal_progress_snapshot", "current_value", value),
        encrypt(userId, id, "goal_progress_snapshot", "remaining", "0.00"));
  }

  private String sourceType(UUID goalId) {
    return jdbcTemplate.queryForObject(
        "select source_type from financial_goal where id = ?", String.class, goalId);
  }

  private UUID sourceId(UUID goalId) {
    return jdbcTemplate.queryForObject(
        "select source_id from financial_goal where id = ?", UUID.class, goalId);
  }

  private LocalDate sourceSince(UUID goalId) {
    return jdbcTemplate.queryForObject(
        "select source_since from financial_goal where id = ?", LocalDate.class, goalId);
  }

  private String status(UUID goalId) {
    return jdbcTemplate.queryForObject(
        "select status from financial_goal where id = ?", String.class, goalId);
  }

  private BigDecimal manualAmount(UUID goalId) {
    return decryptMoney(goalId, "manual_amount");
  }

  private BigDecimal frozenAmount(UUID goalId) {
    return decryptMoney(goalId, "frozen_amount");
  }

  private BigDecimal decryptMoney(UUID goalId, String column) {
    UUID userId =
        jdbcTemplate.queryForObject(
            "select user_id from financial_goal where id = ?", UUID.class, goalId);
    byte[] ciphertext =
        jdbcTemplate.queryForObject(
            "select " + column + "_enc from financial_goal where id = ?", byte[].class, goalId);
    if (ciphertext == null) {
      return null;
    }
    String value =
        cryptoService.decryptString(
            ciphertext, new CryptoContext(userId, "financial_goal", column, goalId));
    return new BigDecimal(value);
  }

  private byte[] encrypt(UUID userId, UUID recordId, String table, String column, String value) {
    return cryptoService.encrypt(value, new CryptoContext(userId, table, column, recordId));
  }
}
