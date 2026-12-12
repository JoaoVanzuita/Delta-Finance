package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.connections.application.SyncJobService;
import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PluggyStub.TransactionFixture;
import com.deltafinance.support.PostgresTestBase;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Proveniência de categoria, clear category, reimportação, natureza e histórico (F04/US2). */
@AutoConfigureMockMvc
class TransactionCategoryProvenanceIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.proveniencia";
  private static final String BOB = "bob.proveniencia";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String ALICE_CLIENT = "client-alice-prov";
  private static final String BOB_CLIENT = "client-bob-prov";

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
  @Autowired private SyncJobService syncJobService;
  @Autowired private PluggyRateLimiter rateLimiter;

  private AuthTestClient alice;
  private AuthTestClient bob;
  private String connectionId;
  private String providerTransactionId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(ALICE_CLIENT, "secret-alice");
    PLUGGY.registerClient(BOB_CLIENT, "secret-bob");
    PLUGGY.addItem("item-alice", "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        "item-alice",
        new AccountFixture("acc-alice", "BANK", "CHECKING_ACCOUNT", "Conta Alfa", "1000.00", null));
    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "ext-transaction-1234",
            "acc-alice",
            "Mercado Central",
            "-100.00",
            "2026-10-20",
            "POSTED",
            "Food and drink"));
    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "ext-sem-categoria-5678",
            "acc-alice",
            "Loja sem categoria",
            "-40.00",
            "2026-10-19",
            "POSTED",
            null));
    PLUGGY.addItem("item-bob", "Banco Beta", "UPDATED");
    PLUGGY.addAccount(
        "item-bob",
        new AccountFixture("acc-bob", "BANK", "CHECKING_ACCOUNT", "Conta Beta", "500.00", null));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", ALICE_CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
    bob.put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", BOB_CLIENT, "clientSecret", "secret-bob"))
        .andExpect(status().isOk());
    connectionId =
        json(alice
                .post("/api/v1/connections", Map.of("itemId", "item-alice"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    providerTransactionId = transactionIdByDescription("Mercado Central");
  }

  @Test
  void importacaoRegistraProviderEDefaultSemInventarOrigem() throws Exception {
    JsonNode provider = detail(providerTransactionId);
    assertThat(provider.path("categorySource").asString()).isEqualTo("PROVIDER");
    assertThat(provider.path("providerCategory").asString()).isEqualTo("Food and drink");
    assertThat(provider.path("categoryRuleId").isNull()).isTrue();

    String semCategoria = transactionIdByDescription("Loja sem categoria");
    JsonNode fallback = detail(semCategoria);
    assertThat(fallback.path("categorySource").asString()).isEqualTo("DEFAULT_TAXONOMY");
    assertThat(fallback.path("categoryName").asString()).isEqualTo("Outros");

    // ID externo mascarado: no máximo os últimos quatro caracteres, nunca o valor integral.
    assertThat(provider.path("externalIdMasked").asString()).isEqualTo("1234").hasSize(4);
    assertThat(provider.path("externalIdMasked").asString()).doesNotContain("ext-transaction");
  }

  @Test
  void clearCategorySobreviveAReimportacaoEExigeOverrideExplicito() throws Exception {
    alice
        .patch("/api/v1/transactions/" + providerTransactionId, Map.of("clearCategory", true))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.categoryId").doesNotExist())
        .andExpect(jsonPath("$.categorySource").value("USER_OVERRIDE"))
        .andExpect(jsonPath("$.providerCategory").value("Food and drink"));

    JsonNode history = history(providerTransactionId);
    assertThat(history.path("items")).hasSize(1);
    assertThat(history.path("items").get(0).path("newCategoryId").isNull()).isTrue();
    assertThat(history.path("items").get(0).path("origin").asString()).isEqualTo("USER_OVERRIDE");

    PLUGGY.setTransactions(
        "acc-alice",
        List.of(
            new TransactionFixture(
                "ext-transaction-1234",
                "acc-alice",
                "Mercado Central",
                "-100.00",
                "2026-10-20",
                "POSTED",
                "Food and drink")));
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "prov");

    JsonNode after = detail(providerTransactionId);
    assertThat(after.path("categoryId").isNull()).isTrue();
    assertThat(after.path("categorySource").asString()).isEqualTo("USER_OVERRIDE");
    assertThat(after.path("editedFields").toString()).contains("category");
  }

  @Test
  void correcaoManualGravaOverrideEHistoricoReversivel() throws Exception {
    String categoryId = createCategory("Casa");
    alice
        .patch("/api/v1/transactions/" + providerTransactionId, Map.of("categoryId", categoryId))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.categorySource").value("USER_OVERRIDE"))
        .andExpect(jsonPath("$.categoryName").value("Casa"));

    JsonNode history = history(providerTransactionId);
    assertThat(history.path("items")).hasSize(1);
    assertThat(history.path("items").get(0).path("categorySourceBefore").asString())
        .isEqualTo("PROVIDER");
    assertThat(history.path("items").get(0).path("categorySourceAfter").asString())
        .isEqualTo("USER_OVERRIDE");

    // Reverter cria uma nova correção, preservando a anterior.
    alice
        .patch("/api/v1/transactions/" + providerTransactionId, Map.of("clearCategory", true))
        .andExpect(status().isOk());
    assertThat(history(providerTransactionId).path("items")).hasSize(2);
  }

  @Test
  void categoriaInativaENaturezaIncompativelSaoRecusadas() throws Exception {
    String categoria = createCategory("Temporária");
    alice
        .patch("/api/v1/transactions/" + providerTransactionId, Map.of("categoryId", categoria))
        .andExpect(status().isOk());
    String outros = categoryIdByName("Outros");
    alice
        .delete("/api/v1/categories/" + categoria + "?reassignTo=" + outros)
        .andExpect(status().isNoContent());
    JsonNode reassigned = detail(providerTransactionId);
    assertThat(reassigned.path("categorySource").asString()).isEqualTo("USER_OVERRIDE");
    assertThat(reassigned.path("providerCategory").asString()).isEqualTo("Food and drink");

    String cash = createAccount("CASH", "Carteira");
    String bank = createAccount("BANK", "Conta Casa");
    String salary = categoryIdByName("Salário");
    alice
        .post(
            "/api/v1/transactions",
            Map.of(
                "accountId", cash,
                "type", "TRANSFER",
                "amount", "10.00",
                "description", "Transferência interna",
                "postedOn", "2026-10-20",
                "transferAccountId", bank,
                "categoryId", salary))
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("CATEGORY_NATURE_CONFLICT"));
  }

  @Test
  void mudancaDeKindOuReassociacaoNaoTransformaTransferenciaEmReceita() throws Exception {
    String transferCategory = createCategory("Transferência custom", "TRANSFER");
    String bank = createAccount("BANK", "Conta Casa");
    String cash = createAccount("CASH", "Carteira");
    String transferId =
        json(alice
                .post(
                    "/api/v1/transactions",
                    Map.of(
                        "accountId",
                        cash,
                        "type",
                        "TRANSFER",
                        "amount",
                        "10.00",
                        "description",
                        "Transferência interna",
                        "postedOn",
                        "2026-10-20",
                        "transferAccountId",
                        bank,
                        "categoryId",
                        transferCategory))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    String salary = categoryIdByName("Salário");

    alice
        .patch(
            "/api/v1/categories/" + transferCategory,
            Map.of("name", "Transferência custom", "kind", "INCOME"))
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("CATEGORY_NATURE_CONFLICT"));

    alice
        .delete("/api/v1/categories/" + transferCategory + "?reassignTo=" + salary)
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("CATEGORY_NATURE_CONFLICT"));

    assertThat(detail(transferId).path("categoryId").asString()).isEqualTo(transferCategory);
  }

  @Test
  void transferenciaImportadaNaoPerdeNaturezaComClearOtherOuDesativacao() throws Exception {
    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "ext-transfer-prov",
            "acc-alice",
            "Same person transfer",
            "-55.00",
            "2026-10-21",
            "POSTED",
            "Same person transfer"));
    sync();

    String transferId = transactionIdByDescription("Same person transfer");
    JsonNode transfer = detail(transferId);
    assertThat(transfer.path("categoryName").asString()).isEqualTo("Transferências internas");
    String outros = categoryIdByName("Outros");
    String expense = createCategory("Despesa indevida");

    alice
        .patch("/api/v1/transactions/" + transferId, Map.of("clearCategory", true))
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("CATEGORY_NATURE_CONFLICT"));
    alice
        .patch("/api/v1/transactions/" + transferId, Map.of("categoryId", outros))
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("CATEGORY_NATURE_CONFLICT"));
    alice
        .patch("/api/v1/transactions/" + transferId, Map.of("categoryId", expense))
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("CATEGORY_NATURE_CONFLICT"));
    assertThat(detail(transferId).path("categoryName").asString())
        .isEqualTo("Transferências internas");

    JsonNode preview =
        json(
            alice
                .post(
                    "/api/v1/transactions/category-batches/preview",
                    Map.of(
                        "mode",
                        "SELECTION",
                        "categoryId",
                        outros,
                        "transactionIds",
                        List.of(transferId)))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(preview.path("protectedCount").asInt()).isEqualTo(1);
    assertThat(preview.path("affectedCount").asInt()).isZero();
    assertThat(preview.path("sample").get(0).path("errorCode").asString())
        .isEqualTo("CATEGORY_NATURE_CONFLICT");

    String customTransfer = createCategory("Transferência importada", "TRANSFER");
    alice
        .patch("/api/v1/transactions/" + transferId, Map.of("categoryId", customTransfer))
        .andExpect(status().isOk());
    alice
        .delete("/api/v1/categories/" + customTransfer)
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("CATEGORY_NATURE_CONFLICT"));
    assertThat(detail(transferId).path("categoryId").asString()).isEqualTo(customTransfer);
  }

  @Test
  void detalheEHistoricoDeOutroUsuarioRetornam404() throws Exception {
    bob.get("/api/v1/transactions/" + providerTransactionId).andExpect(status().isNotFound());
    bob.get("/api/v1/transactions/" + providerTransactionId + "/category-history")
        .andExpect(status().isNotFound());
  }

  @Test
  void legadoSemOrigemNaoEhInventado() throws Exception {
    jdbcTemplate.update(
        "update transaction set category_source = null where id = ?",
        java.util.UUID.fromString(providerTransactionId));
    JsonNode legacy = detail(providerTransactionId);
    assertThat(legacy.path("categorySource").isNull()).isTrue();
    assertThat(legacy.path("categoryName").asString()).isNotBlank();
  }

  private void sync() throws Exception {
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "provenance");
  }

  private JsonNode detail(String id) throws Exception {
    return json(
        alice
            .get("/api/v1/transactions/" + id)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode history(String id) throws Exception {
    return json(
        alice
            .get("/api/v1/transactions/" + id + "/category-history")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private String transactionIdByDescription(String description) throws Exception {
    for (JsonNode item :
        json(alice
                .get("/api/v1/transactions")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("items")) {
      if (description.equals(item.path("description").asString())) {
        return item.path("id").asString();
      }
    }
    throw new IllegalStateException("transação não encontrada: " + description);
  }

  private String createCategory(String name) throws Exception {
    return createCategory(name, "EXPENSE");
  }

  private String createCategory(String name, String kind) throws Exception {
    return json(alice
            .post("/api/v1/categories", Map.of("name", name, "kind", kind))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private String categoryIdByName(String name) throws Exception {
    for (JsonNode item :
        json(alice
                .get("/api/v1/categories")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("items")) {
      if (name.equals(item.path("name").asString())) {
        return item.path("id").asString();
      }
    }
    throw new IllegalStateException("categoria não encontrada: " + name);
  }

  private String createAccount(String type, String alias) throws Exception {
    String body =
        alice
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", type,
                    "alias", alias,
                    "referenceBalance", "1000.00",
                    "referenceDate", "2026-10-01T12:00:00Z",
                    "currency", "BRL"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return json(body).path("id").asString();
  }

  private JsonNode json(String content) {
    return jsonMapper.readTree(content);
  }
}
