package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.KeyRing;
import com.deltafinance.shared.crypto.KeyRotationJob;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.support.PostgresTestBase;
import com.deltafinance.support.TestDataFactory;
import com.deltafinance.support.TwoUserFixture.TestUser;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;

/** Rotação online da chave de dados (T176): regrava com a nova versão e é idempotente. */
class KeyRotationIT extends PostgresTestBase {

  @Autowired private CryptoService cryptoService;
  @Autowired private PasswordEncoder passwordEncoder;
  @Autowired private Clock clock;

  private TestUser user;
  private UUID categoryId;
  private UUID accountId;
  private UUID transactionId;
  private UUID ruleId;
  private UUID correctionId;
  private UUID manualItemId;
  private UUID goalId;
  private UUID allocationId;
  private UUID snapshotId;
  private UUID idempotencyId;
  private UUID integrationId;
  private UUID connectionId;
  private UUID providerInvestmentId;
  private UUID providerTransactionId;
  private UUID providerSyncId;
  private UUID investmentIncomeId;
  private UUID budgetLimitId;
  private UUID budgetIntentId;
  private UUID recurringRuleId;
  private UUID recurringOccurrenceId;
  private UUID recurringMatchId;
  private UUID recurringHistoryId;
  private UUID preferenceId;

  @BeforeEach
  void setUp() {
    cleanIdentityData();
    user = TestDataFactory.createUser(jdbcTemplate, passwordEncoder, "rotation");
    categoryId = UUID.randomUUID();
    accountId = UUID.randomUUID();
    transactionId = UUID.randomUUID();
    ruleId = UUID.randomUUID();
    correctionId = UUID.randomUUID();
    preferenceId = UUID.randomUUID();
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
            "Categoria rotacionada", new CryptoContext(user.id(), "category", "name", categoryId)),
        new byte[] {9, 9, 9},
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
            "Carteira rotacionada",
            new CryptoContext(user.id(), "financial_account", "alias", accountId)),
        cryptoService.encrypt(
            "Carteira exibida",
            new CryptoContext(user.id(), "financial_account", "display_name", accountId)),
        now,
        now);
    jdbcTemplate.update(
        """
        insert into transaction
          (id, user_id, account_id, category_id, source, type, status, posted_on, currency,
           amount_source_enc, amount_effective_enc, description_source_enc,
           description_effective_enc, provider_category_enc, created_at, updated_at, version)
        values (?, ?, ?, ?, 'IMPORTED', 'DEBIT', 'POSTED', '2026-10-01', 'BRL', ?, ?, ?, ?, ?, ?, ?, 0)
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
            "Descrição rotacionada",
            new CryptoContext(user.id(), "transaction", "description_source", transactionId)),
        cryptoService.encrypt(
            "Descrição rotacionada",
            new CryptoContext(user.id(), "transaction", "description_effective", transactionId)),
        cryptoService.encrypt(
            "Categoria do provedor",
            new CryptoContext(user.id(), "transaction", "provider_category", transactionId)),
        now,
        now);
    jdbcTemplate.update(
        """
        insert into categorization_rule
          (id, user_id, name_enc, matcher_kind, matcher_value_enc, category_id, priority,
           definition_version, active, created_at, updated_at, version)
        values (?, ?, ?, 'TOKEN', ?, ?, 500, 1, true, ?, ?, 0)
        """,
        ruleId,
        user.id(),
        cryptoService.encrypt(
            "Regra rotacionada",
            new CryptoContext(user.id(), "categorization_rule", "name", ruleId)),
        cryptoService.encrypt(
            "padaria",
            new CryptoContext(user.id(), "categorization_rule", "matcher_value", ruleId)),
        categoryId,
        now,
        now);
    jdbcTemplate.update(
        """
        insert into transaction_correction
          (id, user_id, transaction_id, field_name, old_value_enc, new_value_enc, changed_at,
           created_at, updated_at, version, reason_enc)
        values (?, ?, ?, 'category', ?, ?, ?, ?, ?, 0, ?)
        """,
        correctionId,
        user.id(),
        transactionId,
        cryptoService.encrypt(
            "Categoria anterior",
            new CryptoContext(user.id(), "transaction_correction", "old_value", correctionId)),
        cryptoService.encrypt(
            "Categoria nova",
            new CryptoContext(user.id(), "transaction_correction", "new_value", correctionId)),
        now,
        now,
        now,
        cryptoService.encrypt(
            "Motivo rotacionado",
            new CryptoContext(user.id(), "transaction_correction", "reason", correctionId)));
    manualItemId = UUID.randomUUID();
    goalId = UUID.randomUUID();
    allocationId = UUID.randomUUID();
    snapshotId = UUID.randomUUID();
    idempotencyId = UUID.randomUUID();
    integrationId = UUID.randomUUID();
    connectionId = UUID.randomUUID();
    providerInvestmentId = UUID.randomUUID();
    providerTransactionId = UUID.randomUUID();
    providerSyncId = UUID.randomUUID();
    investmentIncomeId = UUID.randomUUID();
    budgetLimitId = UUID.randomUUID();
    budgetIntentId = UUID.randomUUID();
    insertPostMvpRows(now);
    insertRecurringRows(now);
  }

  private void insertRecurringRows(Timestamp now) {
    recurringRuleId = UUID.randomUUID();
    recurringOccurrenceId = UUID.randomUUID();
    recurringMatchId = UUID.randomUUID();
    recurringHistoryId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into recurring_rule (id, user_id, version, state, effective_on,"
            + " first_expected_on, frequency, account_id, currency, direction, name_enc,"
            + " amount_mode, intent_hash, created_at, updated_at) values (?, ?, 1, 'ACTIVE',"
            + " '2026-10-01', '2026-10-05', 'MONTHLY', ?, 'BRL', 'EXPENSE', ?, 'VARIABLE', ?, ?, ?)",
        recurringRuleId,
        user.id(),
        accountId,
        encrypt(recurringRuleId, "recurring_rule", "name", "Previsão rotacionada"),
        new byte[] {1},
        now,
        now);
    jdbcTemplate.update(
        "insert into recurring_occurrence (id, user_id, rule_id, expected_on, rule_version,"
            + " name_enc, amount_mode, amount_enc, currency, direction, account_id, availability,"
            + " created_at, updated_at) values (?, ?, ?, '2026-10-05', 1, ?, 'FIXED', ?, 'BRL',"
            + " 'EXPENSE', ?, 'ACTIVE', ?, ?)",
        recurringOccurrenceId,
        user.id(),
        recurringRuleId,
        encrypt(recurringOccurrenceId, "recurring_occurrence", "name", "Data rotacionada"),
        encrypt(recurringOccurrenceId, "recurring_occurrence", "amount", "10.00"),
        accountId,
        now,
        now);
    jdbcTemplate.update(
        "insert into recurring_match (id, user_id, occurrence_id, transaction_id, origin, state,"
            + " criterion_version, observed_revision, observed_posted_on, observed_amount_enc,"
            + " decided_at, created_at, updated_at) values (?, ?, ?, ?, 'MANUAL', 'ACTIVE', 1, 0,"
            + " '2026-10-01', ?, ?, ?, ?)",
        recurringMatchId,
        user.id(),
        recurringOccurrenceId,
        transactionId,
        encrypt(recurringMatchId, "recurring_match", "observed_amount", "-10.00"),
        now,
        now,
        now);
    jdbcTemplate.update(
        "insert into recurring_history (id, user_id, rule_id, action, actor, version, details_enc,"
            + " occurred_at) values (?, ?, ?, 'CREATED', 'OWNER', 1, ?, ?)",
        recurringHistoryId,
        user.id(),
        recurringRuleId,
        encrypt(recurringHistoryId, "recurring_history", "details", "{}"),
        now);
  }

  private void insertPostMvpRows(Timestamp now) {
    jdbcTemplate.update(
        """
        insert into investment_preference
          (id, user_id, reference_label_enc, reference_monthly_rate_enc, version,
           created_at, updated_at)
        values (?, ?, ?, ?, 0, ?, ?)
        """,
        preferenceId,
        user.id(),
        encrypt(preferenceId, "investment_preference", "reference_label", "Cofrinho"),
        encrypt(preferenceId, "investment_preference", "reference_monthly_rate", "0.80"),
        now,
        now);
    jdbcTemplate.update(
        """
        insert into monthly_budget_limit
          (id, user_id, month_start, effective_from, category_id, currency, limit_amount_enc, version,
           created_at, updated_at)
        values (?, ?, '2026-10-01', '2026-10-01', ?, 'BRL', ?, 0, ?, ?)
        """,
        budgetLimitId,
        user.id(),
        categoryId,
        encrypt(budgetLimitId, "monthly_budget_limit", "limit_amount", "250.00"),
        now,
        now);
    jdbcTemplate.update(
        """
        insert into monthly_budget_creation_intent (user_id, intent_id, limit_id, created_at)
        values (?, ?, ?, ?)
        """,
        user.id(),
        budgetIntentId,
        budgetLimitId,
        now);
    jdbcTemplate.update(
        """
        insert into manual_asset_liability
          (id, user_id, kind, type, description_enc, reference_value_enc, reference_date,
           notes_enc, created_at, updated_at, version)
        values (?, ?, 'ASSET', 'IMOVEL', ?, ?, '2026-10-01', ?, ?, ?, 0)
        """,
        manualItemId,
        user.id(),
        encrypt(manualItemId, "manual_asset_liability", "description", "Item rotacionado"),
        encrypt(manualItemId, "manual_asset_liability", "reference_value", "100000.00"),
        encrypt(manualItemId, "manual_asset_liability", "notes", "Nota"),
        now,
        now);
    jdbcTemplate.update(
        """
        insert into financial_goal
          (id, user_id, name_enc, description_enc, notes_enc, type, target_amount_enc,
           status, progress_rule, source_type, manual_amount_enc, source_since,
           frozen_amount_enc, frozen_at, created_at, updated_at, version)
        values (?, ?, ?, ?, ?, 'TRAVEL', ?, 'ACTIVE', 'ALLOCATIONS', 'MANUAL', ?, '2026-10-01',
                ?, '2026-10-31', ?, ?, 0)
        """,
        goalId,
        user.id(),
        encrypt(goalId, "financial_goal", "name", "Meta rotacionada"),
        encrypt(goalId, "financial_goal", "description", "Descrição"),
        encrypt(goalId, "financial_goal", "notes", "Nota"),
        encrypt(goalId, "financial_goal", "target_amount", "1000.00"),
        encrypt(goalId, "financial_goal", "manual_amount", "450.00"),
        encrypt(goalId, "financial_goal", "frozen_amount", "400.00"),
        now,
        now);
    jdbcTemplate.update(
        """
        insert into goal_allocation
          (id, user_id, goal_id, ordinal, source_type, allocation_mode, allocated_amount_enc,
           effective_from, created_at, updated_at, version)
        values (?, ?, ?, 0, 'MANUAL', 'FIXED_AMOUNT', ?, '2026-10-01', ?, ?, 0)
        """,
        allocationId,
        user.id(),
        goalId,
        encrypt(allocationId, "goal_allocation", "allocated_amount", "100.00"),
        now,
        now);
    jdbcTemplate.update(
        """
        insert into goal_progress_snapshot
          (id, user_id, goal_id, reference_date, current_value_enc, percentage, remaining_enc,
           rule_version, created_at, updated_at, version)
        values (?, ?, ?, '2026-10-01', ?, 10.00, ?, 'v1', ?, ?, 0)
        """,
        snapshotId,
        user.id(),
        goalId,
        encrypt(snapshotId, "goal_progress_snapshot", "current_value", "100.00"),
        encrypt(snapshotId, "goal_progress_snapshot", "remaining", "900.00"),
        now,
        now);
    jdbcTemplate.update(
        """
        insert into idempotency_key
          (id, user_id, key, method, path, request_hash, response_status, response_body_enc,
           created_at, expires_at)
        values (?, ?, 'idem-rotation-01', 'POST', '/api/v1/transactions', ?, 200, ?, ?, ?)
        """,
        idempotencyId,
        user.id(),
        new byte[] {4, 5, 6},
        encrypt(idempotencyId, "idempotency_key", "response_body", "{}"),
        now,
        Timestamp.from(now.toInstant().plusSeconds(86_400)));
    jdbcTemplate.update(
        """
        insert into pluggy_integration
          (id, user_id, provider, status, created_at, updated_at, version)
        values (?, ?, 'MEU_PLUGGY', 'ACTIVE', ?, ?, 0)
        """,
        integrationId,
        user.id(),
        now,
        now);
    jdbcTemplate.update(
        """
        insert into pluggy_connection
          (id, user_id, integration_id, institution_name_enc, display_name_enc, status,
           created_at, updated_at, version)
        values (?, ?, ?, ?, ?, 'ACTIVE', ?, ?, 0)
        """,
        connectionId,
        user.id(),
        integrationId,
        cryptoService.encrypt(
            "Banco rotacionado",
            new CryptoContext(user.id(), "pluggy_connection", "institution_name", connectionId)),
        cryptoService.encrypt(
            "Conexão exibida",
            new CryptoContext(user.id(), "pluggy_connection", "display_name", connectionId)),
        now,
        now);
    jdbcTemplate.update(
        """
        insert into provider_investment
          (id, user_id, connection_id, external_investment_id_enc,
           external_investment_id_hash, name_enc, code_enc, isin_enc, owner_enc,
           institution_enc, issuer_enc, type, subtype, status, currency, quantity_enc,
           unit_value_enc, amount_enc, balance_enc, amount_original_enc, amount_profit_enc,
           amount_withdrawal_enc, taxes_enc, taxes2_enc, rate_enc, rate_type,
           fixed_annual_rate_enc, last_month_rate_enc, annual_rate_enc,
           last_twelve_months_rate_enc, reference_date, provider_updated_at, synced_at,
           manual_cost_basis_enc, user_asset_class, created_at, updated_at, version)
        values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'EQUITY', 'STOCK', 'ACTIVE', 'BRL',
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CDI', ?, ?, ?, ?, '2026-10-01', ?, ?, ?, 'FII',
                ?, ?, 0)
        """,
        providerInvestmentId,
        user.id(),
        connectionId,
        encrypt(providerInvestmentId, "provider_investment", "external_investment_id", "inv-1"),
        new byte[] {7, 7, 7},
        encrypt(providerInvestmentId, "provider_investment", "name", "FII rotacionado"),
        encrypt(providerInvestmentId, "provider_investment", "code", "AAAA11"),
        encrypt(providerInvestmentId, "provider_investment", "isin", "BRAAAA"),
        encrypt(providerInvestmentId, "provider_investment", "owner", "Titular"),
        encrypt(providerInvestmentId, "provider_investment", "institution", "Instituição"),
        encrypt(providerInvestmentId, "provider_investment", "issuer", "Emissor"),
        encrypt(providerInvestmentId, "provider_investment", "quantity", "10"),
        encrypt(providerInvestmentId, "provider_investment", "unit_value", "100.00"),
        encrypt(providerInvestmentId, "provider_investment", "amount", "1000.00"),
        encrypt(providerInvestmentId, "provider_investment", "balance", "1000.00"),
        encrypt(providerInvestmentId, "provider_investment", "amount_original", "900.00"),
        encrypt(providerInvestmentId, "provider_investment", "amount_profit", "100.00"),
        encrypt(providerInvestmentId, "provider_investment", "amount_withdrawal", "1000.00"),
        encrypt(providerInvestmentId, "provider_investment", "taxes", "0.00"),
        encrypt(providerInvestmentId, "provider_investment", "taxes2", "0.00"),
        encrypt(providerInvestmentId, "provider_investment", "rate", "100"),
        encrypt(providerInvestmentId, "provider_investment", "fixed_annual_rate", "10.00"),
        encrypt(providerInvestmentId, "provider_investment", "last_month_rate", "1.00"),
        encrypt(providerInvestmentId, "provider_investment", "annual_rate", "12.00"),
        encrypt(providerInvestmentId, "provider_investment", "last_twelve_months_rate", "12.00"),
        now,
        now,
        encrypt(providerInvestmentId, "provider_investment", "manual_cost_basis", "900.00"),
        now,
        now);
    jdbcTemplate.update(
        """
        insert into provider_investment_transaction
          (id, user_id, provider_investment_id, external_transaction_id_enc,
           external_transaction_id_hash, dedup_key, type, movement_type, trade_date,
           transaction_date, quantity_enc, unit_value_enc, amount_enc, net_amount_enc,
           description_enc, brokerage_number_enc, expenses_enc, last_seen_at,
           created_at, updated_at, version)
        values (?, ?, ?, ?, ?, ?, 'INTEREST', 'CREDIT', '2026-10-01', '2026-10-01',
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
        """,
        providerTransactionId,
        user.id(),
        providerInvestmentId,
        encrypt(
            providerTransactionId,
            "provider_investment_transaction",
            "external_transaction_id",
            "tx-1"),
        new byte[] {8, 8, 8},
        new byte[] {9, 9, 9},
        encrypt(providerTransactionId, "provider_investment_transaction", "quantity", "0"),
        encrypt(providerTransactionId, "provider_investment_transaction", "unit_value", "1.00"),
        encrypt(providerTransactionId, "provider_investment_transaction", "amount", "12.50"),
        encrypt(providerTransactionId, "provider_investment_transaction", "net_amount", "12.50"),
        encrypt(
            providerTransactionId, "provider_investment_transaction", "description", "Rendimento"),
        encrypt(
            providerTransactionId, "provider_investment_transaction", "brokerage_number", "123"),
        encrypt(providerTransactionId, "provider_investment_transaction", "expenses", "{}"),
        now,
        now,
        now);
    jdbcTemplate.update(
        """
        insert into investment_income
          (id, user_id, provider_investment_id, income_type, income_date, amount_enc,
           description_enc, source, created_at, updated_at, version)
        values (?, ?, ?, 'DIVIDEND', '2026-10-01', ?, ?, 'MANUAL', ?, ?, 0)
        """,
        investmentIncomeId,
        user.id(),
        providerInvestmentId,
        encrypt(investmentIncomeId, "investment_income", "amount", "10.00"),
        encrypt(investmentIncomeId, "investment_income", "description", "Provento rotacionado"),
        now,
        now);
    jdbcTemplate.update(
        """
        insert into provider_investment_sync
          (id, user_id, connection_id, scope, resource_count, available_resource_count,
           pending_resource_count, unavailable_resource_count, resources_collected_at,
           last_synced_at, created_at, updated_at, version)
        values (?, ?, ?, 'AVAILABLE', 1, 1, 0, 0, ?, ?, ?, ?, 0)
        """,
        providerSyncId,
        user.id(),
        connectionId,
        now,
        now,
        now,
        now);
  }

  private byte[] encrypt(UUID recordId, String table, String column, String value) {
    return cryptoService.encrypt(value, new CryptoContext(user.id(), table, column, recordId));
  }

  @Test
  void regravaCamposCifradosComNovaVersaoEPodeSerExecutadaNovamente() throws Exception {
    KeyRing configured = KeyRing.load(Path.of(testResourcePath("crypto-keys-test.json")), 1, 1);
    SecretKey dataV1 = configured.dataKey(1);
    SecretKey indexV1 = configured.indexKey(1);
    SecretKey dataV2 = randomKey();
    SecretKey indexV2 = randomKey();
    KeyRing rotatedRing =
        new KeyRing(Map.of(1, dataV1, 2, dataV2), 2, Map.of(1, indexV1, 2, indexV2), 2);
    CryptoService rotatedCrypto = new CryptoService(rotatedRing);
    KeyRotationJob job = new KeyRotationJob(jdbcTemplate, rotatedCrypto, clock);

    KeyRotationJob.RotationResult first = job.rotate();
    assertThat(first.targetVersion()).isEqualTo(2);
    assertThat(first.failed()).isZero();
    assertThat(first.rotated()).isGreaterThanOrEqualTo(18);

    byte[] categoryBytes =
        jdbcTemplate.queryForObject(
            "select name_enc from category where id = ?", byte[].class, categoryId);
    byte[] accountBytes =
        jdbcTemplate.queryForObject(
            "select alias_enc from financial_account where id = ?", byte[].class, accountId);
    byte[] accountDisplayBytes =
        jdbcTemplate.queryForObject(
            "select display_name_enc from financial_account where id = ?", byte[].class, accountId);
    byte[] connectionDisplayBytes =
        jdbcTemplate.queryForObject(
            "select display_name_enc from pluggy_connection where id = ?",
            byte[].class,
            connectionId);
    assertThat(categoryBytes[1]).isEqualTo((byte) 2);
    assertThat(accountBytes[1]).isEqualTo((byte) 2);
    assertThat(accountDisplayBytes[1]).isEqualTo((byte) 2);
    assertThat(connectionDisplayBytes[1]).isEqualTo((byte) 2);
    assertThat(
            rotatedCrypto.decryptString(
                categoryBytes, new CryptoContext(user.id(), "category", "name", categoryId)))
        .isEqualTo("Categoria rotacionada");
    assertThat(
            rotatedCrypto.decryptString(
                accountBytes,
                new CryptoContext(user.id(), "financial_account", "alias", accountId)))
        .isEqualTo("Carteira rotacionada");
    assertThat(
            rotatedCrypto.decryptString(
                accountDisplayBytes,
                new CryptoContext(user.id(), "financial_account", "display_name", accountId)))
        .isEqualTo("Carteira exibida");
    assertThat(
            rotatedCrypto.decryptString(
                connectionDisplayBytes,
                new CryptoContext(user.id(), "pluggy_connection", "display_name", connectionId)))
        .isEqualTo("Conexão exibida");
    assertRotated(connectionId, "pluggy_connection", "display_name");
    assertRotated(transactionId, "transaction", "provider_category");
    assertRotated(ruleId, "categorization_rule", "name", "matcher_value");
    assertRotated(correctionId, "transaction_correction", "old_value", "new_value", "reason");
    assertRotated(
        manualItemId, "manual_asset_liability", "description", "reference_value", "notes");
    assertRotated(
        goalId,
        "financial_goal",
        "name",
        "description",
        "notes",
        "target_amount",
        "manual_amount",
        "frozen_amount");
    assertRotated(allocationId, "goal_allocation", "allocated_amount");
    assertRotated(snapshotId, "goal_progress_snapshot", "current_value", "remaining");
    assertRotated(idempotencyId, "idempotency_key", "response_body");
    assertRotated(
        providerInvestmentId,
        "provider_investment",
        "external_investment_id",
        "name",
        "code",
        "isin",
        "owner",
        "institution",
        "issuer",
        "quantity",
        "unit_value",
        "amount",
        "balance",
        "amount_original",
        "amount_profit",
        "amount_withdrawal",
        "taxes",
        "taxes2",
        "rate",
        "fixed_annual_rate",
        "last_month_rate",
        "annual_rate",
        "last_twelve_months_rate",
        "manual_cost_basis");
    assertRotated(investmentIncomeId, "investment_income", "amount", "description");
    assertRotated(
        preferenceId, "investment_preference", "reference_label", "reference_monthly_rate");
    assertRotated(budgetLimitId, "monthly_budget_limit", "limit_amount");
    assertRotated(recurringRuleId, "recurring_rule", "name");
    // Estimativa ausente continua ausente após a rotação.
    assertThat(
            jdbcTemplate.queryForObject(
                "select amount_enc is null from recurring_rule where id = ?",
                Boolean.class,
                recurringRuleId))
        .isTrue();
    assertRotated(recurringOccurrenceId, "recurring_occurrence", "name");
    assertRotated(recurringOccurrenceId, "recurring_occurrence", "amount");
    assertRotated(recurringMatchId, "recurring_match", "observed_amount");
    assertRotated(recurringHistoryId, "recurring_history", "details");
    // Contexto autenticado trocado não decifra.
    byte[] sealed =
        jdbcTemplate.queryForObject(
            "select amount_enc from recurring_occurrence where id = ?",
            byte[].class,
            recurringOccurrenceId);
    org.assertj.core.api.Assertions.assertThatThrownBy(
            () ->
                cryptoService.decrypt(
                    sealed,
                    new CryptoContext(
                        user.id(), "recurring_match", "observed_amount", recurringOccurrenceId)))
        .isInstanceOf(RuntimeException.class);
    assertThat(
            rotatedCrypto.decryptString(
                jdbcTemplate.queryForObject(
                    "select limit_amount_enc from monthly_budget_limit where id = ?",
                    byte[].class,
                    budgetLimitId),
                new CryptoContext(
                    user.id(), "monthly_budget_limit", "limit_amount", budgetLimitId)))
        .isEqualTo("250.00");
    assertRotated(
        providerTransactionId,
        "provider_investment_transaction",
        "external_transaction_id",
        "quantity",
        "unit_value",
        "amount",
        "net_amount",
        "description",
        "brokerage_number",
        "expenses");

    KeyRotationJob.RotationResult second = job.rotate();
    assertThat(second.rotated()).isZero();
    assertThat(second.failed()).isZero();
  }

  @Test
  void cifraInvalidaFalhaDeFormaSanitizadaSemInterromperOsDemaisCampos() throws Exception {
    UUID invalidId = UUID.randomUUID();
    Timestamp now = Timestamp.from(Instant.now());
    jdbcTemplate.update(
        """
        insert into monthly_budget_limit
          (id, user_id, month_start, effective_from, category_id, currency, limit_amount_enc, version,
           created_at, updated_at)
        values (?, ?, '2026-11-01', '2026-11-01', null, 'BRL', ?, 0, ?, ?)
        """,
        invalidId,
        user.id(),
        new byte[] {1, 1, 3, 4},
        now,
        now);
    KeyRing configured = KeyRing.load(Path.of(testResourcePath("crypto-keys-test.json")), 1, 1);
    KeyRing rotatedRing =
        new KeyRing(
            Map.of(1, configured.dataKey(1), 2, randomKey()),
            2,
            Map.of(1, configured.indexKey(1), 2, randomKey()),
            2);
    KeyRotationJob job = new KeyRotationJob(jdbcTemplate, new CryptoService(rotatedRing), clock);

    KeyRotationJob.RotationResult result = job.rotate();

    assertThat(result.failed()).isGreaterThanOrEqualTo(1);
    assertThat(result.rotated()).isGreaterThan(0);
    assertThat(
            jdbcTemplate.queryForObject(
                "select limit_amount_enc from monthly_budget_limit where id = ?",
                byte[].class,
                invalidId))
        .containsExactly(1, 1, 3, 4);
  }

  private void assertRotated(UUID id, String table, String... columns) {
    for (String column : columns) {
      byte[] payload =
          jdbcTemplate.queryForObject(
              "select " + column + "_enc from " + table + " where id = ?", byte[].class, id);
      assertThat(payload[1]).as("%s.%s", table, column).isEqualTo((byte) 2);
    }
  }

  private static SecretKey randomKey() {
    byte[] material = new byte[32];
    new SecureRandom().nextBytes(material);
    return new SecretKeySpec(material, "AES");
  }
}
