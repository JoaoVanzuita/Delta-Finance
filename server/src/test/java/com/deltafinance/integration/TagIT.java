package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PostgresTestBase;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Catálogo de tags, substituição integral, filtros e lotes de marcação. */
@AutoConfigureMockMvc
class TagIT extends PostgresTestBase {

  private static final String ALICE = "alice.tags";
  private static final String BOB = "bob.tags";
  private static final String PASSWORD = "cavalo correto bateria grampo";

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;

  private AuthTestClient alice;
  private AuthTestClient bob;
  private String accountId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);
    accountId = createAccount(alice, "Conta tags");
    createAccount(bob, "Conta Bob");
  }

  @Test
  void criaListaEImpedeNomeDuplicadoComCaixaEEspacos() throws Exception {
    JsonNode coffee = createTag(alice, "  Café  ", "#ff8800");
    assertThat(coffee.path("name").asString()).isEqualTo("Café");
    assertThat(coffee.path("color").asString()).isEqualTo("#FF8800");

    alice
        .post("/api/v1/tags", Map.of("name", "CAFÉ"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("TAG_NAME_CONFLICT"));

    // Sem cor informada, o padrão neutro é aplicado.
    JsonNode trabalho = createTag(alice, "trabalho", null);
    assertThat(trabalho.path("color").asString()).isEqualTo("#64748B");

    JsonNode listed = json(alice.get("/api/v1/tags").andExpect(status().isOk()).andReturn());
    assertThat(listed.path("tags")).hasSize(2);
    // "cafe" não colide com "café": a chave preserva acentos.
    createTag(alice, "cafe", null);
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from tag where user_id = ?", Integer.class, userIdOf(ALICE)))
        .isEqualTo(3);
  }

  @Test
  void substituiOColecaoDeFormaIntegralEIdempotente() throws Exception {
    String first = createTransaction("Padaria A", "12.00", "2026-10-01");
    String coffee = createTag(alice, "café", null).path("id").asString();
    String trabalho = createTag(alice, "trabalho", null).path("id").asString();

    putTags(first, List.of(coffee, trabalho, coffee))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.tags.length()").value(2));
    long afterFirst = versionOf(first);

    // Repetir o mesmo conjunto não incrementa a versão nem recria associações.
    putTags(first, List.of(coffee, trabalho)).andExpect(status().isOk());
    assertThat(versionOf(first)).isEqualTo(afterFirst);

    putTags(first, List.of(coffee))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.tags.length()").value(1));
    assertThat(versionOf(first)).isGreaterThan(afterFirst);
  }

  @Test
  void tagArquivadaPodeSerMantidaOuRemovidaMasNaoAdicionada() throws Exception {
    String transactionId = createTransaction("Café", "10.00", "2026-10-01");
    String tagId = createTag(alice, "café", null).path("id").asString();
    putTags(transactionId, List.of(tagId)).andExpect(status().isOk());

    alice
        .patch("/api/v1/tags/" + tagId, Map.of("archived", true))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.archivedAt").isNotEmpty());

    // Manter um vínculo arquivado preexistente continua válido.
    putTags(transactionId, List.of(tagId)).andExpect(status().isOk());
    // Remover também é permitido.
    putTags(transactionId, List.of()).andExpect(status().isOk());
    // Tentar adicionar de novo exige reativação.
    putTags(transactionId, List.of(tagId))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("TAG_ARCHIVED"));

    alice.patch("/api/v1/tags/" + tagId, Map.of("archived", false)).andExpect(status().isOk());
    putTags(transactionId, List.of(tagId)).andExpect(status().isOk());
  }

  @Test
  void rejeitaIdAlheioSemGravarNadaEIsolaFiltros() throws Exception {
    String transactionId = createTransaction("Café A", "12.00", "2026-10-02");
    String coffee = createTag(alice, "café", null).path("id").asString();
    String foreign = createTag(bob, "café", null).path("id").asString();

    putTags(transactionId, List.of(coffee, foreign)).andExpect(status().isNotFound());
    assertThat(tagIdsOf(transactionId)).isEmpty();

    putTags(transactionId, List.of(coffee)).andExpect(status().isOk());

    // A tag de Bob não revela existência nem entra no filtro de Alice.
    alice.get("/api/v1/transactions?tagId=" + foreign).andExpect(status().isNotFound());
    alice.get("/api/v1/transactions/summary?tagId=" + foreign).andExpect(status().isNotFound());
    alice.get("/api/v1/reports/entries?tagId=" + foreign).andExpect(status().isNotFound());
  }

  @Test
  void filtroPorTagSomaSomenteAsOrigensMarcadas() throws Exception {
    String first = createTransaction("Café padaria", "12.00", "2026-10-02");
    String second = createTransaction("Café mercado", "18.00", "2026-10-03");
    createTransaction("Sem tag", "40.00", "2026-10-04");
    String coffee = createTag(alice, "café", null).path("id").asString();
    putTags(first, List.of(coffee)).andExpect(status().isOk());
    putTags(second, List.of(coffee)).andExpect(status().isOk());

    JsonNode page =
        json(
            alice
                .get("/api/v1/transactions?tagId=" + coffee + "&from=2026-10-01&to=2026-10-31")
                .andExpect(status().isOk())
                .andReturn());
    assertThat(page.path("items")).hasSize(2);
    assertThat(page.path("total").asInt()).isEqualTo(2);

    JsonNode summary =
        json(
            alice
                .get(
                    "/api/v1/transactions/summary?tagId="
                        + coffee
                        + "&from=2026-10-01&to=2026-10-31")
                .andExpect(status().isOk())
                .andReturn());
    assertThat(summary.path("expenses").asString()).isEqualTo("30.00");
    assertThat(summary.path("countedCount").asInt()).isEqualTo(2);
  }

  @Test
  void loteAdicionaRemoveEDesfazComPresencaAnterior() throws Exception {
    String first = createTransaction("Café A", "10.00", "2026-10-01");
    String second = createTransaction("Café B", "20.00", "2026-10-02");
    String coffee = createTag(alice, "café", null).path("id").asString();
    String trabalho = createTag(alice, "trabalho", null).path("id").asString();
    putTags(first, List.of(coffee)).andExpect(status().isOk());
    putTags(second, List.of(coffee)).andExpect(status().isOk());

    JsonNode preview =
        json(
            alice
                .post(
                    "/api/v1/transactions/category-batches/preview",
                    Map.of(
                        "mode",
                        "ADD_TAG",
                        "targetTagId",
                        trabalho,
                        "selectionMode",
                        "ALL_FILTER",
                        "tagId",
                        coffee))
                .andExpect(status().isOk())
                .andReturn());
    assertThat(preview.path("affectedCount").asInt()).isEqualTo(2);
    assertThat(preview.path("targetTagId").asString()).isEqualTo(trabalho);

    String batchId = preview.path("id").asString();
    JsonNode applied =
        json(
            alice
                .post("/api/v1/transactions/category-batches/" + batchId + "/apply", null)
                .andExpect(status().isOk())
                .andReturn());
    assertThat(applied.path("appliedCount").asInt()).isEqualTo(2);
    assertThat(tagIdsOf(first)).contains(UUID.fromString(trabalho));

    JsonNode undone =
        json(
            alice
                .post("/api/v1/transactions/category-batches/" + batchId + "/undo", null)
                .andExpect(status().isOk())
                .andReturn());
    assertThat(undone.path("status").asString()).isEqualTo("REVERTED");
    assertThat(tagIdsOf(first)).doesNotContain(UUID.fromString(trabalho));

    // Remover a própria tag usada como filtro e desfazer restaura apenas o vínculo-alvo.
    JsonNode removePreview =
        json(
            alice
                .post(
                    "/api/v1/transactions/category-batches/preview",
                    Map.of(
                        "mode",
                        "REMOVE_TAG",
                        "targetTagId",
                        coffee,
                        "selectionMode",
                        "SELECTION",
                        "transactionIds",
                        List.of(first)))
                .andExpect(status().isOk())
                .andReturn());
    String removeId = removePreview.path("id").asString();
    alice
        .post("/api/v1/transactions/category-batches/" + removeId + "/apply", null)
        .andExpect(status().isOk());
    assertThat(tagIdsOf(first)).doesNotContain(UUID.fromString(coffee));
    alice
        .post("/api/v1/transactions/category-batches/" + removeId + "/undo", null)
        .andExpect(status().isOk());
    assertThat(tagIdsOf(first)).contains(UUID.fromString(coffee));
  }

  @Test
  void excluirLiberaONomeERemoveApenasOsVinculosDaTag() throws Exception {
    String first = createTransaction("Café A", "10.00", "2026-10-01");
    String coffee = createTag(alice, "café", null).path("id").asString();
    String trabalho = createTag(alice, "trabalho", null).path("id").asString();
    putTags(first, List.of(coffee, trabalho)).andExpect(status().isOk());

    alice.delete("/api/v1/tags/" + coffee).andExpect(status().isNoContent());
    assertThat(tagIdsOf(first)).containsExactly(UUID.fromString(trabalho));
    createTag(alice, "café", null);
  }

  // ------------------------------------------------------------------------------------------

  private JsonNode createTag(AuthTestClient client, String name, String color) throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("name", name);
    if (color != null) {
      body.put("color", color);
    }
    return json(
        client
            .post("/api/v1/tags", body)
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private org.springframework.test.web.servlet.ResultActions putTags(
      String transactionId, List<String> tagIds) throws Exception {
    return alice.put("/api/v1/transactions/" + transactionId + "/tags", Map.of("tagIds", tagIds));
  }

  private List<UUID> tagIdsOf(String transactionId) {
    return jdbcTemplate.query(
        "select tag_id from transaction_tag where transaction_id = ?",
        (rs, rowNum) -> rs.getObject("tag_id", UUID.class),
        UUID.fromString(transactionId));
  }

  private long versionOf(String transactionId) {
    Long value =
        jdbcTemplate.queryForObject(
            "select version from transaction where id = ?",
            Long.class,
            UUID.fromString(transactionId));
    return value == null ? -1 : value;
  }

  private UUID userIdOf(String username) {
    return jdbcTemplate.queryForObject(
        "select id from app_user where username_display = ?", UUID.class, username);
  }

  private String createTransaction(String description, String amount, String postedOn)
      throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("accountId", accountId);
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

  private String createAccount(AuthTestClient client, String alias) throws Exception {
    return json(client
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", "CASH",
                    "alias", alias,
                    "referenceBalance", "1000.00",
                    "referenceDate", "2026-10-01T12:00:00Z",
                    "currency", "BRL"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private JsonNode json(org.springframework.test.web.servlet.MvcResult result) throws Exception {
    return json(result.getResponse().getContentAsString());
  }

  private JsonNode json(String body) throws Exception {
    return jsonMapper.readTree(body);
  }
}
