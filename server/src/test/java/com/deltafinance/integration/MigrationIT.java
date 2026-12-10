package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.deltafinance.support.PostgresTestBase;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.flywaydb.core.api.MigrationInfo;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.dao.DataIntegrityViolationException;

/**
 * Garante que o schema é aplicável em banco vazio, idempotente, restaurável a partir de snapshot da
 * versão anterior e que uma migração quebrada impede a aplicação de iniciar (portanto, o readiness
 * nunca fica verde). A baseline consolidada também não pode reintroduzir objetos legados.
 */
class MigrationIT extends PostgresTestBase {

  /** Outras suítes compartilham o contexto em cache: o schema volta sempre à versão atual. */
  @org.junit.jupiter.api.AfterEach
  void restaurarSchemaAtual() {
    cleanDatabase();
    migrate();
  }

  @Test
  void aplicaTodasAsMigracoesEmBancoVazio() {
    cleanDatabase();

    migrate();

    assertThat(currentVersion()).isEqualTo(ultimaVersao());
    assertThat(tableExists("app_user")).isTrue();
    assertThat(tableExists("login_attempt")).isTrue();
    assertThat(tableExists("audit_event")).isTrue();
    assertThat(tableExists("idempotency_key")).isTrue();
    assertThat(tableExists("spring_session")).isTrue();
    assertThat(tableExists("spring_session_attributes")).isTrue();
  }

