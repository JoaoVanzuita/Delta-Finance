package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PluggyStub.TransactionFixture;
import com.deltafinance.support.PostgresTestBase;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Exportação portátil (T139).
 *
 * <p>Prova que o ZIP contém os dados ativos apenas do titular, em JSON Lines e CSV, sem segredos,
 * credenciais, hashes ou dados de outro usuário, e que a auditoria da exportação é sanitizada.
 */
@AutoConfigureMockMvc
class ExportIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.export";
  private static final String BOB = "bob.export";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String ALICE_CLIENT = "client-alice-export";
  private static final String BOB_CLIENT = "client-bob-export";
  private static final String ALICE_SECRET = "secret-alice-export";
  private static final Set<String> DATASETS =
      Set.of(
          "profile",
          "accounts",
          "reserved_balances",
          "card_profiles",
          "manual_asset_liabilities",
          "wealth_snapshots",
          "wealth_snapshot_items",
          "financial_goals",
          "goal_allocations",
          "goal_progress_snapshots",
          "categories",
          "tags",
          "transaction_tags",
          "monthly_budgets",
          "transactions",
          "invoices",
          "invoice_items",
          "invoice_payments",
          "provider_bills",
          "provider_bill_payments",
          "provider_investments",
          "provider_investment_transactions",
          "provider_investment_syncs",
          "investment_incomes",
          "investment_preferences",
          "invoice_item_corrections",
          "transaction_corrections",
          "internal_matches",
          "integrations",
          "connections",
          "connection_product_status",
          "connection_deletion_metadata",
          "recurring_preferences",
          "recurring_rules",
          "recurring_occurrences",
          "recurring_matches",
          "recurring_history",
          "sync_runs",
          "sync_jobs",
          "audit_events");

  @DynamicPropertySource
  static void pluggyProperties(DynamicPropertyRegistry registry) {
    registry.add("delta.pluggy.base-url", PLUGGY::baseUrl);
  }

  @AfterAll
  static void stopStub() {
    PLUGGY.stop();
  }

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;
  @Autowired private PluggyRateLimiter rateLimiter;

  private AuthTestClient alice;
  private AuthTestClient bob;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(ALICE_CLIENT, ALICE_SECRET);
    PLUGGY.registerClient(BOB_CLIENT, "secret-bob-export");
    PLUGGY.addItem("item-alice-export", "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        "item-alice-export",
        new AccountFixture(
            "acc-alice-export", "BANK", "CHECKING_ACCOUNT", "Conta Alfa", "1000.00", null));
    PLUGGY.addTransaction(
        "acc-alice-export",
        new TransactionFixture(
            "tx-alice-export",
            "acc-alice-export",
            "Mercado Alice",
            "-100.00",
            "2026-10-05",
            "POSTED",
            "Mercado"));
    PLUGGY.addItem("item-bob-export", "Banco Beta", "UPDATED");
    PLUGGY.addAccount(
        "item-bob-export",
        new AccountFixture(
            "acc-bob-export", "BANK", "CHECKING_ACCOUNT", "Conta Beta", "500.00", null));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", ALICE_CLIENT, "clientSecret", ALICE_SECRET))
        .andExpect(status().isOk());
    String connectionId =
        json(alice
                .post("/api/v1/connections", Map.of("itemId", "item-alice-export"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    alice
        .put(
            "/api/v1/accounts/" + importedAccountId() + "/display-name",
            Map.of("displayName", "Conta Exportada"))
        .andExpect(status().isOk());
    alice
        .put(
            "/api/v1/connections/" + connectionId + "/display-name",
            Map.of("displayName", "Conexão Exportada"))
        .andExpect(status().isOk());

    createManualAccount(alice, "Carteira Alice", "100.00");
    createManualTransaction(alice, "Salário Alice", "2026-10-02");
    createManualWealthItem(alice, "Apartamento Alice");
    createGoal(alice, "Meta Alice");
    createBudget(alice, "125.00");
    createManualAccount(bob, "Carteira Bob", "50.00");
    createManualTransaction(bob, "Salário Bob", "2026-10-02");
    createManualWealthItem(bob, "Apartamento Bob");
    createGoal(bob, "Meta Bob");
    createBudget(bob, "225.00");
  }

  @Test
  void exportaMetadadosHistoricosDeExclusaoSemFingerprint() throws Exception {
    PLUGGY.addItem("item-alice-extra", "Banco Extra", "UPDATED");
    PLUGGY.addAccount(
        "item-alice-extra",
        new AccountFixture(
            "acc-alice-extra", "BANK", "CHECKING_ACCOUNT", "Conta Extra", "10.00", null));
    PLUGGY.addTransaction(
        "acc-alice-extra",
        new TransactionFixture(
            "tx-alice-extra",
            "acc-alice-extra",
            "Compra Extra",
            "-5.00",
            "2026-10-06",
            "POSTED",
            "Mercado"));

    String connectionId =
        json(alice
                .post("/api/v1/connections", Map.of("itemId", "item-alice-extra"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    UUID transactionId =
        jdbcTemplate.queryForObject(
            """
            select t.id from transaction t
              join financial_account a on a.id = t.account_id and a.user_id = t.user_id
             where t.user_id = ? and a.connection_id = ?
             limit 1
            """,
            UUID.class,
            aliceId(),
            UUID.fromString(connectionId));
    String categoryId =
        json(alice
                .post("/api/v1/categories", Map.of("name", "Mercado Histórico", "kind", "EXPENSE"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    alice
        .patch(
            "/api/v1/transactions/" + transactionId,
            Map.of(
                "notes",
                "Nota preservada na exportação",
                "categoryId",
                categoryId,
                "excludedFromAnalysis",
                true))
        .andExpect(status().isOk());
    alice
        .delete("/api/v1/connections/" + connectionId + "?deleteHistory=true")
        .andExpect(status().isNoContent());

    alice
        .put(
            "/api/v1/investments/preferences",
            Map.of("referenceLabel", "Cofrinho Alice", "referenceMonthlyRate", "0.80"))
        .andExpect(status().isOk());
    bob.put(
            "/api/v1/investments/preferences",
            Map.of("referenceLabel", "Cofrinho Bob", "referenceMonthlyRate", "0.50"))
        .andExpect(status().isOk());

    MvcResult result = alice.get("/api/v1/me/export").andExpect(status().isOk()).andReturn();
    if (result.getRequest().isAsyncStarted()) {
      result = mockMvc.perform(asyncDispatch(result)).andExpect(status().isOk()).andReturn();
    }
    Map<String, String> files = unzip(result.getResponse().getContentAsByteArray());

    assertThat(files.get("connection_deletion_metadata.jsonl"))
        .contains("Nota preservada na exportação", "Mercado Histórico")
        .doesNotContain("fingerprint")
        .doesNotContain(transactionId.toString());
    assertThat(files.get("connection_deletion_metadata.csv")).isNotBlank();
  }

  @Test
  void encerramentoRemoveLimitesEVinculosDoTitularSemTocarEmB() throws Exception {
    UUID aliceId =
        jdbcTemplate.queryForObject(
            "select id from app_user where username_normalized = ?", UUID.class, ALICE);
    UUID bobId =
        jdbcTemplate.queryForObject(
            "select id from app_user where username_normalized = ?", UUID.class, BOB);
    assertThat(count("monthly_budget_limit", aliceId)).isEqualTo(1);
    assertThat(count("monthly_budget_creation_intent", aliceId)).isEqualTo(1);
    String tagId =
        json(alice
                .post("/api/v1/tags", Map.of("name", "café"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    assertThat(count("tag", aliceId)).isEqualTo(1);
    assertThat(count("tag", bobId)).isZero();

    alice
        .post("/api/v1/me/delete", Map.of("password", PASSWORD, "confirmation", "EXCLUIR"))
        .andExpect(status().isAccepted());

    assertThat(count("monthly_budget_limit", aliceId)).isZero();
    assertThat(count("monthly_budget_creation_intent", aliceId)).isZero();
    assertThat(count("tag", aliceId)).isZero();
    assertThat(count("transaction_tag", aliceId)).isZero();
    assertThat(count("monthly_budget_limit", bobId)).isEqualTo(1);
    assertThat(count("monthly_budget_creation_intent", bobId)).isEqualTo(1);
  }

  private int count(String table, UUID userId) {
    Integer value =
        jdbcTemplate.queryForObject(
            "select count(*) from " + table + " where user_id = ?", Integer.class, userId);
    return value == null ? 0 : value;
  }

  @Test
  void exportaSomenteDadosDoTitularComJsonlCsvESemSegredos() throws Exception {
    String coffee =
        json(alice
                .post("/api/v1/tags", Map.of("name", "café", "color", "#FF8800"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    String archived =
        json(alice
                .post("/api/v1/tags", Map.of("name", "trabalho"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    UUID taggedTransaction =
        jdbcTemplate.queryForObject(
            "select t.id from transaction t join app_user u on u.id = t.user_id"
                + " where u.username_normalized = ? limit 1",
            UUID.class,
            ALICE);
    alice
        .put(
            "/api/v1/transactions/" + taggedTransaction + "/tags",
            Map.of("tagIds", List.of(coffee, archived)))
        .andExpect(status().isOk());
    // Arquivar depois de vincular preserva a associação e exporta a tag arquivada.
    alice.patch("/api/v1/tags/" + archived, Map.of("archived", true)).andExpect(status().isOk());

    alice
        .put(
            "/api/v1/investments/preferences",
            Map.of("referenceLabel", "Cofrinho Alice", "referenceMonthlyRate", "0.80"))
        .andExpect(status().isOk());
    bob.put(
            "/api/v1/investments/preferences",
            Map.of("referenceLabel", "Cofrinho Bob", "referenceMonthlyRate", "0.50"))
        .andExpect(status().isOk());

    MvcResult result = alice.get("/api/v1/me/export").andExpect(status().isOk()).andReturn();
    if (result.getRequest().isAsyncStarted()) {
      result = mockMvc.perform(asyncDispatch(result)).andExpect(status().isOk()).andReturn();
    }
    byte[] zip = result.getResponse().getContentAsByteArray();
    Map<String, String> files = unzip(zip);

    Set<String> expectedFiles = new TreeSet<>();
    expectedFiles.add("manifest.json");
    for (String dataset : DATASETS) {
      expectedFiles.add(dataset + ".jsonl");
      expectedFiles.add(dataset + ".csv");
    }
    assertThat(files.keySet()).containsExactlyInAnyOrderElementsOf(expectedFiles);
    assertThat(files)
        .doesNotContainKeys(
            "webhook_subscriptions.jsonl",
            "webhook_subscriptions.csv",
            "webhook_events.jsonl",
            "webhook_events.csv");

    JsonNode manifest = json(files.get("manifest.json"));
    assertThat(manifest.path("format").asString()).isEqualTo("delta-finance-export");
    assertThat(manifest.path("version").asInt()).isEqualTo(1);
    assertThat(manifest.path("timezone").asString()).isEqualTo("America/Sao_Paulo");
    assertThat(manifest.path("currency").asString()).isEqualTo("BRL");
    assertThat(manifest.path("files").properties()).hasSize(DATASETS.size() * 2);

    int recordCount = 0;
    for (Map.Entry<String, JsonNode> entry : manifest.path("files").properties()) {
      String name = entry.getKey();
      int declared = entry.getValue().asInt();
      int expectedLines = name.endsWith(".csv") ? declared + 1 : declared;
      assertThat(lineCount(files.get(name))).as("contagem de %s", name).isEqualTo(expectedLines);
      if (name.endsWith(".jsonl")) {
        recordCount += declared;
      }
    }
    assertThat(manifest.path("recordCount").asInt()).isEqualTo(recordCount);
    assertThat(manifest.path("files").path("accounts.jsonl").asInt()).isGreaterThanOrEqualTo(2);
    assertThat(manifest.path("files").path("transactions.jsonl").asInt()).isGreaterThanOrEqualTo(2);
    assertThat(manifest.path("files").path("manual_asset_liabilities.jsonl").asInt()).isEqualTo(1);
    assertThat(manifest.path("files").path("financial_goals.jsonl").asInt()).isEqualTo(1);
    assertThat(manifest.path("files").path("goal_allocations.jsonl").asInt()).isEqualTo(1);
    assertThat(manifest.path("files").path("goal_progress_snapshots.jsonl").asInt())
        .isGreaterThanOrEqualTo(1);

    assertThat(files.get("tags.jsonl")).contains("café", "trabalho", "#FF8800").doesNotContain(BOB);
    assertThat(files.get("transaction_tags.jsonl"))
        .contains(coffee, archived, taggedTransaction.toString());
    assertThat(files.get("profile.jsonl")).contains(ALICE).doesNotContain(BOB);
    assertThat(files.get("accounts.jsonl"))
        .contains("Carteira Alice", "Conta Alfa", "Conta Exportada")
        .contains(
            "\"alias\":\"Conta Alfa\"",
            "\"providerName\":\"Conta Alfa\"",
            "\"displayName\":\"Conta Exportada\"")
        .doesNotContain("Carteira Bob", "Conta Beta");
    assertThat(files.get("connections.jsonl"))
        .contains("\"institutionName\":\"Banco Alfa\"", "\"displayName\":\"Conexão Exportada\"");
    assertThat(files.get("transactions.jsonl"))
        .contains("Salário Alice", "Mercado Alice", "\"excludedFromAnalysis\":")
        .doesNotContain("Salário Bob");
    assertThat(files.get("manual_asset_liabilities.jsonl"))
        .contains("Apartamento Alice")
        .doesNotContain("Apartamento Bob");
    assertThat(files.get("financial_goals.jsonl"))
        .contains("Meta Alice", "Observação de Meta Alice")
        .doesNotContain("Meta Bob");
    assertThat(files.get("goal_allocations.jsonl")).isNotBlank();
    assertThat(files.get("goal_progress_snapshots.jsonl")).isNotBlank();
    assertThat(files.get("investment_preferences.jsonl"))
        .contains("Cofrinho Alice", "0.800000")
        .doesNotContain("Cofrinho Bob", "0.500000");
    assertThat(files.get("financial_goals.jsonl"))
        .doesNotContain("initialValue", "DEBT_REDUCTION", "MANUAL_LIABILITY");

    assertThat(files.get("accounts.csv"))
        .contains("Carteira Alice", "providerName", "displayName", "Conta Exportada")
        .doesNotContain("Carteira Bob");
    assertThat(files.get("connections.csv"))
        .contains("institutionName", "displayName", "Conexão Exportada");
    assertThat(files.get("connection_product_status.jsonl")).isNotBlank();
    assertThat(files.get("transactions.csv"))
        .contains("Salário Alice", "excludedFromAnalysis")
        .doesNotContain("Salário Bob");
    assertThat(files.get("monthly_budgets.jsonl")).contains("125.00").doesNotContain("225.00");
    assertThat(files.get("monthly_budgets.csv")).contains("125.00").doesNotContain("225.00");

    assertThat(files.get("integrations.jsonl")).contains("MEU_PLUGGY");
    String all = String.join("\n", files.values());
    assertThat(all)
        .doesNotContain(ALICE_SECRET)
        .doesNotContain(ALICE_CLIENT)
        .doesNotContainIgnoringCase("clientSecret")
        .doesNotContainIgnoringCase("client_secret")
        .doesNotContainIgnoringCase("apiKey")
        .doesNotContainIgnoringCase("password_hash")
        .doesNotContain("Salário Bob", "Apartamento Bob", "Meta Bob");

    String metadata =
        jdbcTemplate.queryForObject(
            "select metadata::text from audit_event where event_type = 'EXPORT_REQUESTED'",
            String.class);
    assertThat(metadata).contains("zip").doesNotContain(ALICE_SECRET, "Carteira", "Salário");
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from audit_event where event_type = 'EXPORT_REQUESTED'",
                Integer.class))
        .isEqualTo(1);
  }

  private void createBudget(AuthTestClient client, String amount) throws Exception {
    client
        .putWithHeader(
            "/api/v1/budgets/months/2026-10/limits/general",
            Map.of("limit", amount, "currency", "BRL"),
            "Budget-Precondition",
            "create/" + UUID.randomUUID())
        .andExpect(status().isOk());
  }

  private void createManualWealthItem(AuthTestClient client, String description) throws Exception {
    client
        .post(
            "/api/v1/wealth/manual-items",
            Map.of(
                "kind", "ASSET",
                "type", "IMOVEL",
                "description", description,
                "referenceValue", "100000.00",
                "referenceDate", "2026-10-01"))
        .andExpect(status().isCreated());
  }

  private void createGoal(AuthTestClient client, String name) throws Exception {
    Map<String, Object> allocation = new LinkedHashMap<>();
    allocation.put("sourceType", "MANUAL");
    allocation.put("allocationMode", "FIXED_AMOUNT");
    allocation.put("allocatedAmount", "100.00");

    Map<String, Object> body = new LinkedHashMap<>();
    body.put("name", name);
    body.put("notes", "Observação de " + name);
    body.put("type", "TRAVEL");
    body.put("targetAmount", "1000.00");
    body.put("progressRule", "ALLOCATIONS");
    body.put("allocations", List.of(allocation));
    client.post("/api/v1/goals", body).andExpect(status().isCreated());
  }

  private String importedAccountId() throws Exception {
    for (JsonNode account :
        json(alice
                .get("/api/v1/accounts")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("items")) {
      if ("IMPORTED".equals(account.path("origin").asString())) {
        return account.path("id").asString();
      }
    }
    throw new AssertionError("Conta importada não encontrada no setup do export");
  }

  private void createManualAccount(AuthTestClient client, String alias, String balance)
      throws Exception {
    client
        .post(
            "/api/v1/accounts",
            Map.of(
                "type",
                "CASH",
                "alias",
                alias,
                "referenceBalance",
                balance,
                "referenceDate",
                Instant.parse("2026-10-01T12:00:00Z").toString()))
        .andExpect(status().isCreated());
  }

  private void createManualTransaction(AuthTestClient client, String description, String postedOn)
      throws Exception {
    String accountId =
        json(client
                .get("/api/v1/accounts")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("items")
            .get(0)
            .path("id")
            .asString();
    Map<String, Object> request = new LinkedHashMap<>();
    request.put("accountId", accountId);
    request.put("type", "CREDIT");
    request.put("postedOn", postedOn);
    request.put("amount", "500.00");
    request.put("description", description);
    client.post("/api/v1/transactions", request).andExpect(status().isCreated());
  }

  private static int lineCount(String content) {
    if (content == null || content.isBlank()) {
      return 0;
    }
    return (int) content.lines().count();
  }

  private Map<String, String> unzip(byte[] zip) throws Exception {
    Map<String, String> files = new HashMap<>();
    try (ZipInputStream input = new ZipInputStream(new ByteArrayInputStream(zip))) {
      ZipEntry entry;
      while ((entry = input.getNextEntry()) != null) {
        files.put(entry.getName(), new String(input.readAllBytes(), StandardCharsets.UTF_8));
        input.closeEntry();
      }
    }
    return files;
  }

  private java.util.UUID aliceId() {
    return jdbcTemplate.queryForObject(
        "select id from app_user where username_normalized = ?", java.util.UUID.class, ALICE);
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}
