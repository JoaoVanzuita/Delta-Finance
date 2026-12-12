package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PluggyStub.TransactionFixture;
import com.deltafinance.support.PostgresTestBase;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.stream.StreamSupport;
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

/** Regras locais determinísticas: precedência, desativação, preview/apply/revert e A/B. */
@AutoConfigureMockMvc
class CategorizationRuleIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.regras";
  private static final String BOB = "bob.regras";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String ALICE_CLIENT = "client-alice-rules";
  private static final String BOB_CLIENT = "client-bob-rules";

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
  @Autowired private com.deltafinance.connections.application.SyncJobService syncJobService;

  @Autowired
  private com.deltafinance.transactions.config.CategorizationProperties categorizationProperties;

  private AuthTestClient alice;
  private AuthTestClient bob;
  private String padariaCategory;
  private String casaCategory;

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
            "ext-padaria-1",
            "acc-alice",
            "Padaria Central",
            "-20.00",
            "2026-10-15",
            "POSTED",
            "Food and drink"));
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
    padariaCategory = createCategory("Padaria", "EXPENSE");
    casaCategory = createCategory("Casa regra", "EXPENSE");
  }

  @Test
  void regraCriadaDepoisDoImportNaoReescreveTransacaoExistenteNoSync() throws Exception {
    connect();
    String originalCategory = onlyTransaction().path("categoryName").asString();
    assertThat(onlyTransaction().path("categorySource").asString()).isEqualTo("PROVIDER");
    createRule("Padaria retroativa", "TOKEN", "padaria", padariaCategory, 500);

    sync();

    JsonNode transaction = onlyTransaction();
    assertThat(transaction.path("categorySource").asString()).isEqualTo("PROVIDER");
    assertThat(transaction.path("categoryName").asString()).isEqualTo(originalCategory);
  }

  /**
   * A oferta da F21 cria a regra a partir da descrição do lançamento, com o mesmo payload de `POST
   * /categorization-rules`. A regra só vale para a importação seguinte: o lançamento que motivou a
   * decisão não é reescrito.
   */
  @Test
  void regraCriadaAPartirDaDescricaoValeSoParaAImportacaoSeguinte() throws Exception {
    connect();
    String existingId = onlyTransaction().path("id").asString();
    String existingCategory = onlyTransaction().path("categoryName").asString();

    // Mesmo payload que a edição rápida oferece ao titular depois de corrigir a categoria.
    String ruleId =
        createRule("Regra Mercado Central", "PHRASE", "padaria central", padariaCategory, 500);

    JsonNode before = transactionById(existingId);
    assertThat(before.path("categorySource").asString()).isEqualTo("PROVIDER");
    assertThat(before.path("categoryName").asString()).isEqualTo(existingCategory);

    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "ext-rule-next-import",
            "acc-alice",
            "Padaria Central nova",
            "-12.00",
            "2026-10-20",
            "POSTED",
            "Padaria Central nova"));
    sync();

    JsonNode applied = transactionByDescription("Padaria Central nova");
    assertThat(applied.path("categorySource").asString()).isEqualTo("USER_RULE");
    assertThat(applied.path("categoryRuleId").asString()).isEqualTo(ruleId);
    assertThat(applied.path("categoryName").asString()).isEqualTo("Padaria");
  }

  /**
   * Regra equivalente é uma decisão do cliente: a oferta não aparece quando já existe regra ativa
   * para o mesmo trecho e categoria. A API mantém o comportamento atual, e a aplicação não duplica
   * histórico nem muda a classificação de um lançamento já corrigido.
   */
  @Test
  void regraEquivalenteNaoReaplicaNemDuplicaHistorico() throws Exception {
    String first = createRule("Padaria A", "PHRASE", "padaria central", padariaCategory, 500);
    connect();
    assertThat(onlyTransaction().path("categoryRuleId").asString()).isEqualTo(first);

    String second = createRule("Padaria B", "PHRASE", "padaria central", padariaCategory, 500);
    sync();

    JsonNode transaction = onlyTransaction();
    assertThat(transaction.path("categorySource").asString()).isEqualTo("USER_RULE");
    assertThat(transaction.path("categoryName").asString()).isEqualTo("Padaria");
    // A versão da regra original continua sendo a aplicada: a equivalente não reescreve o fato.
    assertThat(transaction.path("categoryRuleId").asString()).isNotEqualTo(second);

    JsonNode history =
        json(
            alice
                .get(
                    "/api/v1/transactions/"
                        + transaction.path("id").asString()
                        + "/category-history")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    // A aplicação da regra na importação não é uma mudança manual: o histórico fica sem entradas.
    assertThat(history.path("items")).isEmpty();
  }

  @Test
  void regraComDestinoOutrosNaoRemoveNaturezaDeTransferenciaImportada() throws Exception {
    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "ext-transfer-rule",
            "acc-alice",
            "Same person transfer",
            "-30.00",
            "2026-10-16",
            "POSTED",
            "Same person transfer"));
    String outros = categoryIdByName("Outros");
    createRule("Transferência para outros", "PHRASE", "same person transfer", outros, 500);

    connect();

    JsonNode transfer = transactionByDescription("Same person transfer");
    assertThat(transfer.path("categoryName").asString()).isEqualTo("Transferências internas");
    assertThat(transfer.path("categorySource").asString()).isEqualTo("PROVIDER");
  }

  @Test
  void novaRegraDepoisDoPreviewInvalidaApplySemAlterarCategoria() throws Exception {
    connect();
    String ruleId = createRule("Baixa preview", "TOKEN", "padaria", casaCategory, 100);
    JsonNode preview =
        json(
            alice
                .post("/api/v1/categorization-rules/" + ruleId + "/preview", null)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());

    createRule("Alta depois", "TOKEN", "padaria", padariaCategory, 900);

    alice
        .post(
            "/api/v1/transactions/category-batches/" + preview.path("id").asString() + "/apply",
            null)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("BATCH_STALE"));
    assertThat(onlyTransaction().path("categorySource").asString()).isEqualTo("PROVIDER");
  }

  @Test
  void regraAplicaNaImportacaoComOrigemEversao() throws Exception {
    String ruleId = createRule("Padaria", "TOKEN", "padaria", padariaCategory, 500);
    connect();
    JsonNode transaction = onlyTransaction();
    assertThat(transaction.path("categorySource").asString()).isEqualTo("USER_RULE");
    assertThat(transaction.path("categoryRuleId").asString()).isEqualTo(ruleId);
    assertThat(transaction.path("categoryRuleVersion").asInt()).isEqualTo(1);
    assertThat(transaction.path("categoryName").asString()).isEqualTo("Padaria");
  }

  @Test
  void prioridadeMaiorVenceEDesativacaoImpedeNovasAplicacoes() throws Exception {
    createRule("Baixa", "TOKEN", "padaria", casaCategory, 100);
    String high = createRule("Alta", "PHRASE", "padaria central", padariaCategory, 900);
    connect();
    assertThat(onlyTransaction().path("categoryRuleId").asString()).isEqualTo(high);

    alice.delete("/api/v1/categorization-rules/" + high).andExpect(status().isNoContent());
    for (JsonNode rule :
        json(
            alice
                .get("/api/v1/categorization-rules")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())) {
      alice
          .delete("/api/v1/categorization-rules/" + rule.path("id").asString())
          .andExpect(status().isNoContent());
    }
    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "ext-padaria-2",
            "acc-alice",
            "Padaria Central",
            "-25.00",
            "2026-10-16",
            "POSTED",
            "Food and drink"));
    sync();
    JsonNode newest = transactions().path("items").get(0);
    assertThat(newest.path("categorySource").asString()).isNotEqualTo("USER_RULE");
  }

  @Test
  void desativarRegraComCategoriaInativaFuncionaEAtivarValidaCategoria() throws Exception {
    String ruleId = createRule("Regra casa", "TOKEN", "padaria", padariaCategory, 500);
    alice.delete("/api/v1/categories/" + padariaCategory).andExpect(status().isNoContent());

    Map<String, Object> deactivate = new LinkedHashMap<>();
    deactivate.put("name", "Regra casa");
    deactivate.put("matcherKind", "TOKEN");
    deactivate.put("matcherValue", "padaria");
    deactivate.put("categoryId", padariaCategory);
    deactivate.put("priority", 500);
    deactivate.put("active", false);
    alice
        .patch("/api/v1/categorization-rules/" + ruleId, deactivate)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.active").value(false));

    deactivate.put("active", true);
    alice
        .patch("/api/v1/categorization-rules/" + ruleId, deactivate)
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("CATEGORY_INACTIVE"));
  }

  @Test
  void edicaoDePrioridadeOuCondicaoIncrementaVersaoEInvalidaPreview() throws Exception {
    connect();
    String ruleId = createRule("Regra versão", "TOKEN", "padaria", padariaCategory, 500);
    JsonNode preview =
        json(
            alice
                .post("/api/v1/categorization-rules/" + ruleId + "/preview", null)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());

    Map<String, Object> body = new LinkedHashMap<>();
    body.put("name", "Regra versão");
    body.put("matcherKind", "TOKEN");
    body.put("matcherValue", "padaria");
    body.put("categoryId", padariaCategory);
    body.put("priority", 900);
    JsonNode updated =
        json(
            alice
                .patch("/api/v1/categorization-rules/" + ruleId, body)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(updated.path("definitionVersion").asInt()).isEqualTo(2);

    alice
        .post(
            "/api/v1/transactions/category-batches/" + preview.path("id").asString() + "/apply",
            null)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("BATCH_STALE"));

    body.put("matcherValue", "mercado");
    JsonNode updatedAgain =
        json(
            alice
                .patch("/api/v1/categorization-rules/" + ruleId, body)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(updatedAgain.path("definitionVersion").asInt()).isEqualTo(3);
  }

  @Test
  void undoDeLoteRuleRestauraProvedorENaoMarcaOverride() throws Exception {
    connect();
    String transactionId = onlyTransaction().path("id").asString();
    JsonNode before = detail(transactionId);
    String ruleId = createRule("Regra undo", "MERCHANT", "padaria", padariaCategory, 500);

    JsonNode preview =
        json(
            alice
                .post("/api/v1/categorization-rules/" + ruleId + "/preview", null)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    alice
        .post(
            "/api/v1/transactions/category-batches/" + preview.path("id").asString() + "/apply",
            null)
        .andExpect(status().isOk());
    assertThat(detail(transactionId).path("categorySource").asString()).isEqualTo("USER_RULE");

    JsonNode undone =
        json(
            alice
                .post(
                    "/api/v1/transactions/category-batches/"
                        + preview.path("id").asString()
                        + "/undo",
                    null)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(undone.path("status").asString()).isEqualTo("REVERTED");
    JsonNode after = detail(transactionId);
    assertThat(after.path("categorySource").asString()).isEqualTo("PROVIDER");
    assertThat(after.path("categoryId").asString()).isEqualTo(before.path("categoryId").asString());
    assertThat(after.path("editedFields").toString()).doesNotContain("category");
  }

  @Test
  void previewAplicaEReverteSemTocarOverridePosterior() throws Exception {
    connect();
    String transactionId = onlyTransaction().path("id").asString();
    String ruleId = createRule("Regra retroativa", "MERCHANT", "padaria", padariaCategory, 500);
    JsonNode before = detail(transactionId);
    assertThat(before.path("suggestedCategoryId").asString()).isEqualTo(padariaCategory);
    assertThat(before.path("suggestionRuleId").asString()).isEqualTo(ruleId);
    assertThat(before.path("categorySource").asString()).isEqualTo("PROVIDER");

    JsonNode preview =
        json(
            alice
                .post("/api/v1/categorization-rules/" + ruleId + "/preview", null)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(preview.path("mode").asString()).isEqualTo("RULE");
    assertThat(preview.path("affectedCount").asInt()).isEqualTo(1);
    assertThat(detail(transactionId).path("categorySource").asString()).isEqualTo("PROVIDER");

    alice
        .post(
            "/api/v1/transactions/category-batches/" + preview.path("id").asString() + "/apply",
            null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.appliedCount").value(1));
    assertThat(detail(transactionId).path("categoryName").asString()).isEqualTo("Padaria");

    alice
        .patch("/api/v1/transactions/" + transactionId, Map.of("categoryId", casaCategory))
        .andExpect(status().isOk());
    alice
        .post("/api/v1/categorization-rules/" + ruleId + "/revert", null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.reverted").value(0));
    assertThat(detail(transactionId).path("categoryName").asString()).isEqualTo("Casa regra");
  }

  @Test
  void reaplicarRegraNaoDuplicaHistorico() throws Exception {
    connect();
    String transactionId = onlyTransaction().path("id").asString();
    String ruleId = createRule("Regra única", "MERCHANT", "padaria", padariaCategory, 500);
    applyRule(ruleId);
    assertThat(history(transactionId).path("items")).hasSize(1);

    JsonNode again =
        json(
            alice
                .post("/api/v1/categorization-rules/" + ruleId + "/preview", null)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(again.path("affectedCount").asInt()).isZero();
    assertThat(again.path("protectedCount").asInt()).isEqualTo(1);
    assertThat(again.path("sample").get(0).path("errorCode").asString())
        .isEqualTo("RULE_ALREADY_APPLIED");
    alice
        .post(
            "/api/v1/transactions/category-batches/" + again.path("id").asString() + "/apply", null)
        .andExpect(status().isOk());
    assertThat(history(transactionId).path("items")).hasSize(1);
  }

  @Test
  void reverterRegraRestauraRegraAnteriorEPreservaOverrideExplicito() throws Exception {
    connect();
    String transactionId = onlyTransaction().path("id").asString();
    String first = createRule("Regra baixa", "MERCHANT", "padaria", casaCategory, 400);
    applyRule(first);
    assertThat(detail(transactionId).path("categorySource").asString()).isEqualTo("USER_RULE");
    assertThat(detail(transactionId).path("categoryRuleId").asString()).isEqualTo(first);

    String second = createRule("Regra alta", "MERCHANT", "padaria", padariaCategory, 900);
    applyRule(second);
    assertThat(detail(transactionId).path("categoryRuleId").asString()).isEqualTo(second);

    alice
        .post("/api/v1/categorization-rules/" + second + "/revert", null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.reverted").value(1));
    JsonNode restored = detail(transactionId);
    assertThat(restored.path("categoryId").asString()).isEqualTo(casaCategory);
    assertThat(restored.path("categorySource").asString()).isEqualTo("USER_RULE");
    assertThat(restored.path("categoryRuleId").asString()).isEqualTo(first);

    String overrideCategory = createCategory("Override anterior", "EXPENSE");
    alice
        .patch("/api/v1/transactions/" + transactionId, Map.of("categoryId", overrideCategory))
        .andExpect(status().isOk());
    String third = createRule("Regra sobre override", "MERCHANT", "padaria", padariaCategory, 950);
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("mode", "RULE");
    body.put("categoryId", padariaCategory);
    body.put("ruleId", third);
    body.put("includeProtected", true);
    JsonNode preview =
        json(
            alice
                .post("/api/v1/transactions/category-batches/preview", body)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(preview.path("affectedCount").asInt()).isZero();
    assertThat(preview.path("protectedCount").asInt()).isEqualTo(1);
    alice
        .post(
            "/api/v1/transactions/category-batches/" + preview.path("id").asString() + "/apply",
            null)
        .andExpect(status().isOk());
    alice
        .post("/api/v1/categorization-rules/" + third + "/revert", null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.reverted").value(0));
    JsonNode overrideRestored = detail(transactionId);
    assertThat(overrideRestored.path("categoryId").asString()).isEqualTo(overrideCategory);
    assertThat(overrideRestored.path("categorySource").asString()).isEqualTo("USER_OVERRIDE");
  }

  @Test
  void criaRegraInativaSemAtivar() throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("name", "Regra inativa");
    body.put("matcherKind", "TOKEN");
    body.put("matcherValue", "padaria");
    body.put("categoryId", padariaCategory);
    body.put("priority", 500);
    body.put("active", false);
    JsonNode created =
        json(
            alice
                .post("/api/v1/categorization-rules", body)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.active").value(false))
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(created.path("active").asBoolean()).isFalse();
  }

  @Test
  void tokenExigeUmUnicoTokenNormalizado() throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("name", "Token inválido");
    body.put("matcherKind", "TOKEN");
    body.put("matcherValue", "padaria central");
    body.put("categoryId", padariaCategory);
    body.put("priority", 500);
    alice
        .post("/api/v1/categorization-rules", body)
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("RULE_INVALID_MATCHER"));

    body.put("matcherValue", "a");
    alice
        .post("/api/v1/categorization-rules", body)
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("RULE_INVALID_MATCHER"));

    body.put("matcherValue", "padaria");
    alice.post("/api/v1/categorization-rules", body).andExpect(status().isCreated());
  }

  @Test
  void limiteDeRegrasAtivasEhRespeitadoAoReativar() throws Exception {
    int previous = categorizationProperties.getMaxActiveRules();
    categorizationProperties.setMaxActiveRules(1);
    try {
      createRule("Ativa", "TOKEN", "padaria", padariaCategory, 500);
      Map<String, Object> body = new LinkedHashMap<>();
      body.put("name", "Inativa");
      body.put("matcherKind", "TOKEN");
      body.put("matcherValue", "mercado");
      body.put("categoryId", casaCategory);
      body.put("priority", 500);
      body.put("active", false);
      String inactive =
          json(alice
                  .post("/api/v1/categorization-rules", body)
                  .andExpect(status().isCreated())
                  .andReturn()
                  .getResponse()
                  .getContentAsString())
              .path("id")
              .asString();

      Map<String, Object> reactivate = new LinkedHashMap<>(body);
      reactivate.remove("active");
      reactivate.put("active", true);
      alice
          .patch("/api/v1/categorization-rules/" + inactive, reactivate)
          .andExpect(status().isConflict())
          .andExpect(jsonPath("$.code").value("RULE_TOO_MANY"));
    } finally {
      categorizationProperties.setMaxActiveRules(previous);
    }
  }

  @Test
  void flagDeCategorizacaoDesligadaBloqueiaEscritasDeRegra() throws Exception {
    String ruleId = createRule("Regra bloqueada", "TOKEN", "padaria", padariaCategory, 500);
    categorizationProperties.setEnabled(false);
    try {
      alice
          .post(
              "/api/v1/categorization-rules", Map.of("name", "Nova", "categoryId", padariaCategory))
          .andExpect(status().isServiceUnavailable());
      alice
          .patch(
              "/api/v1/categorization-rules/" + ruleId,
              Map.of("name", "Alterada", "categoryId", padariaCategory))
          .andExpect(status().isServiceUnavailable());
      alice
          .delete("/api/v1/categorization-rules/" + ruleId)
          .andExpect(status().isServiceUnavailable());
      alice
          .post("/api/v1/categorization-rules/" + ruleId + "/preview", null)
          .andExpect(status().isServiceUnavailable());
      alice
          .post("/api/v1/categorization-rules/" + ruleId + "/revert", null)
          .andExpect(status().isServiceUnavailable());
    } finally {
      categorizationProperties.setEnabled(true);
    }
  }

  @Test
  void regraSemCondicaoERecusadaEOutroUsuarioRecebe404() throws Exception {
    alice
        .post(
            "/api/v1/categorization-rules",
            Map.of("name", "Sem condição", "categoryId", padariaCategory))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("RULE_NO_CONDITION"));

    String ruleId = createRule("Privada", "TOKEN", "padaria", padariaCategory, 500);
    bob.get("/api/v1/categorization-rules/" + ruleId).andExpect(status().isNotFound());
    bob.delete("/api/v1/categorization-rules/" + ruleId).andExpect(status().isNotFound());
  }

  @Test
  void previewAplicaRegraGravaUserRuleERevertRestauraClassificacaoAnterior() throws Exception {
    connect();
    String transactionId = onlyTransaction().path("id").asString();
    JsonNode before = detail(transactionId);
    assertThat(before.path("categorySource").asString()).isEqualTo("PROVIDER");
    String ruleId = createRule("Regra retroativa", "MERCHANT", "padaria", padariaCategory, 500);

    JsonNode preview =
        json(
            alice
                .post("/api/v1/categorization-rules/" + ruleId + "/preview", null)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    alice
        .post(
            "/api/v1/transactions/category-batches/" + preview.path("id").asString() + "/apply",
            null)
        .andExpect(status().isOk());

    JsonNode applied = detail(transactionId);
    assertThat(applied.path("categorySource").asString()).isEqualTo("USER_RULE");
    assertThat(applied.path("categoryRuleId").asString()).isEqualTo(ruleId);
    assertThat(applied.path("categoryRuleName").asString()).isEqualTo("Regra retroativa");
    assertThat(applied.path("categoryRulePriority").asInt()).isEqualTo(500);
    assertThat(applied.path("categoryRuleMatcherKind").asString()).isEqualTo("MERCHANT");
    assertThat(applied.path("categoryRuleMatcherValue").asString()).isEqualTo("padaria");
    assertThat(applied.path("categoryRuleCurrentVersion").asInt()).isEqualTo(1);
    assertThat(applied.path("suggestedCategoryId").isNull()).isTrue();
    assertThat(applied.path("categoryName").asString()).isEqualTo("Padaria");

    alice
        .post("/api/v1/categorization-rules/" + ruleId + "/revert", null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.reverted").value(1));
    JsonNode reverted = detail(transactionId);
    assertThat(reverted.path("categorySource").asString()).isEqualTo("PROVIDER");
    assertThat(reverted.path("categoryId").asString())
        .isEqualTo(before.path("categoryId").asString());
    assertThat(reverted.path("categoryName").asString()).isNotEqualTo("Padaria");
  }

  @Test
  void regraComCategoriaInativaNaoAplicaNaImportacao() throws Exception {
    createRule("Regra inativa", "TOKEN", "padaria", padariaCategory, 500);
    jdbcTemplate.update(
        "update category set active = false where id = ?", UUID.fromString(padariaCategory));

    connect();
    JsonNode transaction = onlyTransaction();
    assertThat(transaction.path("categorySource").asString()).isNotEqualTo("USER_RULE");
    assertThat(transaction.path("categoryId").asString()).isNotEqualTo(padariaCategory);
  }

  @Test
  void regraNaoClassificaPagamentoDeFaturaComoDespesa() throws Exception {
    createRule("Regra fatura", "TOKEN", "fatura", padariaCategory, 900);
    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "ext-pagamento-fatura",
            "acc-alice",
            "Pagamento de fatura",
            "-120.00",
            "2026-10-20",
            "POSTED",
            "Credit card payment"));

    connect();
    JsonNode transaction =
        StreamSupport.stream(transactions().path("items").spliterator(), false)
            .filter(item -> item.path("description").asString().contains("fatura"))
            .findFirst()
            .orElseThrow();
    assertThat(transaction.path("categorySource").asString()).isNotEqualTo("USER_RULE");
    assertThat(transaction.path("categoryId").asString()).isNotEqualTo(padariaCategory);
  }

  @Test
  void criacaoDeRegraComMesmaIdempotencyKeyNaoDuplica() throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("name", "Regra idempotente");
    body.put("matcherKind", "TOKEN");
    body.put("matcherValue", "padaria");
    body.put("categoryId", padariaCategory);
    body.put("priority", 500);

    JsonNode first =
        json(
            alice
                .postWithHeader(
                    "/api/v1/categorization-rules", body, "Idempotency-Key", "rule-key-0001")
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString());
    JsonNode second =
        json(
            alice
                .postWithHeader(
                    "/api/v1/categorization-rules", body, "Idempotency-Key", "rule-key-0001")
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(second.path("id").asString()).isEqualTo(first.path("id").asString());
    assertThat(
            json(alice
                    .get("/api/v1/categorization-rules")
                    .andExpect(status().isOk())
                    .andReturn()
                    .getResponse()
                    .getContentAsString())
                .size())
        .isEqualTo(1);
  }

  @Test
  void previaDeRegraNuncaIncluiOverrideMesmoComIncludeProtected() throws Exception {
    String ruleId =
        createRule("Regra protege override", "PHRASE", "padaria central", casaCategory, 500);
    connect();
    sync();
    String transactionId = onlyTransaction().path("id").asString();
    alice
        .patch("/api/v1/transactions/" + transactionId, Map.of("categoryId", padariaCategory))
        .andExpect(status().isOk());

    Map<String, Object> body = new LinkedHashMap<>();
    body.put("mode", "RULE");
    body.put("categoryId", casaCategory);
    body.put("ruleId", ruleId);
    body.put("includeProtected", true);
    JsonNode preview =
        json(
            alice
                .post("/api/v1/transactions/category-batches/preview", body)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(preview.path("affectedCount").asInt()).isZero();
    assertThat(preview.path("protectedCount").asInt()).isEqualTo(1);
    assertThat(preview.path("sample").get(0).path("result").asString())
        .isEqualTo("IGNORED_PROTECTED");

    JsonNode applied =
        json(
            alice
                .post(
                    "/api/v1/transactions/category-batches/"
                        + preview.path("id").asString()
                        + "/apply",
                    null)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(applied.path("appliedCount").asInt()).isZero();
    JsonNode detail = detail(transactionId);
    assertThat(detail.path("categoryId").asString()).isEqualTo(padariaCategory);
    assertThat(detail.path("categorySource").asString()).isEqualTo("USER_OVERRIDE");
  }

  @Test
  void previewDeRegraMostraConflitoEPreservaRegraVencedora() throws Exception {
    String targetRule = createRule("Regra baixa", "MERCHANT", "padaria", padariaCategory, 100);
    createRule("Regra alta", "MERCHANT", "padaria", casaCategory, 900);
    connect();

    JsonNode preview =
        json(
            alice
                .post("/api/v1/categorization-rules/" + targetRule + "/preview", null)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(preview.path("affectedCount").asInt()).isZero();
    assertThat(preview.path("protectedCount").asInt()).isEqualTo(1);
    JsonNode conflicts = preview.path("conflicts");
    assertThat(conflicts).hasSize(2);
    JsonNode low = null;
    JsonNode high = null;
    for (JsonNode conflict : conflicts) {
      if ("Regra baixa".equals(conflict.path("ruleName").asString())) {
        low = conflict;
      }
      if ("Regra alta".equals(conflict.path("ruleName").asString())) {
        high = conflict;
      }
    }
    assertThat(low).isNotNull();
    assertThat(low.path("winner").asBoolean()).isFalse();
    assertThat(low.path("winnerCount").asInt()).isZero();
    assertThat(high).isNotNull();
    assertThat(high.path("winner").asBoolean()).isTrue();
    assertThat(high.path("winnerCount").asInt()).isEqualTo(1);
    assertThat(high.path("specificity").asInt()).isEqualTo(1);
    assertThat(high.path("winnerReason").asString()).contains("prioridade");
  }

  private void connect() throws Exception {
    alice
        .post("/api/v1/connections", Map.of("itemId", "item-alice"))
        .andExpect(status().isCreated());
  }

  private void sync() throws Exception {
    String connectionId =
        json(alice
                .get("/api/v1/connections")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("items")
            .get(0)
            .path("id")
            .asString();
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "rules");
  }

  private JsonNode onlyTransaction() throws Exception {
    return transactions().path("items").get(0);
  }

  private JsonNode transactionById(String id) throws Exception {
    for (JsonNode item : transactions().path("items")) {
      if (id.equals(item.path("id").asString())) {
        return item;
      }
    }
    throw new AssertionError("Transação não encontrada: " + id);
  }

  private JsonNode transactionByDescription(String description) throws Exception {
    for (JsonNode item : transactions().path("items")) {
      if (description.equals(item.path("description").asString())) {
        return item;
      }
    }
    throw new AssertionError("Transação não encontrada: " + description);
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
    throw new AssertionError("Categoria não encontrada: " + name);
  }

  private JsonNode transactions() throws Exception {
    return json(
        alice
            .get("/api/v1/transactions")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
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

  private void applyRule(String ruleId) throws Exception {
    JsonNode preview =
        json(
            alice
                .post("/api/v1/categorization-rules/" + ruleId + "/preview", null)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    alice
        .post(
            "/api/v1/transactions/category-batches/" + preview.path("id").asString() + "/apply",
            null)
        .andExpect(status().isOk());
  }

  private String createRule(
      String name, String matcherKind, String matcherValue, String categoryId, int priority)
      throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("name", name);
    body.put("matcherKind", matcherKind);
    body.put("matcherValue", matcherValue);
    body.put("categoryId", categoryId);
    body.put("priority", priority);
    return json(alice
            .post("/api/v1/categorization-rules", body)
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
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

  private JsonNode json(String content) {
    return jsonMapper.readTree(content);
  }
}
