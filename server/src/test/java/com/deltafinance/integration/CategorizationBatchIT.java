package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PostgresTestBase;
import com.deltafinance.transactions.config.CategorizationProperties;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Lotes: preview exato, apply por item, stale, protegidos, undo e multi-moeda. */
@AutoConfigureMockMvc
class CategorizationBatchIT extends PostgresTestBase {

  private static final String ALICE = "alice.lote";
  private static final String BOB = "bob.lote";
  private static final String PASSWORD = "cavalo correto bateria grampo";

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;
  @Autowired private CategorizationProperties categorizationProperties;
  @Autowired private com.deltafinance.transactions.config.SearchProperties searchProperties;

  private AuthTestClient alice;
  private AuthTestClient bob;
  private String accountId;
  private String categoryId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    categorizationProperties.setBatchMaxCandidates(10_000);
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);
    accountId = createAccount(alice, "Conta lote");
    createAccount(bob, "Conta Bob");
    categoryId = createCategory("Casa");
  }

  @AfterEach
  void restoreProperties() {
    categorizationProperties.setBatchMaxCandidates(10_000);
  }

  @Test
  void previewNaoAlteraEApplyAplicaExatamenteOConjunto() throws Exception {
    String first = createTransaction("Mercado Um", "10.00", "2026-10-01");
    String second = createTransaction("Mercado Dois", "20.00", "2026-10-02");
    createTransaction("Fora do lote", "30.00", "2026-10-03");

    JsonNode preview = preview(List.of(first, second), categoryId);
    assertThat(preview.path("candidateCount").asInt()).isEqualTo(2);
    assertThat(preview.path("affectedCount").asInt()).isEqualTo(2);
    assertThat(preview.path("status").asString()).isEqualTo("PREVIEW");
    assertThat(detail(first).path("categoryId").isNull()).isTrue();

    JsonNode applied = apply(preview.path("id").asString());
    assertThat(applied.path("status").asString()).isEqualTo("APPLIED");
    assertThat(applied.path("appliedCount").asInt()).isEqualTo(2);
    assertThat(detail(first).path("categoryName").asString()).isEqualTo("Casa");
    assertThat(detail(second).path("categorySource").asString()).isEqualTo("USER_OVERRIDE");

    JsonNode undone = undo(preview.path("id").asString());
    assertThat(undone.path("status").asString()).isEqualTo("REVERTED");
    assertThat(detail(first).path("categoryId").isNull()).isTrue();
  }

  @Test
  void desativacaoDeCategoriaInvalidaPreviewEmVezDeSobrescreverOverride() throws Exception {
    String transactionId = createTransaction("Mercado Antigo", "10.00", "2026-10-01");
    String oldCategory = createCategory("Categoria antiga");
    alice
        .patch("/api/v1/transactions/" + transactionId, Map.of("categoryId", oldCategory))
        .andExpect(status().isOk());
    JsonNode preview = preview(List.of(transactionId), categoryId, true);
    assertThat(preview.path("affectedCount").asInt()).isEqualTo(1);

    alice
        .delete("/api/v1/categories/" + oldCategory + "?reassignTo=" + categoryId)
        .andExpect(status().isNoContent());

    alice
        .post(
            "/api/v1/transactions/category-batches/" + preview.path("id").asString() + "/apply",
            null)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("BATCH_STALE"));
    assertThat(detail(transactionId).path("categoryId").asString()).isEqualTo(categoryId);
  }

  @Test
  void overrideProtegidoNaoEhAlterado() throws Exception {
    String id = createTransaction("Mercado Protegido", "10.00", "2026-10-01");
    alice
        .patch("/api/v1/transactions/" + id, Map.of("categoryId", categoryId))
        .andExpect(status().isOk());
    String protectedId = detail(id).path("id").asString();

    JsonNode preview = preview(List.of(protectedId), categoryId);
    assertThat(preview.path("protectedCount").asInt()).isEqualTo(1);
    assertThat(preview.path("affectedCount").asInt()).isZero();
    assertThat(apply(preview.path("id").asString()).path("appliedCount").asInt()).isZero();
    assertThat(detail(protectedId).path("categorySource").asString()).isEqualTo("USER_OVERRIDE");
  }

  @Test
  void previewObsoletoRetornaStaleSemAlterar() throws Exception {
    String id = createTransaction("Mercado Stale", "10.00", "2026-10-01");
    JsonNode preview = preview(List.of(id), categoryId);
    alice
        .patch("/api/v1/transactions/" + id, Map.of("description", "Mercado alterado"))
        .andExpect(status().isOk());
    alice
        .post(
            "/api/v1/transactions/category-batches/" + preview.path("id").asString() + "/apply",
            null)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("BATCH_STALE"));
    assertThat(detail(id).path("categoryId").isNull()).isTrue();
  }

  @Test
  void undoNaoDesfazOverridePosterior() throws Exception {
    String first = createTransaction("Mercado Um", "10.00", "2026-10-01");
    String second = createTransaction("Mercado Dois", "20.00", "2026-10-02");
    JsonNode preview = preview(List.of(first, second), categoryId);
    apply(preview.path("id").asString());
    String other = createCategory("Outra");
    alice
        .patch("/api/v1/transactions/" + first, Map.of("categoryId", other))
        .andExpect(status().isOk());
    JsonNode undone = undo(preview.path("id").asString());
    assertThat(undone.path("status").asString()).isEqualTo("PARTIAL_REVERTED");
    assertThat(detail(first).path("categoryName").asString()).isEqualTo("Outra");
    assertThat(detail(second).path("categoryId").isNull()).isTrue();
  }

  @Test
  void undoNaoReverteTransacaoAlteradaDepoisDoLote() throws Exception {
    String first = createTransaction("Mercado Um", "10.00", "2026-10-01");
    String second = createTransaction("Mercado Dois", "20.00", "2026-10-02");
    JsonNode preview = preview(List.of(first, second), categoryId);
    apply(preview.path("id").asString());

    alice
        .patch("/api/v1/transactions/" + first, Map.of("description", "Mercado Um corrigido"))
        .andExpect(status().isOk());

    JsonNode undone = undo(preview.path("id").asString());
    assertThat(undone.path("status").asString()).isEqualTo("PARTIAL_REVERTED");
    assertThat(detail(first).path("categoryId").asString()).isEqualTo(categoryId);
    assertThat(detail(second).path("categoryId").isNull()).isTrue();
  }

  @Test
  void loteDeOutroUsuarioRetorna404() throws Exception {
    String id = createTransaction("Mercado Um", "10.00", "2026-10-01");
    String batchId = preview(List.of(id), categoryId).path("id").asString();
    bob.get("/api/v1/transactions/category-batches/" + batchId).andExpect(status().isNotFound());
  }

  @Test
  void allFilterRespeitaTermoMoedaEStatus() throws Exception {
    String usdAccount = createAccount(alice, "Conta Dólar", "USD");
    String mercadoBrl = createTransaction("Mercado BRL", "10.00", "2026-10-01");
    String mercadoUsd = createTransactionOn(usdAccount, "Mercado USD", "20.00", "2026-10-02");
    String padaria = createTransaction("Padaria", "30.00", "2026-10-03");

    JsonNode preview = previewAllFilter("mercado", "BRL");
    assertThat(preview.path("candidateCount").asInt()).isEqualTo(1);
    assertThat(preview.path("currencies").get(0).path("key").asString()).isEqualTo("BRL");
    assertThat(preview.path("currencies").get(0).path("total").asString()).isEqualTo("10.00");
    apply(preview.path("id").asString());
    assertThat(detail(mercadoBrl).path("categoryName").asString()).isEqualTo("Casa");
    assertThat(detail(mercadoUsd).path("categoryId").isNull()).isTrue();
    assertThat(detail(padaria).path("categoryId").isNull()).isTrue();
  }

  @Test
  void includeProtectedExigeAcaoExplicitaEPermiteOverride() throws Exception {
    String id = createTransaction("Mercado Protegido", "10.00", "2026-10-01");
    alice
        .patch("/api/v1/transactions/" + id, Map.of("categoryId", categoryId))
        .andExpect(status().isOk());
    String other = createCategory("Outra");

    JsonNode defaultPreview = preview(List.of(id), other);
    assertThat(defaultPreview.path("protectedCount").asInt()).isEqualTo(1);
    assertThat(defaultPreview.path("affectedCount").asInt()).isZero();

    JsonNode explicit = preview(List.of(id), other, true);
    assertThat(explicit.path("overrideCount").asInt()).isEqualTo(1);
    assertThat(explicit.path("affectedCount").asInt()).isEqualTo(1);
    assertThat(explicit.path("sample").get(0).path("previousCategoryName").asString())
        .isEqualTo("Casa");
    apply(explicit.path("id").asString());
    assertThat(detail(id).path("categoryName").asString()).isEqualTo("Outra");
  }

  @Test
  void applyComMesmaIdempotencyKeyNaoDuplicaEItensSaoPaginados() throws Exception {
    String first = createTransaction("Mercado Um", "10.00", "2026-10-01");
    String second = createTransaction("Mercado Dois", "20.00", "2026-10-02");
    JsonNode preview = preview(List.of(first, second), categoryId);
    String batchId = preview.path("id").asString();

    JsonNode firstPage =
        json(
            alice
                .get("/api/v1/transactions/category-batches/" + batchId + "/items?limit=1")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(firstPage.path("items")).hasSize(1);
    assertThat(firstPage.path("hasMore").asBoolean()).isTrue();
    assertThat(firstPage.path("nextCursor").asString()).isNotBlank();

    JsonNode applied =
        json(
            alice
                .postWithHeader(
                    "/api/v1/transactions/category-batches/" + batchId + "/apply",
                    null,
                    "Idempotency-Key",
                    "batch-key-0001")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    JsonNode repeated =
        json(
            alice
                .postWithHeader(
                    "/api/v1/transactions/category-batches/" + batchId + "/apply",
                    null,
                    "Idempotency-Key",
                    "batch-key-0001")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(repeated.path("status").asString()).isEqualTo(applied.path("status").asString());
    assertThat(repeated.path("appliedCount").asInt()).isEqualTo(2);
  }

  @Test
  void allFilterExcluiIdsDesmarcadosDaSelecaoTodos() throws Exception {
    String first = createTransaction("Mercado excluído", "10.00", "2026-10-01");
    createTransaction("Mercado incluído", "20.00", "2026-10-02");
    Map<String, Object> body = batchBody("ALL_FILTER");
    body.put("excludedTransactionIds", List.of(first));
    JsonNode preview = previewBody(body);
    assertThat(preview.path("candidateCount").asInt()).isEqualTo(1);
    assertThat(preview.path("sample").get(0).path("transactionId").asString()).isNotEqualTo(first);
  }

  @Test
  void buscaDesabilitadaBloqueiaPreviewAllFilterComTermo() throws Exception {
    createTransaction("Mercado busca", "10.00", "2026-10-01");
    searchProperties.setQueryEnabled(false);
    try {
      Map<String, Object> body = batchBody("ALL_FILTER");
      body.put("q", "mercado");
      alice
          .post("/api/v1/transactions/category-batches/preview", body)
          .andExpect(status().isServiceUnavailable())
          .andExpect(jsonPath("$.code").value("SEARCH_INDEX_UNAVAILABLE"));
    } finally {
      searchProperties.setQueryEnabled(true);
    }
  }

  @Test
  void allFilterComTermoSinalizaCoberturaParcialDoIndice() throws Exception {
    createTransaction("Mercado cobertura", "10.00", "2026-10-01");
    UUID userId =
        jdbcTemplate.queryForObject(
            "select id from app_user where username_normalized = ?", UUID.class, ALICE);
    long total =
        jdbcTemplate.queryForObject(
            "select count(*) from transaction where user_id = ?", Long.class, userId);
    jdbcTemplate.update(
        "insert into transaction_search_index_state"
            + " (user_id, status, key_version, processed_count, total_count, updated_at, version)"
            + " values (?, 'PENDING', 1, 0, ?, now(), 0)"
            + " on conflict (user_id) do update set status = 'PENDING'",
        userId,
        total);

    JsonNode preview = previewAllFilter("mercado", null);
    assertThat(preview.path("coverage").path("status").asString()).isEqualTo("PARTIAL");
    assertThat(preview.path("coverage").path("totalCount").asInt()).isEqualTo(1);
  }

  @Test
  void similarDerivaPorDescricaoContaETipoSemAmpliarPorTokens() throws Exception {
    String reference = createTransaction("Mercado Central", "10.00", "2026-10-01");
    String same = createTransaction("Mercado Central", "20.00", "2026-10-02");
    String other = createTransaction("Padaria", "30.00", "2026-10-03");

    Map<String, Object> body = new LinkedHashMap<>();
    body.put("mode", "SIMILAR");
    body.put("categoryId", categoryId);
    body.put("referenceTransactionId", reference);
    JsonNode preview =
        json(
            alice
                .post("/api/v1/transactions/category-batches/preview", body)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(preview.path("candidateCount").asInt()).isEqualTo(1);
    assertThat(preview.path("similarityCriterion").asString()).contains("mercado central");
    apply(preview.path("id").asString());
    assertThat(detail(same).path("categoryName").asString()).isEqualTo("Casa");
    assertThat(detail(other).path("categoryId").isNull()).isTrue();
  }

  @Test
  void filtrosInvalidosRetornamErroEstavel() throws Exception {
    Map<String, Object> badType = new LinkedHashMap<>();
    badType.put("mode", "ALL_FILTER");
    badType.put("categoryId", categoryId);
    badType.put("type", "INEXISTENTE");
    alice
        .post("/api/v1/transactions/category-batches/preview", badType)
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
        .andExpect(jsonPath("$.errors[0].field").value("type"));

    Map<String, Object> badRange = new LinkedHashMap<>();
    badRange.put("mode", "ALL_FILTER");
    badRange.put("categoryId", categoryId);
    badRange.put("minAmount", "100.00");
    badRange.put("maxAmount", "10.00");
    alice
        .post("/api/v1/transactions/category-batches/preview", badRange)
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
        .andExpect(jsonPath("$.errors[0].field").value("minAmount"));
  }

  @Test
  void loteAcimaDoLimiteRetornaBatchTooLargeEmTodosOsModos() throws Exception {
    categorizationProperties.setBatchMaxCandidates(2);
    String first = createTransaction("Mercado", "10.00", "2026-10-01");
    String second = createTransaction("Mercado", "20.00", "2026-10-02");
    String third = createTransaction("Mercado", "30.00", "2026-10-03");
    String fourth = createTransaction("Mercado", "40.00", "2026-10-04");

    Map<String, Object> selection = batchBody("SELECTION");
    selection.put("transactionIds", List.of(first, second, third));
    expectBatchTooLarge(selection);

    Map<String, Object> allFilter = batchBody("ALL_FILTER");
    allFilter.put("q", "mercado");
    expectBatchTooLarge(allFilter);

    Map<String, Object> similar = batchBody("SIMILAR");
    similar.put("referenceTransactionId", first);
    expectBatchTooLarge(similar);

    String ruleId = createRule("Mercado", "mercado");
    Map<String, Object> rule = batchBody("RULE");
    rule.put("ruleId", ruleId);
    expectBatchTooLarge(rule);

    // Nenhum preview recusado pode ter sido persistido nem alterado categorias.
    assertThat(
            jdbcTemplate.queryForObject("select count(*) from categorization_batch", Integer.class))
        .isZero();
    for (String id : List.of(first, second, third, fourth)) {
      assertThat(detail(id).path("categoryId").isNull()).isTrue();
    }
  }

  @Test
  void previewComTermoRespeitaRateLimitDaBusca() throws Exception {
    AuthTestClient limited = new AuthTestClient(mockMvc, jsonMapper).csrf();
    limited.register("alice.rate.preview", PASSWORD).login("alice.rate.preview", PASSWORD);
    String limitedCategory =
        json(limited
                .post("/api/v1/categories", Map.of("name", "Casa rate", "kind", "EXPENSE"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();

    Map<String, Object> body = new LinkedHashMap<>();
    body.put("mode", "ALL_FILTER");
    body.put("categoryId", limitedCategory);
    body.put("q", "limite");

    int original = searchProperties.getRateLimit();
    searchProperties.setRateLimit(1);
    try {
      limited
          .post("/api/v1/transactions/category-batches/preview", body)
          .andExpect(status().isOk());
      limited
          .post("/api/v1/transactions/category-batches/preview", body)
          .andExpect(status().isTooManyRequests())
          .andExpect(jsonPath("$.code").value("SEARCH_RATE_LIMITED"))
          .andExpect(header().exists("Retry-After"));
    } finally {
      searchProperties.setRateLimit(original);
    }
  }

  @Test
  void previewAgrupaMoedasSemConverterNemSomar() throws Exception {
    String usdAccount = createAccount(alice, "Conta Dólar", "USD");
    createTransaction("Mercado BRL", "10.00", "2026-10-01");
    createTransactionOn(usdAccount, "Mercado USD", "20.00", "2026-10-02");

    JsonNode allFilter = previewAllFilter("mercado", null);
    assertThat(allFilter.path("candidateCount").asInt()).isEqualTo(2);
    Map<String, JsonNode> currencies = currencyGroups(allFilter);
    assertThat(currencies).containsOnlyKeys("BRL", "USD");
    assertThat(currencies.get("BRL").path("count").asInt()).isEqualTo(1);
    assertThat(currencies.get("BRL").path("total").asString()).isEqualTo("10.00");
    assertThat(currencies.get("USD").path("count").asInt()).isEqualTo(1);
    assertThat(currencies.get("USD").path("total").asString()).isEqualTo("20.00");

    // O preview de regra usa o mesmo agrupamento, sem somar moedas diferentes.
    String ruleId = createRule("Mercado", "mercado");
    Map<String, Object> rule = batchBody("RULE");
    rule.put("ruleId", ruleId);
    JsonNode rulePreview = previewBody(rule);
    assertThat(currencyGroups(rulePreview)).containsOnlyKeys("BRL", "USD");
    assertThat(currencyGroups(rulePreview).get("BRL").path("total").asString()).isEqualTo("10.00");
    assertThat(currencyGroups(rulePreview).get("USD").path("total").asString()).isEqualTo("20.00");
  }

  @Test
  void falhaParcialReportaItensEFalhaSoOsAfetados() throws Exception {
    String first = createTransaction("Mercado Um", "10.00", "2026-10-01");
    String second = createTransaction("Mercado Dois", "20.00", "2026-10-02");
    JsonNode preview = preview(List.of(first, second), categoryId);

    // Sem mudar a versão esperada, o segundo item vira transferência interna: categoria de
    // despesa é incompatível e só esse registro deve falhar.
    jdbcTemplate.update(
        "update transaction set type = 'TRANSFER', related_transaction_id = ? where id = ?",
        UUID.fromString(first),
        UUID.fromString(second));

    JsonNode applied = apply(preview.path("id").asString());
    assertThat(applied.path("status").asString()).isEqualTo("PARTIAL");
    assertThat(applied.path("appliedCount").asInt()).isEqualTo(1);
    assertThat(applied.path("failedCount").asInt()).isEqualTo(1);
    String failedCode = null;
    for (JsonNode item : applied.path("sample")) {
      if (item.path("transactionId").asString().equals(second)) {
        failedCode = item.path("errorCode").asString();
      }
    }
    assertThat(failedCode).isEqualTo("CATEGORY_NATURE_CONFLICT");
    assertThat(detail(first).path("categoryName").asString()).isEqualTo("Casa");
    assertThat(detail(second).path("categoryId").isNull()).isTrue();

    // Corrigida a causa, repetir o apply processa apenas o item que falhou.
    jdbcTemplate.update(
        "update transaction set type = 'DEBIT', related_transaction_id = null where id = ?",
        UUID.fromString(second));
    JsonNode retried = apply(preview.path("id").asString());
    assertThat(retried.path("status").asString()).isEqualTo("APPLIED");
    assertThat(retried.path("appliedCount").asInt()).isEqualTo(2);
    assertThat(retried.path("failedCount").asInt()).isZero();
    assertThat(detail(second).path("categoryName").asString()).isEqualTo("Casa");
  }

  @Test
  void falhaDePersistenciaEmUmItemNaoReverteOsDemais() throws Exception {
    String first = createTransaction("Mercado Um", "10.00", "2026-10-01");
    String failing = createTransaction("Mercado Falha", "20.00", "2026-10-02");
    String third = createTransaction("Mercado Três", "30.00", "2026-10-03");
    String batchId = preview(List.of(first, failing, third), categoryId).path("id").asString();

    jdbcTemplate.execute("drop trigger if exists fail_batch_item_trigger on transaction");
    jdbcTemplate.execute("drop function if exists fail_batch_item_function()");
    jdbcTemplate.execute(
        """
        create function fail_batch_item_function() returns trigger as $$
        begin
          if new.id = '%s'::uuid then
            raise exception 'falha de persistência forçada';
          end if;
          return new;
        end;
        $$ language plpgsql
        """
            .formatted(failing));
    jdbcTemplate.execute(
        "create trigger fail_batch_item_trigger before update on transaction"
            + " for each row execute function fail_batch_item_function()");
    try {
      JsonNode applied = apply(batchId);

      assertThat(applied.path("status").asString()).isEqualTo("PARTIAL");
      assertThat(applied.path("appliedCount").asInt()).isEqualTo(2);
      assertThat(applied.path("failedCount").asInt()).isEqualTo(1);
      String failedCode = null;
      for (JsonNode item : applied.path("sample")) {
        if (item.path("transactionId").asString().equals(failing)) {
          failedCode = item.path("errorCode").asString();
        }
      }
      assertThat(failedCode).isEqualTo("BATCH_ITEM_FAILED");
      assertThat(detail(first).path("categoryId").asString()).isEqualTo(categoryId);
      assertThat(detail(third).path("categoryId").asString()).isEqualTo(categoryId);
      assertThat(detail(failing).path("categoryId").isNull()).isTrue();
    } finally {
      jdbcTemplate.execute("drop trigger if exists fail_batch_item_trigger on transaction");
      jdbcTemplate.execute("drop function if exists fail_batch_item_function()");
    }
  }

  @Test
  void sourceRemovedNaoRecebeAplicacaoDeLote() throws Exception {
    String id = createTransaction("Removida na origem", "10.00", "2026-10-01");
    String batchId = preview(List.of(id), categoryId, true).path("id").asString();
    jdbcTemplate.update(
        "update transaction set status = 'SOURCE_REMOVED', reconciliation_state = 'SOURCE_REMOVED'"
            + " where id = ?",
        UUID.fromString(id));

    JsonNode applied = apply(batchId);

    assertThat(applied.path("status").asString()).isEqualTo("PARTIAL");
    assertThat(detail(id).path("categoryId").isNull()).isTrue();
  }

  @Test
  void previewExpiradoERejeitadoSemAlterarCategorias() throws Exception {
    String id = createTransaction("Mercado Expirado", "10.00", "2026-10-01");
    String batchId = preview(List.of(id), categoryId).path("id").asString();
    jdbcTemplate.update(
        "update categorization_batch set created_at = now() - interval '2 hours',"
            + " preview_expires_at = now() - interval '1 hour' where id = ?",
        UUID.fromString(batchId));

    alice
        .post("/api/v1/transactions/category-batches/" + batchId + "/apply", null)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("BATCH_EXPIRED"));
    assertThat(detail(id).path("categoryId").isNull()).isTrue();
  }

  @Test
  void undoDepoisDaJanelaRetornaExpiradoEPreservaCategoria() throws Exception {
    String id = createTransaction("Mercado Sem Volta", "10.00", "2026-10-01");
    String batchId = preview(List.of(id), categoryId).path("id").asString();
    apply(batchId);
    jdbcTemplate.update(
        "update categorization_batch set applied_at = now() - interval '48 hours',"
            + " undo_expires_at = now() - interval '24 hours' where id = ?",
        UUID.fromString(batchId));

    alice
        .post("/api/v1/transactions/category-batches/" + batchId + "/undo", null)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("BATCH_UNDO_EXPIRED"));
    assertThat(detail(id).path("categoryName").asString()).isEqualTo("Casa");
  }

  private Map<String, Object> batchBody(String mode) {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("mode", mode);
    body.put("categoryId", categoryId);
    return body;
  }

  private void expectBatchTooLarge(Map<String, Object> body) throws Exception {
    alice
        .post("/api/v1/transactions/category-batches/preview", body)
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("BATCH_TOO_LARGE"));
  }

  @Test
  void loteDeAnaliseAplicaSomenteTransicoesEEstruturaUndoComEdicaoPosterior() throws Exception {
    String first = createTransaction("Fora Um", "10.00", "2026-10-01");
    String second = createTransaction("Fora Dois", "20.00", "2026-10-02");
    String already = createTransaction("Fora Três", "30.00", "2026-10-03");
    alice
        .patch("/api/v1/transactions/" + already, Map.of("excludedFromAnalysis", true))
        .andExpect(status().isOk());

    Map<String, Object> previewRequest = new LinkedHashMap<>();
    previewRequest.put("mode", "SET_EXCLUDED");
    previewRequest.put("targetExcludedFromAnalysis", true);
    previewRequest.put("selectionMode", "SELECTION");
    previewRequest.put("transactionIds", List.of(first, second, already));
    JsonNode preview = previewBody(previewRequest);
    assertThat(preview.path("mode").asString()).isEqualTo("SET_EXCLUDED");
    assertThat(preview.path("targetExcludedFromAnalysis").asBoolean()).isTrue();
    assertThat(preview.path("candidateCount").asInt()).isEqualTo(3);
    assertThat(preview.path("affectedCount").asInt()).isEqualTo(2);
    assertThat(preview.path("protectedCount").asInt()).isEqualTo(1);
    assertThat(preview.path("affectedFields").toString()).contains("excludedFromAnalysis");
    assertThat(detail(first).path("excludedFromAnalysis").asBoolean()).isFalse();

    JsonNode applied = apply(preview.path("id").asString());
    assertThat(applied.path("appliedCount").asInt()).isEqualTo(2);
    assertThat(detail(first).path("excludedFromAnalysis").asBoolean()).isTrue();
    assertThat(detail(second).path("excludedFromAnalysis").asBoolean()).isTrue();

    // Edição posterior: o undo preserva a escolha e informa o item pulado.
    alice
        .patch("/api/v1/transactions/" + second, Map.of("excludedFromAnalysis", false))
        .andExpect(status().isOk());
    JsonNode undone = undo(preview.path("id").asString());
    assertThat(undone.path("status").asString()).isEqualTo("PARTIAL_REVERTED");
    assertThat(detail(first).path("excludedFromAnalysis").asBoolean()).isFalse();
    assertThat(detail(second).path("excludedFromAnalysis").asBoolean()).isFalse();
    assertThat(detail(already).path("excludedFromAnalysis").asBoolean()).isTrue();

    Map<String, Object> foreign = new LinkedHashMap<>(previewRequest);
    foreign.put("transactionIds", List.of(UUID.randomUUID().toString()));
    alice
        .post("/api/v1/transactions/category-batches/preview", foreign)
        .andExpect(status().isNotFound());

    Map<String, Object> ambiguous = new LinkedHashMap<>(previewRequest);
    ambiguous.put("categoryId", categoryId);
    alice
        .post("/api/v1/transactions/category-batches/preview", ambiguous)
        .andExpect(status().isUnprocessableEntity());
  }

  /**
   * O fluxo direto da F21 (até 50 itens, sem etapa de confirmação) depende do mesmo desfazer já
   * vigente. Ele precisa devolver inclusive os itens que estavam sem categoria antes do lote.
   */
  @Test
  void desfazerRestauraCategoriaAnteriorInclusiveDeItemSemCategoria() throws Exception {
    String semCategoria = createTransaction("Sem categoria", "10.00", "2026-10-05");
    String comOutraCategoria = createTransaction("Com outra", "20.00", "2026-10-06");
    String outra = createCategory("Mercado");
    alice
        .patch("/api/v1/transactions/" + comOutraCategoria, Map.of("categoryId", outra))
        .andExpect(status().isOk());

    Map<String, Object> body = new LinkedHashMap<>();
    body.put("mode", "SELECTION");
    body.put("categoryId", categoryId);
    body.put("transactionIds", List.of(semCategoria, comOutraCategoria));
    body.put("includeProtected", true);
    JsonNode preview = previewBody(body);
    assertThat(preview.path("affectedCount").asInt()).isEqualTo(2);

    JsonNode applied = apply(preview.path("id").asString());
    assertThat(applied.path("appliedCount").asInt()).isEqualTo(2);
    assertThat(detail(semCategoria).path("categoryId").asString()).isEqualTo(categoryId);
    assertThat(detail(comOutraCategoria).path("categoryId").asString()).isEqualTo(categoryId);

    JsonNode undone = undo(preview.path("id").asString());
    assertThat(undone.path("status").asString()).isEqualTo("REVERTED");
    assertThat(detail(semCategoria).path("categoryId").isNull()).isTrue();
    assertThat(detail(comOutraCategoria).path("categoryId").asString()).isEqualTo(outra);
  }

  @Test
  void desfazerRestauraTagsAdicionadasERemovidas() throws Exception {
    String transaction = createTransaction("Com tag", "10.00", "2026-10-07");
    String tag = createTag("café");

    Map<String, Object> addTag = new LinkedHashMap<>();
    addTag.put("mode", "ADD_TAG");
    addTag.put("targetTagId", tag);
    addTag.put("selectionMode", "SELECTION");
    addTag.put("transactionIds", List.of(transaction));
    JsonNode addPreview = previewBody(addTag);
    assertThat(addPreview.path("affectedCount").asInt()).isEqualTo(1);

    apply(addPreview.path("id").asString());
    assertThat(tagIdsOf(transaction)).containsExactly(tag);

    JsonNode addUndo = undo(addPreview.path("id").asString());
    assertThat(addUndo.path("status").asString()).isEqualTo("REVERTED");
    assertThat(tagIdsOf(transaction)).isEmpty();

    alice
        .put("/api/v1/transactions/" + transaction + "/tags", Map.of("tagIds", List.of(tag)))
        .andExpect(status().isOk());

    Map<String, Object> removeTag = new LinkedHashMap<>();
    removeTag.put("mode", "REMOVE_TAG");
    removeTag.put("targetTagId", tag);
    removeTag.put("selectionMode", "SELECTION");
    removeTag.put("transactionIds", List.of(transaction));
    JsonNode removePreview = previewBody(removeTag);
    assertThat(removePreview.path("affectedCount").asInt()).isEqualTo(1);

    apply(removePreview.path("id").asString());
    assertThat(tagIdsOf(transaction)).isEmpty();

    JsonNode removeUndo = undo(removePreview.path("id").asString());
    assertThat(removeUndo.path("status").asString()).isEqualTo("REVERTED");
    assertThat(tagIdsOf(transaction)).containsExactly(tag);
  }

  @Test
  void desfazerRestauraCategoriaNosModosSimilarEAllFilter() throws Exception {
    String reference = createTransaction("Padaria Central", "10.00", "2026-10-08");
    String similar = createTransaction("Padaria Central", "15.00", "2026-10-09");

    // SIMILAR aplica às transações semelhantes à referência, nunca a ela própria.
    Map<String, Object> similarBody = new LinkedHashMap<>();
    similarBody.put("mode", "SIMILAR");
    similarBody.put("categoryId", categoryId);
    similarBody.put("referenceTransactionId", reference);
    JsonNode similarPreview = previewBody(similarBody);
    assertThat(similarPreview.path("candidateCount").asInt()).isEqualTo(1);
    apply(similarPreview.path("id").asString());
    assertThat(detail(similar).path("categoryId").asString()).isEqualTo(categoryId);

    JsonNode similarUndo = undo(similarPreview.path("id").asString());
    assertThat(similarUndo.path("status").asString()).isEqualTo("REVERTED");
    assertThat(detail(similar).path("categoryId").isNull()).isTrue();

    Map<String, Object> allFilter = new LinkedHashMap<>();
    allFilter.put("mode", "ALL_FILTER");
    allFilter.put("categoryId", categoryId);
    JsonNode allPreview = previewBody(allFilter);
    assertThat(allPreview.path("affectedCount").asInt()).isEqualTo(2);
    apply(allPreview.path("id").asString());
    assertThat(detail(reference).path("categoryId").asString()).isEqualTo(categoryId);

    JsonNode allUndo = undo(allPreview.path("id").asString());
    assertThat(allUndo.path("status").asString()).isEqualTo("REVERTED");
    assertThat(detail(reference).path("categoryId").isNull()).isTrue();
    assertThat(detail(similar).path("categoryId").isNull()).isTrue();
  }

  private List<String> tagIdsOf(String transactionId) throws Exception {
    List<String> ids = new ArrayList<>();
    for (JsonNode tag : detail(transactionId).path("tags")) {
      ids.add(tag.path("id").asString());
    }
    return ids;
  }

  private String createTag(String name) throws Exception {
    return json(alice
            .post("/api/v1/tags", Map.of("name", name))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private JsonNode previewBody(Map<String, Object> body) throws Exception {
    return json(
        alice
            .post("/api/v1/transactions/category-batches/preview", body)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private Map<String, JsonNode> currencyGroups(JsonNode preview) {
    Map<String, JsonNode> groups = new LinkedHashMap<>();
    for (JsonNode group : preview.path("currencies")) {
      groups.put(group.path("key").asString(), group);
    }
    return groups;
  }

  private String createRule(String name, String matcherValue) throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("name", name);
    body.put("matcherKind", "TOKEN");
    body.put("matcherValue", matcherValue);
    body.put("categoryId", categoryId);
    body.put("priority", 100);
    return json(alice
            .post("/api/v1/categorization-rules", body)
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private JsonNode preview(List<String> ids, String targetCategory) throws Exception {
    return preview(ids, targetCategory, false);
  }

  private JsonNode preview(List<String> ids, String targetCategory, boolean includeProtected)
      throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("mode", "SELECTION");
    body.put("categoryId", targetCategory);
    body.put("transactionIds", ids);
    body.put("includeProtected", includeProtected);
    return json(
        alice
            .post("/api/v1/transactions/category-batches/preview", body)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode previewAllFilter(String q, String currency) throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("mode", "ALL_FILTER");
    body.put("categoryId", categoryId);
    body.put("q", q);
    body.put("currency", currency);
    return json(
        alice
            .post("/api/v1/transactions/category-batches/preview", body)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode apply(String batchId) throws Exception {
    return json(
        alice
            .post("/api/v1/transactions/category-batches/" + batchId + "/apply", null)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode undo(String batchId) throws Exception {
    return json(
        alice
            .post("/api/v1/transactions/category-batches/" + batchId + "/undo", null)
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

  private String createTransaction(String description, String amount, String postedOn)
      throws Exception {
    return createTransactionOn(accountId, description, amount, postedOn);
  }

  private String createTransactionOn(
      String targetAccount, String description, String amount, String postedOn) throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("accountId", targetAccount);
    body.put("type", "DEBIT");
    body.put("amount", amount);
    body.put("description", description);
    body.put("postedOn", postedOn);
    return json(alice
            .post("/api/v1/transactions", body)
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private String createCategory(String name) throws Exception {
    return json(alice
            .post("/api/v1/categories", Map.of("name", name, "kind", "EXPENSE"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private String createAccount(AuthTestClient client, String alias) throws Exception {
    return createAccount(client, alias, "BRL");
  }

  private String createAccount(AuthTestClient client, String alias, String currency)
      throws Exception {
    return json(client
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", "CASH",
                    "alias", alias,
                    "referenceBalance", "1000.00",
                    "referenceDate", "2026-10-01T12:00:00Z",
                    "currency", currency))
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