  @Test
  void v020AdicionaQualidadeECoberturaSemAlterarMigrationsAnteriores() {
    cleanDatabase();
    migrate();

    assertThat(columnExists("pluggy_connection", "provider_last_updated_at")).isTrue();
    assertThat(columnExists("pluggy_connection", "metadata_checked_at")).isTrue();
    assertThat(columnExists("pluggy_connection", "provider_resources_collected_at")).isTrue();
    assertThat(columnExists("pluggy_connection", "resources_checked_at")).isTrue();
    assertThat(columnExists("pluggy_connection", "last_import_attempt_status")).isTrue();
    assertThat(columnExists("pluggy_connection", "last_import_completed_at")).isTrue();
    assertThat(tableExists("connection_product_status")).isTrue();
    assertThat(
            constraintDefinition(
                "connection_product_status", "connection_product_status_connection_fk"))
        .contains("ON DELETE CASCADE");
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from flyway_schema_history where version = '020' and success",
                Integer.class))
        .isEqualTo(1);
  }

  @Test
  void baselineNaoContemObjetosLegados() {
    cleanDatabase();

    migrateTo("001");

    // Garante que o teste não passe por vacuidade caso a baseline não seja aplicada.
    assertThat(currentVersion()).isEqualTo("001");
    assertThat(tableExists("app_user")).isTrue();
    assertThat(tableExists("invoice_payment")).isTrue();

    assertThat(tableExists("webhook_event")).isFalse();
    assertThat(tableExists("webhook_subscription")).isFalse();
    assertThat(tableExists("wealth_snapshot")).isFalse();
    assertThat(tableExists("wealth_snapshot_item")).isFalse();
    assertThat(columnExists("financial_goal", "initial_value_enc")).isFalse();
    assertThat(columnExists("invoice", "provider_bill_id_enc")).isFalse();
    assertThat(columnExists("invoice", "provider_bill_id_hash")).isFalse();
    assertThat(columnExists("invoice_item", "provider_item_id_enc")).isFalse();
    assertThat(columnExists("invoice_item", "provider_item_id_hash")).isFalse();
    assertThat(columnExists("invoice_payment", "provider_payment_id_enc")).isFalse();
    assertThat(columnExists("invoice_payment", "provider_payment_id_hash")).isFalse();
    assertThat(columnExists("idempotency_key", "response_resource_type")).isFalse();
    assertThat(columnExists("idempotency_key", "response_resource_id")).isFalse();
    assertThat(columnExists("idempotency_key", "response_body_hash")).isFalse();

    assertThat(constraintDefinition("invoice", "invoice_source_ck"))
        .contains("LOCAL")
        .doesNotContain("PROVIDER");
    assertThat(constraintDefinition("invoice_item", "invoice_item_source_ck"))
        .doesNotContain("PROVIDER_BILL");
    assertThat(constraintDefinition("invoice_payment", "invoice_payment_source_ck"))
        .doesNotContain("PROVIDER_BILL");
    assertThat(constraintDefinition("financial_goal", "financial_goal_type_ck"))
        .doesNotContain("DEBT_REDUCTION");
    assertThat(constraintDefinition("financial_goal", "financial_goal_rule_ck"))
        .doesNotContain("DEBT_REDUCTION");
    assertThat(constraintDefinition("goal_allocation", "goal_allocation_source_ck"))
        .doesNotContain("MANUAL_LIABILITY");
    assertThat(constraintDefinition("sync_job", "sync_job_type_ck"))
        .doesNotContain("PROCESS_WEBHOOK");
  }

  @Test
  void v021AdicionaMetadadosHistoricosDeExclusaoDeConexao() {
    cleanDatabase();
    migrate();

    assertThat(tableExists("connection_deletion_metadata")).isTrue();
    assertThat(columnExists("connection_deletion_metadata", "transaction_fingerprint")).isTrue();
    assertThat(columnExists("connection_deletion_metadata", "category_name_enc")).isTrue();
    assertThat(columnExists("connection_deletion_metadata", "notes_enc")).isTrue();
    assertThat(
            constraintDefinition(
                "connection_deletion_metadata", "connection_deletion_metadata_user_fk"))
        .contains("ON DELETE CASCADE");
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from flyway_schema_history where version = '021' and success",
                Integer.class))
        .isEqualTo(1);
    // Nenhuma coluna sensível é exposta em pluggy_connection.
    assertThat(columnExists("pluggy_connection", "notes_enc")).isFalse();
  }

  @Test
  void v022CriaRegrasDeCategorizacao() {
    cleanDatabase();
    migrate();

    assertThat(tableExists("categorization_rule")).isTrue();
    assertThat(columnExists("categorization_rule", "name_enc")).isTrue();
    assertThat(columnExists("categorization_rule", "matcher_value_enc")).isTrue();
    assertThat(constraintDefinition("categorization_rule", "categorization_rule_condition_ck"))
        .contains("matcher_kind")
        .contains("account_id")
        .contains("transaction_type");
    assertThat(constraintDefinition("categorization_rule", "categorization_rule_user_fk"))
        .contains("ON DELETE CASCADE");
    assertThat(indexExists("categorization_rule_evaluation_ix")).isTrue();
  }

  @Test
  void v023MarcaSomenteOverrideDemonstravelNoLegado() {
    cleanDatabase();
    migrateTo("022");

    UUID userId = UUID.randomUUID();
    UUID accountId = UUID.randomUUID();
    UUID categoryId = UUID.randomUUID();
    UUID manualId = UUID.randomUUID();
    UUID importedId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into app_user (id, username_normalized, username_display, password_hash, status,"
            + " created_at, updated_at, version) values (?, ?, ?, ?, 'ACTIVE', now(), now(), 0)",
        userId,
        "migration.provenance",
        "migration.provenance",
        "hash");
    jdbcTemplate.update(
        "insert into financial_account (id, user_id, origin, type, currency, status, created_at,"
            + " updated_at, version) values (?, ?, 'MANUAL', 'BANK', 'BRL', 'ACTIVE', now(), now(), 0)",
        accountId,
        userId);
    jdbcTemplate.update(
        "insert into category (id, user_id, name_enc, normalized_name_hash, kind, active,"
            + " created_at, updated_at, version) values (?, ?, ?, ?, 'OTHER', true, now(), now(), 0)",
        categoryId,
        userId,
        new byte[] {1},
        new byte[] {2});
    insertTransaction(manualId, userId, accountId, categoryId, "MANUAL", "{}");
    insertTransaction(importedId, userId, accountId, categoryId, "IMPORTED", "{}");

    migrate();

    assertThat(columnExists("transaction", "category_source")).isTrue();
    assertThat(columnExists("transaction", "provider_category_enc")).isTrue();
    assertThat(
            jdbcTemplate.queryForObject(
                "select category_source from transaction where id = ?", String.class, manualId))
        .isEqualTo("USER_OVERRIDE");
    assertThat(
            jdbcTemplate.queryForObject(
                "select category_source from transaction where id = ?", String.class, importedId))
        .isNull();
    assertThat(constraintDefinition("transaction", "transaction_category_rule_fk"))
        .contains("ON DELETE SET NULL");
  }

  @Test
  void v024CriaLotesEPermiteClearCategorySemValor() {
    cleanDatabase();
    migrate();

    assertThat(tableExists("categorization_batch")).isTrue();
    assertThat(tableExists("categorization_batch_item")).isTrue();
    assertThat(columnExists("transaction_correction", "origin")).isTrue();
    assertThat(columnExists("transaction_correction", "categorization_batch_id")).isTrue();
    assertThat(
            jdbcTemplate.queryForObject(
                "select is_nullable from information_schema.columns"
                    + " where table_name = 'transaction_correction' and column_name = 'new_value_enc'",
                String.class))
        .isEqualTo("YES");
    assertThat(
            constraintDefinition("categorization_batch", "categorization_batch_candidate_split_ck"))
        .contains("affected_count")
        .contains("protected_count")
        .contains("candidate_count");
  }

  @Test
  void v025CriaIndiceCegoEEstadoSemTextoPlano() {
    cleanDatabase();
    migrate();

    assertThat(tableExists("transaction_search_token")).isTrue();
    assertThat(tableExists("transaction_search_index_state")).isTrue();
    assertThat(columnExists("transaction_search_token", "token_hmac")).isTrue();
    assertThat(columnExists("transaction_search_token", "token_length")).isFalse();
    assertThat(columnExists("transaction_search_token", "term")).isFalse();
    assertThat(
            constraintDefinition(
                "transaction_search_token", "transaction_search_token_hmac_length_ck"))
        .contains("octet_length");
    assertThat(
            constraintDefinition(
                "transaction_search_token", "transaction_search_token_transaction_fk"))
        .contains("ON DELETE CASCADE");
    assertThat(indexExists("transaction_search_token_lookup_ix")).isTrue();
    assertThat(
            constraintDefinition(
                "transaction_search_index_state", "transaction_search_index_state_status_ck"))
        .contains("REBUILDING");
  }

  @Test
  void v026AdicionaVersaoDaRegraEMotivoAuditavel() {
    assertThat(columnExists("categorization_batch", "rule_definition_version")).isTrue();
    assertThat(columnExists("categorization_batch_item", "previous_rule_version")).isTrue();
    assertThat(columnExists("transaction_correction", "reason_enc")).isTrue();
  }

  @Test
  void v027AdicionaVersaoAplicadaAoItemDeLote() {
    cleanDatabase();
    migrate();
    assertThat(columnExists("categorization_batch_item", "applied_version")).isTrue();
    assertThat(
            constraintDefinition(
                "categorization_batch_item", "categorization_batch_item_applied_version_ck"))
        .contains("applied_version");
  }

  @Test
  void v028AdicionaFingerprintDaChaveDoIndice() {
    cleanDatabase();
    migrate();
    assertThat(columnExists("transaction_search_index_state", "key_fingerprint")).isTrue();
  }

  @Test
  void v029PreservaPagamentosLegadosESoDecideAposMigrar() {
    cleanDatabase();
    migrateTo("028");

    UUID userId = UUID.randomUUID();
    UUID accountId = UUID.randomUUID();
    UUID invoiceId = UUID.randomUUID();
    UUID manualId = UUID.randomUUID();
    UUID importedId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into app_user (id, username_normalized, username_display, password_hash, status,"
            + " created_at, updated_at, version) values (?, ?, ?, ?, 'ACTIVE', now(), now(), 0)",
        userId,
        "migration.pair",
        "migration.pair",
        "hash");
    jdbcTemplate.update(
        "insert into financial_account (id, user_id, origin, type, currency, status, created_at,"
            + " updated_at, version) values (?, ?, 'MANUAL', 'BANK', 'BRL', 'ACTIVE', now(), now(), 0)",
        accountId,
        userId);
    jdbcTemplate.update(
        "insert into invoice (id, user_id, card_account_id, cycle_start, cycle_end, closing_date,"
            + " due_date, status, total_enc, payments_total_enc, outstanding_enc, applied_credit_enc,"
            + " source, created_at, updated_at, version)"
            + " values (?, ?, ?, '2026-09-06', '2026-10-05', '2026-10-05', '2026-10-15', 'PAID',"
            + " ?, ?, ?, ?, 'LOCAL', now(), now(), 0)",
        invoiceId,
        userId,
        accountId,
        new byte[] {1},
        new byte[] {1},
        new byte[] {1},
        new byte[] {1});
    for (UUID paymentId : List.of(manualId, importedId)) {
      jdbcTemplate.update(
          "insert into invoice_payment (id, user_id, invoice_id, payment_account_id, amount_enc,"
              + " paid_on, status, source, created_at, updated_at, version)"
              + " values (?, ?, ?, ?, ?, '2026-10-20', 'CONFIRMED', ?, now(), now(), 0)",
          paymentId,
          userId,
          invoiceId,
          accountId,
          new byte[] {7},
          paymentId.equals(manualId) ? "MANUAL" : "IMPORTED");
    }

    migrate();

    assertThat(currentVersion()).isEqualTo(ultimaVersao());
    assertThat(tableExists("invoice_payment_pair_decision")).isTrue();
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from invoice_payment where invoice_id = ?",
                Integer.class,
                invoiceId))
        .isEqualTo(2);
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from invoice_payment_pair_decision", Integer.class))
        .isZero();

    jdbcTemplate.update(
        "insert into invoice_payment_pair_decision (id, user_id, invoice_id, manual_payment_id,"
            + " imported_payment_id, decision, decided_at, created_at, updated_at, version)"
            + " values (?, ?, ?, ?, ?, 'SAME_PAYMENT', now(), now(), now(), 0)",
        UUID.randomUUID(),
        userId,
        invoiceId,
        manualId,
        importedId);

    assertThat(
            jdbcTemplate.queryForObject(
                "select decision from invoice_payment_pair_decision where invoice_id = ?",
                String.class,
                invoiceId))
        .isEqualTo("SAME_PAYMENT");
    assertThatThrownBy(
            () ->
                jdbcTemplate.update(
                    "insert into invoice_payment_pair_decision (id, user_id, invoice_id,"
                        + " manual_payment_id, imported_payment_id, decision, decided_at, created_at,"
                        + " updated_at, version)"
                        + " values (?, ?, ?, ?, ?, 'DISTINCT_PAYMENTS', now(), now(), now(), 0)",
                    UUID.randomUUID(),
                    userId,
                    invoiceId,
                    manualId,
                    importedId))
        .isInstanceOf(DataIntegrityViolationException.class);
  }

  @Test
  void v034CriaRecorrenciaEmBancoVindoDaV033SemAlterarDados() {
    cleanDatabase();
    migrateTo("033");
    UUID userId = insertRecurringUser("migration.recurring");
    UUID accountId = insertRecurringAccount(userId);
    UUID categoryId = insertRecurringCategory(userId);
    UUID transactionId = UUID.randomUUID();
    insertTransaction(transactionId, userId, accountId, categoryId, "MANUAL", "{}");

    migrate();

    for (String table :
        new String[] {
          "recurring_preference",
          "recurring_rule",
          "recurring_occurrence",
          "recurring_match",
          "recurring_history",
          "transaction_material_revision",
          "idempotency_privacy_generation"
        }) {
      assertThat(tableExists(table)).as(table).isTrue();
    }
    assertThat(columnExists("idempotency_key", "privacy_generation")).isTrue();
    assertThat(indexExists("recurring_match_active_occurrence_uk")).isTrue();
    assertThat(indexExists("recurring_match_active_transaction_uk")).isTrue();
    assertThat(indexExists("recurring_match_ignored_pair_uk")).isTrue();
    assertThat(count("recurring_rule")).isZero();
    // Base estável: dados preexistentes não ganham linha de revisão.
    assertThat(count("transaction_material_revision")).isZero();
  }

  @Test
  void v034GaranteUnicidadesEscopoERevisaoMaterial() {
    cleanDatabase();
    migrate();
    UUID userId = insertRecurringUser("migration.recurring.a");
    UUID otherId = insertRecurringUser("migration.recurring.b");
    UUID accountId = insertRecurringAccount(userId);
    UUID categoryId = insertRecurringCategory(userId);
    UUID firstRule = insertRecurringRule(userId, accountId);
    UUID secondRule = insertRecurringRule(userId, accountId);
    UUID first = insertRecurringOccurrence(userId, firstRule, accountId);
    UUID second = insertRecurringOccurrence(userId, secondRule, accountId);

    assertThat(first).isNotEqualTo(second);
    assertThatThrownBy(() -> insertRecurringOccurrence(userId, firstRule, accountId))
        .hasMessageContaining("recurring_occurrence_rule_date_uk");
    assertThatThrownBy(() -> insertRecurringOccurrence(otherId, firstRule, accountId, "2027-06-05"))
        .hasMessageContaining("recurring_occurrence_rule_fk");

    UUID transactionId = UUID.randomUUID();
    insertTransaction(transactionId, userId, accountId, categoryId, "MANUAL", "{}");
    insertRecurringMatch(userId, first, transactionId, "ACTIVE");
    assertThatThrownBy(() -> insertRecurringMatch(userId, second, transactionId, "ACTIVE"))
        .hasMessageContaining("recurring_match_active_transaction_uk");
    assertThatThrownBy(() -> insertRecurringMatch(userId, first, UUID.randomUUID(), "ACTIVE"))
        .hasMessageContaining("recurring_match_active_occurrence_uk");
    insertRecurringMatch(userId, second, transactionId, "IGNORED");
    assertThatThrownBy(() -> insertRecurringMatch(userId, second, transactionId, "IGNORED"))
        .hasMessageContaining("recurring_match_ignored_pair_uk");
    assertThatThrownBy(() -> insertRecurringMatch(otherId, first, transactionId, "UNDONE"))
        .hasMessageContaining("recurring_match_occurrence_fk");

    // Revisão material: perda e recuperação avançam duas vezes; edição irrelevante não avança.
    jdbcTemplate.update(
        "update transaction set notes_enc = ? where id = ?", new byte[] {9}, transactionId);
    assertThat(revision(userId, transactionId)).isZero();
    jdbcTemplate.update("update transaction set status = 'RECONCILED' where id = ?", transactionId);
    jdbcTemplate.update("update transaction set status = 'POSTED' where id = ?", transactionId);
    assertThat(revision(userId, transactionId)).isZero();
    jdbcTemplate.update("update transaction set status = 'PENDING' where id = ?", transactionId);
    jdbcTemplate.update("update transaction set status = 'POSTED' where id = ?", transactionId);
    assertThat(revision(userId, transactionId)).isEqualTo(2);

    // A exclusão física não é bloqueada, conserva a decisão e avança a revisão.
    jdbcTemplate.update("delete from transaction where id = ?", transactionId);
    assertThat(count("recurring_match")).isEqualTo(2);
    assertThat(revision(userId, transactionId)).isEqualTo(3);

    jdbcTemplate.update("delete from app_user where id = ?", userId);
    assertThat(count("recurring_match")).isZero();
    assertThat(count("transaction_material_revision")).isZero();
  }

  private long revision(UUID userId, UUID transactionId) {
    return jdbcTemplate.queryForObject(
        "select coalesce(max(revision), 0) from transaction_material_revision"
            + " where user_id = ? and transaction_id = ?",
        Long.class,
        userId,
        transactionId);
  }

  private int count(String table) {
    return jdbcTemplate.queryForObject("select count(*) from " + table, Integer.class);
  }

  @Test
  void v036AdicionaMarcaDeAnaliseSemBackfillEPreservaDadosDaV035() {
    cleanDatabase();
    migrateTo("035");
    UUID userId = insertRecurringUser("migration.analysis");
    UUID accountId = insertRecurringAccount(userId);
    UUID categoryId = insertRecurringCategory(userId);
    UUID transactionId = UUID.randomUUID();
    insertTransaction(transactionId, userId, accountId, categoryId, "MANUAL", "{}");
    UUID correctionId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into transaction_correction (id, user_id, transaction_id, field_name,"
            + " old_value_enc, new_value_enc, changed_at, created_at, updated_at)"
            + " values (?, ?, ?, 'description', ?, ?, now(), now(), now())",
        correctionId,
        userId,
        transactionId,
        new byte[] {1},
        new byte[] {2});
    UUID batchId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into categorization_batch (id, user_id, mode, status, category_id,"
            + " candidate_count, affected_count, protected_count, created_at, preview_expires_at,"
            + " updated_at, version) values (?, ?, 'SELECTION', 'PREVIEW', ?, 1, 1, 0, now(),"
            + " now() + interval '5 minutes', now(), 0)",
        batchId,
        userId,
        categoryId);
    UUID itemId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into categorization_batch_item (id, batch_id, user_id, transaction_id,"
            + " previous_category_id, expected_version, result, created_at, updated_at, version)"
            + " values (?, ?, ?, ?, ?, 0, 'PENDING', now(), now(), 0)",
        itemId,
        batchId,
        userId,
        transactionId,
        categoryId);

    migrate();

    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from transaction_correction where id = ?",
                Integer.class,
                correctionId))
        .isEqualTo(1);
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from categorization_batch where id = ?", Integer.class, batchId))
        .isEqualTo(1);
    assertThat(
            jdbcTemplate.queryForObject(
                "select previous_excluded_from_analysis from categorization_batch_item"
                    + " where id = ?",
                Boolean.class,
                itemId))
        .isNull();

    assertThat(columnExists("transaction", "excluded_from_analysis")).isTrue();
    assertThat(indexExists("transaction_user_excluded_ix")).isTrue();
    assertThat(
            jdbcTemplate.queryForObject(
                "select excluded_from_analysis from transaction where id = ?",
                Boolean.class,
                transactionId))
        .isFalse();
    assertThat(constraintDefinition("transaction_correction", "transaction_correction_field_ck"))
        .contains("excludedFromAnalysis");
    assertThat(constraintDefinition("categorization_batch", "categorization_batch_mode_ck"))
        .contains("SET_EXCLUDED");
    assertThat(constraintDefinition("categorization_batch", "categorization_batch_set_excluded_ck"))
        .contains("target_excluded_from_analysis");
    assertThat(columnExists("categorization_batch", "target_excluded_from_analysis")).isTrue();
    assertThat(columnExists("categorization_batch_item", "previous_excluded_from_analysis"))
        .isTrue();

    assertThatThrownBy(
            () ->
                jdbcTemplate.update(
                    "insert into categorization_batch (id, user_id, mode, status, category_id,"
                        + " target_excluded_from_analysis, candidate_count, affected_count,"
                        + " protected_count, created_at, preview_expires_at, updated_at, version)"
                        + " values (?, ?, 'SET_EXCLUDED', 'PREVIEW', ?, true, 1, 1, 0, now(),"
                        + " now() + interval '5 minutes', now(), 0)",
                    UUID.randomUUID(),
                    userId,
                    categoryId))
        .hasMessageContaining("categorization_batch_set_excluded_ck");
    assertThatThrownBy(
            () ->
                jdbcTemplate.update(
                    "insert into categorization_batch (id, user_id, mode, status, category_id,"
                        + " target_excluded_from_analysis, candidate_count, affected_count,"
                        + " protected_count, created_at, preview_expires_at, updated_at, version)"
                        + " values (?, ?, 'SET_EXCLUDED', 'PREVIEW', null, null, 1, 1, 0, now(),"
                        + " now() + interval '5 minutes', now(), 0)",
                    UUID.randomUUID(),
                    userId))
        .hasMessageContaining("categorization_batch_set_excluded_ck");
    jdbcTemplate.update(
        "insert into categorization_batch (id, user_id, mode, status, category_id,"
            + " target_excluded_from_analysis, candidate_count, affected_count, protected_count,"
            + " created_at, preview_expires_at, updated_at, version)"
            + " values (?, ?, 'SET_EXCLUDED', 'PREVIEW', null, true, 1, 1, 0, now(),"
            + " now() + interval '5 minutes', now(), 0)",
        UUID.randomUUID(),
        userId);
  }

  @Test
  void v038CriaPreferenciaUnicaPorTitularComCifraObrigatoria() {
    cleanDatabase();
    migrateTo("037");
    UUID userId = UUID.randomUUID();
    insertUser(userId, "migration.preference");

    migrate();

    assertThat(tableExists("investment_preference")).isTrue();
    assertThat(columnExists("investment_preference", "reference_label_enc")).isTrue();
    assertThat(columnExists("investment_preference", "reference_monthly_rate_enc")).isTrue();
    assertThat(columnExists("investment_preference", "updated_at")).isTrue();
    assertThat(constraintDefinition("investment_preference", "investment_preference_user_fk"))
        .contains("ON DELETE CASCADE");

    UUID first = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into investment_preference (id, user_id, reference_label_enc,"
            + " reference_monthly_rate_enc, version, created_at, updated_at)"
            + " values (?, ?, ?, ?, 0, now(), now())",
        first,
        userId,
        new byte[] {1},
        new byte[] {2});
    assertThatThrownBy(
            () ->
                jdbcTemplate.update(
                    "insert into investment_preference (id, user_id, reference_label_enc,"
                        + " reference_monthly_rate_enc, version, created_at, updated_at)"
                        + " values (?, ?, ?, ?, 0, now(), now())",
                    UUID.randomUUID(),
                    userId,
                    new byte[] {3},
                    new byte[] {4}))
        .hasMessageContaining("investment_preference_user_uk");
    UUID other = UUID.randomUUID();
    insertUser(other, "migration.preference.other");
    jdbcTemplate.update(
        "insert into investment_preference (id, user_id, reference_label_enc,"
            + " reference_monthly_rate_enc, version, created_at, updated_at)"
            + " values (?, ?, ?, ?, 0, now(), now())",
        UUID.randomUUID(),
        other,
        new byte[] {5},
        new byte[] {6});
  }

  @Test
  void v037AdicionaTagsEVinculosComUnicidadeECascata() {
    cleanDatabase();
    migrateTo("036");
    UUID userId = insertRecurringUser("migration.tags");
    UUID accountId = insertRecurringAccount(userId);
    UUID categoryId = insertRecurringCategory(userId);
    UUID transactionId = UUID.randomUUID();
    insertTransaction(transactionId, userId, accountId, categoryId, "MANUAL", "{}");

    migrate();

    assertThat(tableExists("tag")).isTrue();
    assertThat(tableExists("transaction_tag")).isTrue();
    assertThat(columnExists("tag", "name_enc")).isTrue();
    assertThat(columnExists("tag", "name_hmac")).isTrue();
    assertThat(columnExists("tag", "archived_at")).isTrue();
    assertThat(columnExists("categorization_batch", "target_tag_id")).isTrue();
    assertThat(columnExists("categorization_batch_item", "previous_tag_present")).isTrue();
    assertThat(indexExists("transaction_tag_user_tag_ix")).isTrue();
    assertThat(constraintDefinition("transaction_tag", "transaction_tag_transaction_fk"))
        .contains("ON DELETE CASCADE");
    assertThat(constraintDefinition("transaction_tag", "transaction_tag_tag_fk"))
        .contains("ON DELETE CASCADE");
    assertThat(constraintDefinition("categorization_batch", "categorization_batch_mode_ck"))
        .contains("ADD_TAG")
        .contains("REMOVE_TAG");

    UUID tagId = UUID.randomUUID();
    byte[] hmac = new byte[] {1, 2, 3};
    jdbcTemplate.update(
        "insert into tag (id, user_id, name_enc, name_hmac, color, created_at, updated_at,"
            + " version) values (?, ?, ?, ?, '#64748B', now(), now(), 0)",
        tagId,
        userId,
        new byte[] {9},
        hmac);
    // Ativas e arquivadas compartilham a unicidade do nome.
    jdbcTemplate.update("update tag set archived_at = now() where id = ?", tagId);
    assertThatThrownBy(
            () ->
                jdbcTemplate.update(
                    "insert into tag (id, user_id, name_enc, name_hmac, color, created_at,"
                        + " updated_at, version) values (?, ?, ?, ?, '#64748B', now(), now(), 0)",
                    UUID.randomUUID(),
                    userId,
                    new byte[] {8},
                    hmac))
        .hasMessageContaining("tag_user_name_uk");

    jdbcTemplate.update(
        "insert into transaction_tag (transaction_id, tag_id, user_id, created_at)"
            + " values (?, ?, ?, now())",
        transactionId,
        tagId,
        userId);
    assertThatThrownBy(
            () ->
                jdbcTemplate.update(
                    "insert into transaction_tag (transaction_id, tag_id, user_id, created_at)"
                        + " values (?, ?, ?, now())",
                    transactionId,
                    tagId,
                    userId))
        .hasMessageContaining("transaction_tag_pk");

    // A exclusão da tag remove apenas os vínculos correspondentes.
    jdbcTemplate.update("delete from tag where id = ?", tagId);
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from transaction_tag where tag_id = ?", Integer.class, tagId))
        .isZero();

    UUID batchId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into categorization_batch (id, user_id, mode, status, category_id,"
            + " target_tag_id, candidate_count, affected_count, protected_count, created_at,"
            + " preview_expires_at, updated_at, version) values (?, ?, 'ADD_TAG', 'PREVIEW',"
            + " null, ?, 1, 1, 0, now(), now() + interval '5 minutes', now(), 0)",
        batchId,
        userId,
        UUID.randomUUID());
    assertThatThrownBy(
            () ->
                jdbcTemplate.update(
                    "insert into categorization_batch (id, user_id, mode, status, category_id,"
                        + " target_tag_id, candidate_count, affected_count, protected_count,"
                        + " created_at, preview_expires_at, updated_at, version) values (?, ?,"
                        + " 'ADD_TAG', 'PREVIEW', ?, ?, 1, 1, 0, now(),"
                        + " now() + interval '5 minutes', now(), 0)",
                    UUID.randomUUID(),
                    userId,
                    categoryId,
                    UUID.randomUUID()))
        .hasMessageContaining("categorization_batch_set_excluded_ck");
  }

  private UUID insertRecurringUser(String username) {
    UUID userId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into app_user (id, username_normalized, username_display, password_hash, status,"
            + " created_at, updated_at, version) values (?, ?, ?, 'hash', 'ACTIVE', now(), now(), 0)",
        userId,
        username,
        username);
    return userId;
  }

  private UUID insertRecurringAccount(UUID userId) {
    UUID accountId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into financial_account (id, user_id, origin, type, currency, status, created_at,"
            + " updated_at, version) values (?, ?, 'MANUAL', 'BANK', 'BRL', 'ACTIVE', now(), now(), 0)",
        accountId,
        userId);
    return accountId;
  }

  private UUID insertRecurringCategory(UUID userId) {
    UUID categoryId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into category (id, user_id, name_enc, normalized_name_hash, kind, active,"
            + " created_at, updated_at, version) values (?, ?, ?, ?, 'OTHER', true, now(), now(), 0)",
        categoryId,
        userId,
        new byte[] {1},
        new byte[] {2});
    return categoryId;
  }

  private UUID insertRecurringRule(UUID userId, UUID accountId) {
    UUID ruleId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into recurring_rule (id, user_id, state, effective_on, first_expected_on,"
            + " frequency, account_id, currency, direction, name_enc, amount_mode, intent_hash,"
            + " created_at, updated_at) values (?, ?, 'ACTIVE', current_date, current_date,"
            + " 'MONTHLY', ?, 'BRL', 'EXPENSE', ?, 'VARIABLE', ?, now(), now())",
        ruleId,
        userId,
        accountId,
        new byte[] {1},
        new byte[] {2});
    return ruleId;
  }

  private UUID insertRecurringOccurrence(UUID userId, UUID ruleId, UUID accountId) {
    return insertRecurringOccurrence(userId, ruleId, accountId, "2027-05-05");
  }

  private UUID insertRecurringOccurrence(
      UUID userId, UUID ruleId, UUID accountId, String expectedOn) {
    UUID occurrenceId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into recurring_occurrence (id, user_id, rule_id, expected_on, rule_version,"
            + " name_enc, amount_mode, currency, direction, account_id, availability, created_at,"
            + " updated_at) values (?, ?, ?, cast(? as date), 1, ?, 'VARIABLE', 'BRL',"
            + " 'EXPENSE', ?, 'ACTIVE', now(), now())",
        occurrenceId,
        userId,
        ruleId,
        expectedOn,
        new byte[] {1},
        accountId);
    return occurrenceId;
  }

  private void insertRecurringMatch(
      UUID userId, UUID occurrenceId, UUID transactionId, String state) {
    jdbcTemplate.update(
        "insert into recurring_match (id, user_id, occurrence_id, transaction_id, origin, state,"
            + " criterion_version, observed_revision, decided_at, created_at, updated_at)"
            + " values (?, ?, ?, ?, 'MANUAL', ?, 1, 0, now(), now(), now())",
        UUID.randomUUID(),
        userId,
        occurrenceId,
        transactionId,
        state);
  }

  private void insertTransaction(
      UUID id, UUID userId, UUID accountId, UUID categoryId, String source, String editedFields) {
    jdbcTemplate.update(
        "insert into transaction (id, user_id, account_id, category_id, source, type, status,"
            + " posted_on, currency, amount_source_enc, amount_effective_enc, description_source_enc,"
            + " description_effective_enc, edited_fields, reconciliation_state, created_at, updated_at,"
            + " version) values (?, ?, ?, ?, ?, 'DEBIT', 'POSTED', current_date, 'BRL', ?, ?, ?, ?,"
            + " ?::text[], 'NONE', now(), now(), 0)",
        id,
        userId,
        accountId,
        categoryId,
        source,
        new byte[] {1},
        new byte[] {1},
        new byte[] {1},
        new byte[] {1},
        editedFields);
  }

  @Test
  void v039ExpandeMetasComFonteUnicaEmBancoVazioEPopulado() {
    cleanDatabase();
    migrateTo("038");

    UUID userId = UUID.randomUUID();
    UUID legacyGoalId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into app_user (id, username_normalized, username_display, password_hash, status,"
            + " created_at, updated_at, version) values (?, ?, ?, ?, 'ACTIVE', now(), now(), 0)",
        userId,
        "migration.goals",
        "migration.goals",
        "hash");
    jdbcTemplate.update(
        "insert into financial_goal (id, user_id, name_enc, type, target_amount_enc, status,"
            + " progress_rule, created_at, updated_at, version)"
            + " values (?, ?, ?, 'TRAVEL', ?, 'ACTIVE', 'ALLOCATIONS', now(), now(), 0)",
        legacyGoalId,
        userId,
        new byte[] {1},
        new byte[] {2});

    migrate();

    for (String column :
        List.of(
            "source_type",
            "source_id",
            "manual_amount_enc",
            "source_since",
            "frozen_amount_enc",
            "frozen_at",
            "migration_notice_reason",
            "migration_notice_ack_at")) {
      assertThat(columnExists("financial_goal", column)).as(column).isTrue();
    }
    assertThat(indexExists("financial_goal_source_uk")).isTrue();
    assertThat(constraintDefinition("financial_goal", "financial_goal_source_ck"))
        .contains("NOT VALID");
    assertThat(constraintDefinition("financial_goal", "financial_goal_source_required_ck"))
        .contains("NOT VALID");
    assertThat(
            jdbcTemplate.queryForObject(
                "select source_type from financial_goal where id = ?", String.class, legacyGoalId))
        .isNull();

    // Linhas novas já precisam declarar uma fonte, mesmo antes da validação final.
    assertThatThrownBy(
            () ->
                jdbcTemplate.update(
                    "insert into financial_goal (id, user_id, name_enc, target_amount_enc, status,"
                        + " created_at, updated_at, version)"
                        + " values (?, ?, ?, ?, 'ACTIVE', now(), now(), 0)",
                    UUID.randomUUID(),
                    userId,
                    new byte[] {3},
                    new byte[] {4},
                    new byte[] {5}))
        .isInstanceOf(DataIntegrityViolationException.class);

    // Conversão preenche a fonte manual, mantém o alvo e permite validar a restrição final.
    jdbcTemplate.update(
        "update financial_goal set source_type = 'MANUAL', manual_amount_enc = ?,"
            + " source_since = current_date where id = ?",
        new byte[] {9},
        legacyGoalId);
    jdbcTemplate.execute("alter table financial_goal validate constraint financial_goal_source_ck");
    jdbcTemplate.execute(
        "alter table financial_goal validate constraint financial_goal_source_required_ck");
    assertThat(constraintDefinition("financial_goal", "financial_goal_source_ck"))
        .doesNotContain("NOT VALID");

    // Combinações mistas e fonte repetida no mesmo titular são rejeitadas no banco.
    assertThatThrownBy(
            () ->
                jdbcTemplate.update(
                    "insert into financial_goal (id, user_id, name_enc, target_amount_enc, status,"
                        + " source_type, source_id, manual_amount_enc, source_since,"
                        + " created_at, updated_at, version)"
                        + " values (?, ?, ?, ?, 'ACTIVE', 'ACCOUNT', ?, ?, current_date,"
                        + " now(), now(), 0)",
                    UUID.randomUUID(),
                    userId,
                    new byte[] {6},
                    new byte[] {7},
                    UUID.randomUUID(),
                    new byte[] {8}))
        .isInstanceOf(DataIntegrityViolationException.class);

    UUID accountId = UUID.randomUUID();
    for (int index = 0; index < 2; index++) {
      UUID goalId = UUID.randomUUID();
      if (index == 1) {
        assertThatThrownBy(
                () ->
                    jdbcTemplate.update(
                        "insert into financial_goal (id, user_id, name_enc, target_amount_enc,"
                            + " status, source_type, source_id, source_since,"
                            + " created_at, updated_at, version)"
                            + " values (?, ?, ?, ?, 'ACTIVE', 'ACCOUNT', ?, current_date,"
                            + " now(), now(), 0)",
                        goalId,
                        userId,
                        new byte[] {10},
                        new byte[] {11},
                        accountId))
            .isInstanceOf(DataIntegrityViolationException.class);
      } else {
        jdbcTemplate.update(
            "insert into financial_goal (id, user_id, name_enc, target_amount_enc, status,"
                + " source_type, source_id, source_since, created_at, updated_at, version)"
                + " values (?, ?, ?, ?, 'ACTIVE', 'ACCOUNT', ?, current_date, now(), now(), 0)",
            goalId,
            userId,
            new byte[] {10},
            new byte[] {11},
            accountId);
      }
    }
  }

  @Test
  void v041DaVigenciaAosLimitesExistentesSemCopiarParaTras() {
    cleanDatabase();
    migrateTo("040");

    UUID userId = UUID.randomUUID();
    insertUser(userId, "migration.vigencia");
    UUID categoryId = UUID.randomUUID();
    insertCategory(categoryId, userId, null, Timestamp.from(Instant.now()));
    for (String month : List.of("2026-10-01", "2026-11-01")) {
      jdbcTemplate.update(
          "insert into monthly_budget_limit (id, user_id, month_start, category_id, currency,"
              + " limit_amount_enc, version, created_at, updated_at)"
              + " values (?, ?, ?, ?, 'BRL', ?, 0, now(), now())",
          UUID.randomUUID(),
          userId,
          java.sql.Date.valueOf(month),
          categoryId,
          new byte[] {1});
    }

    migrate();

    // Cada limite vira vigência no seu mês; nada é criado nem copiado.
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from monthly_budget_limit where effective_from = month_start",
                Integer.class))
        .isEqualTo(2);
    assertThat(
            jdbcTemplate.queryForObject("select count(*) from monthly_budget_limit", Integer.class))
        .isEqualTo(2);
    // O registro sem valor (remoção) passa a ser aceito.
    jdbcTemplate.update(
        "insert into monthly_budget_limit (id, user_id, month_start, effective_from, category_id,"
            + " currency, limit_amount_enc, version, created_at, updated_at)"
            + " values (?, ?, '2026-12-01', '2026-12-01', ?, 'BRL', null, 0, now(), now())",
        UUID.randomUUID(),
        userId,
        categoryId);
  }

  @Test
  void v039AceitaBaseVaziaDepoisDeMigrarTudo() {
    cleanDatabase();
    migrate();

    assertThat(currentVersion()).isEqualTo(ultimaVersao());
    assertThat(columnExists("financial_goal", "source_type")).isTrue();
    assertThat(indexExists("financial_goal_source_uk")).isTrue();
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from financial_goal where source_type is null", Integer.class))
        .isZero();
  }

  private boolean indexExists(String index) {
    return Boolean.TRUE.equals(
        jdbcTemplate.queryForObject(
            "select exists (select 1 from pg_indexes where schemaname = 'public' and indexname = ?)",
            Boolean.class,
            index));
  }

  private String constraintDefinition(String table, String constraint) {
    return jdbcTemplate.queryForObject(
        """
        select pg_get_constraintdef(oid)
          from pg_constraint
         where conrelid = ('public.' || ?)::regclass and conname = ?
        """,
        String.class,
        table,
        constraint);
  }

  private boolean columnExists(String table, String column) {
    return Boolean.TRUE.equals(
        jdbcTemplate.queryForObject(
            """
            select exists (
              select 1 from information_schema.columns
               where table_schema = 'public' and table_name = ? and column_name = ?
            )
            """,
            Boolean.class,
            table,
            column));
  }

  @Test
  void reaplicarMigracoesNaoDeixaPendencias() {
    cleanDatabase();
    migrate();

    migrate();

    assertThat(flyway().info().pending()).isEmpty();
    assertThat(currentVersion()).isEqualTo(ultimaVersao());
  }

  @Test
  void v030PreservaCartaoLegadoComOrigemDoLimiteDesconhecida() {
    cleanDatabase();
    migrateTo("029");

    UUID userId = UUID.randomUUID();
    UUID accountId = UUID.randomUUID();
    UUID profileId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into app_user (id, username_normalized, username_display, password_hash, status,"
            + " created_at, updated_at, version) values (?, ?, ?, ?, 'ACTIVE', now(), now(), 0)",
        userId,
        "migration.limit",
        "migration.limit",
        "hash");
    jdbcTemplate.update(
        "insert into financial_account (id, user_id, origin, type, currency, status, created_at,"
            + " updated_at, version) values (?, ?, 'MANUAL', 'BANK', 'BRL', 'ACTIVE', now(),"
            + " now(), 0)",
        accountId,
        userId);
    jdbcTemplate.update(
        "insert into card_profile (id, user_id, account_id, closing_day, due_day, credit_limit_enc,"
            + " credit_balance_enc, source, created_at, updated_at, version)"
            + " values (?, ?, ?, 5, 15, ?, ?, 'PROVIDER', now(), now(), 0)",
        profileId,
        userId,
        accountId,
        new byte[] {9},
        new byte[] {1});

    migrate();

    assertThat(columnExists("card_profile", "credit_limit_source")).isTrue();
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from card_profile where id = ? and credit_limit_source is null",
                Integer.class,
                profileId))
        .isEqualTo(1);
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from card_profile where id = ? and credit_limit_enc is not null",
                Integer.class,
                profileId))
        .isEqualTo(1);
  }

  @Test
  void aceitaMigracaoSobreSnapshotDaVersaoAnterior() {
    List<String> versions = versoesAplicaveis();
    List<String> casos = versions.stream().filter(version -> numero(version) >= 2).toList();
    org.junit.jupiter.api.Assumptions.assumeFalse(
        casos.isEmpty(),
        "Ainda não há migração >= V002; o cenário snapshot+restore será exercitado nas próximas fases.");

    for (String version : casos) {
      String anterior = versions.get(versions.indexOf(version) - 1);
      cleanDatabase();
      migrateTo(anterior);
      snapshot("v" + anterior);

      cleanDatabase();
      restore("v" + anterior);
      assertThat(currentVersion()).isEqualTo(anterior);

      migrateTo(version);
      assertThat(currentVersion()).isEqualTo(version);
    }
  }

  @Test
  void v018DeduplicaCategoriaComMesmaChavePredefinidaEImpoeUnicidade() {
    cleanDatabase();
    migrateTo("017");

    UUID userId = UUID.randomUUID();
    Timestamp now = Timestamp.from(Instant.now());
    jdbcTemplate.update(
        """
        insert into app_user
          (id, username_normalized, username_display, password_hash, status,
           created_at, updated_at, version)
        values (?, 'categoria.teste', 'categoria.teste', 'hash', 'ACTIVE', ?, ?, 0)
        """,
        userId,
        now,
        now);

    UUID keep = UUID.randomUUID();
    UUID duplicate = UUID.randomUUID();
    insertCategory(keep, userId, "moradia", now);
    insertCategory(duplicate, userId, "moradia", Timestamp.from(now.toInstant().plusSeconds(1)));

    migrateTo("018");

    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from category where user_id = ? and predefined_key = 'moradia'",
                Integer.class,
                userId))
        .isEqualTo(1);
    assertThat(
            jdbcTemplate.queryForList(
                "select id from category where user_id = ? and predefined_key = 'moradia'",
                UUID.class,
                userId))
        .containsExactly(keep);

    assertThatThrownBy(() -> insertCategory(UUID.randomUUID(), userId, "moradia", now))
        .isInstanceOf(DataIntegrityViolationException.class);
  }

  private void insertCategory(UUID id, UUID userId, String predefinedKey, Timestamp createdAt) {
    jdbcTemplate.update(
        """
        insert into category
          (id, user_id, name_enc, normalized_name_hash, kind, predefined_key, active,
           created_at, updated_at, version)
        values (?, ?, ?, ?, 'EXPENSE', ?, true, ?, ?, 0)
        """,
        id,
        userId,
        new byte[] {1},
        UUID.randomUUID().toString().getBytes(java.nio.charset.StandardCharsets.UTF_8),
        predefinedKey,
        createdAt,
        createdAt);
  }

  @Test
  void migracaoQuebradaFalhaAntesDeAplicacaoFicarPronta(@TempDir Path tempDir) throws IOException {
    cleanDatabase();
    Files.writeString(
        tempDir.resolve("V999__broken.sql"),
        "create table broken_schema (id uuid primary key;" // sintaxe inválida de propósito
        );

    Flyway brokenFlyway =
        Flyway.configure()
            .dataSource(postgres().getJdbcUrl(), postgres().getUsername(), postgres().getPassword())
            .locations("classpath:db/migration", "filesystem:" + tempDir.toAbsolutePath())
            .cleanDisabled(false)
            .load();

    // O Spring Boot executa Flyway antes de declarar readiness; uma falha aqui interrompe o start.
    assertThatThrownBy(brokenFlyway::migrate).isInstanceOf(FlywayException.class);
    assertThat(tableExists("broken_schema")).isFalse();
  }

  @Test
  void v033CriaLimitesMensaisComIsolamentoEAlvosUnicos() {
    cleanDatabase();
    migrateTo("032");

    UUID userId = UUID.randomUUID();
    UUID otherUserId = UUID.randomUUID();
    insertUser(userId, "migration.budget.a");
    insertUser(otherUserId, "migration.budget.b");
    UUID categoryId = UUID.randomUUID();
    UUID otherCategoryId = UUID.randomUUID();
    Timestamp now = Timestamp.from(Instant.now());
    insertCategory(categoryId, userId, null, now);
    insertCategory(otherCategoryId, otherUserId, null, now);

    migrate();

    assertThat(tableExists("monthly_budget_limit")).isTrue();
    assertThat(tableExists("monthly_budget_creation_intent")).isTrue();
    assertThat(columnExists("monthly_budget_limit", "limit_amount_enc")).isTrue();
    assertThat(indexExists("monthly_budget_limit_general_uk")).isTrue();
    assertThat(indexExists("monthly_budget_limit_category_uk")).isTrue();
    assertThat(constraintDefinition("monthly_budget_limit", "monthly_budget_limit_category_fk"))
        .contains("ON DELETE RESTRICT");
    assertThat(constraintDefinition("monthly_budget_limit", "monthly_budget_limit_month_ck"))
        .containsIgnoringCase("extract")
        .contains("month_start");
    assertThat(constraintDefinition("monthly_budget_limit", "monthly_budget_limit_currency_ck"))
        .contains("BRL");

    UUID generalId = UUID.randomUUID();
    insertBudget(generalId, userId, "2026-11-01", null, "BRL");
    assertThatThrownBy(() -> insertBudget(UUID.randomUUID(), userId, "2026-11-01", null, "BRL"))
        .isInstanceOf(DataIntegrityViolationException.class);
    assertThatThrownBy(
            () -> insertBudget(UUID.randomUUID(), userId, "2026-11-02", categoryId, "BRL"))
        .isInstanceOf(DataIntegrityViolationException.class);
    assertThatThrownBy(
            () -> insertBudget(UUID.randomUUID(), userId, "2026-11-01", categoryId, "USD"))
        .isInstanceOf(DataIntegrityViolationException.class);
    assertThatThrownBy(
            () -> insertBudget(UUID.randomUUID(), userId, "2026-12-01", otherCategoryId, "BRL"))
        .isInstanceOf(DataIntegrityViolationException.class);

    UUID intentId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into monthly_budget_creation_intent (user_id, intent_id, limit_id, created_at)"
            + " values (?, ?, ?, now())",
        userId,
        intentId,
        generalId);
    assertThatThrownBy(
            () ->
                jdbcTemplate.update(
                    "insert into monthly_budget_creation_intent"
                        + " (user_id, intent_id, limit_id, created_at) values (?, ?, ?, now())",
                    userId,
                    intentId,
                    UUID.randomUUID()))
        .isInstanceOf(DataIntegrityViolationException.class);
  }

  @Test
  void v042ConverteReservaDasConexoesEApagaTaxaDeReferencia() {
    cleanDatabase();
    migrateTo("041");

    UUID userId = UUID.randomUUID();
    insertUser(userId, "migration.patrimonio");
    UUID integrationId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into pluggy_integration (id, user_id, provider, status, created_at,"
            + " updated_at, version) values (?, ?, 'MEU_PLUGGY', 'ACTIVE', now(), now(), 0)",
        integrationId,
        userId);
    UUID unknownConnection = UUID.randomUUID();
    UUID includedConnection = UUID.randomUUID();
    for (UUID id : List.of(unknownConnection, includedConnection)) {
      jdbcTemplate.update(
          "insert into pluggy_connection (id, user_id, integration_id, status,"
              + " consecutive_failures, reserved_balance_treatment, created_at, updated_at,"
              + " version) values (?, ?, ?, 'ACTIVE', 0, ?, now(), now(), 0)",
          id,
          userId,
          integrationId,
          id.equals(unknownConnection) ? "UNKNOWN" : "INCLUDED_IN_BALANCE");
    }
    jdbcTemplate.update(
        "insert into investment_preference (id, user_id, reference_label_enc,"
            + " reference_monthly_rate_enc, version, created_at, updated_at)"
            + " values (?, ?, ?, ?, 0, now(), now())",
        UUID.randomUUID(),
        userId,
        new byte[] {1},
        new byte[] {2});

    migrate();

    assertThat(treatmentOf(unknownConnection)).isEqualTo("SEPARATE_ASSET");
    // A escolha explícita da pessoa é preservada.
    assertThat(treatmentOf(includedConnection)).isEqualTo("INCLUDED_IN_BALANCE");
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from pluggy_connection_treatment_v042", Integer.class))
        .isEqualTo(1);
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from investment_preference", Integer.class))
        .isZero();

    // Conexão nova sem tratamento informado herda o novo padrão.
    UUID fresh = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into pluggy_connection (id, user_id, integration_id, status,"
            + " consecutive_failures, created_at, updated_at, version)"
            + " values (?, ?, ?, 'ACTIVE', 0, now(), now(), 0)",
        fresh,
        userId,
        integrationId);
    assertThat(treatmentOf(fresh)).isEqualTo("SEPARATE_ASSET");
  }

  private String treatmentOf(UUID connectionId) {
    return jdbcTemplate.queryForObject(
        "select reserved_balance_treatment from pluggy_connection where id = ?",
        String.class,
        connectionId);
  }

  private void insertUser(UUID id, String username) {
    jdbcTemplate.update(
        "insert into app_user (id, username_normalized, username_display, password_hash, status,"
            + " created_at, updated_at, version) values (?, ?, ?, ?, 'ACTIVE', now(), now(), 0)",
        id,
        username,
        username,
        "hash");
  }

  private void insertBudget(
      UUID id, UUID userId, String monthStart, UUID categoryId, String currency) {
    jdbcTemplate.update(
        "insert into monthly_budget_limit (id, user_id, month_start, effective_from, category_id,"
            + " currency, limit_amount_enc, version, created_at, updated_at)"
            + " values (?, ?, ?, ?, ?, ?, ?, 0, now(), now())",
        id,
        userId,
        java.sql.Date.valueOf(monthStart),
        java.sql.Date.valueOf(monthStart),
        categoryId,
        currency,
        new byte[] {1});
  }

  private String ultimaVersao() {
    return versoesAplicaveis().getLast();
  }

  private List<String> versoesAplicaveis() {
    return java.util.Arrays.stream(flyway().info().all())
        .filter(info -> info.getVersion() != null)
        .map(MigrationInfo::getVersion)
        .filter(Objects::nonNull)
        .map(version -> version.getVersion())
        .sorted(Comparator.comparingInt(MigrationIT::numero))
        .toList();
  }

  private static int numero(String version) {
    return Integer.parseInt(version.replaceFirst("^0+(?!$)", ""));
  }
}
