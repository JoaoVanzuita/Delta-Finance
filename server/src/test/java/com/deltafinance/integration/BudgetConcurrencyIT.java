package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PostgresTestBase;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Disputas reais de criação, edição e remoção de limites. */
@AutoConfigureMockMvc
class BudgetConcurrencyIT extends PostgresTestBase {

  private static final String ALICE = "alice.budget.concurrent";
  private static final String PASSWORD = "cavalo correto bateria grampo";

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;

  private AuthTestClient alice;
  private String categoryId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    categoryId = createCategory("Alimentação concorrente");
  }

  @Test
  void duasIntencoesConcorrentesComMesmoValorProduzemOMesmoLimite() throws Exception {
    String path = "/api/v1/budgets/months/2026-11/limits/categories/" + categoryId;
    String firstIntent = "create/" + UUID.randomUUID();
    String secondIntent = "create/" + UUID.randomUUID();
    List<MvcResult> results =
        runConcurrently(
            () ->
                alice
                    .putWithHeader(path, body("250.00"), "Budget-Precondition", firstIntent)
                    .andReturn(),
            () ->
                alice
                    .putWithHeader(path, body("250.00"), "Budget-Precondition", secondIntent)
                    .andReturn());

    assertThat(results).extracting(result -> result.getResponse().getStatus()).containsOnly(200);
    JsonNode first = json(results.get(0).getResponse().getContentAsString());
    JsonNode second = json(results.get(1).getResponse().getContentAsString());
    assertThat(first.path("version").asLong()).isEqualTo(1);
    assertThat(second.path("version").asLong()).isEqualTo(1);
    assertThat(limitId("2026-11-01", categoryId)).isNotNull();
  }

  @Test
  void intencoesConcorrentesComValoresDiferentesDeixamUmaVencedora() throws Exception {
    String path = "/api/v1/budgets/months/2026-12/limits/categories/" + categoryId;
    List<MvcResult> results =
        runConcurrently(
            () ->
                alice
                    .putWithHeader(
                        path, body("100.00"), "Budget-Precondition", "create/" + UUID.randomUUID())
                    .andReturn(),
            () ->
                alice
                    .putWithHeader(
                        path, body("200.00"), "Budget-Precondition", "create/" + UUID.randomUUID())
                    .andReturn());

    assertThat(results)
        .extracting(result -> result.getResponse().getStatus())
        .containsExactlyInAnyOrder(200, 409);
    assertThat(limitId("2026-12-01", categoryId)).isNotNull();
  }

  @Test
  void duasEdicoesComAMesmaVersaoAceitamSomenteAUma() throws Exception {
    String path = "/api/v1/budgets/months/2026-11/limits/categories/" + categoryId;
    JsonNode created =
        json(
            alice
                .putWithHeader(
                    path, body("250.00"), "Budget-Precondition", "create/" + UUID.randomUUID())
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    String token = created.path("writeToken").asString();

    List<MvcResult> results =
        runConcurrently(
            () ->
                alice.putWithHeader(path, body("300.00"), "Budget-Precondition", token).andReturn(),
            () ->
                alice
                    .putWithHeader(path, body("350.00"), "Budget-Precondition", token)
                    .andReturn());

    assertThat(results)
        .extracting(result -> result.getResponse().getStatus())
        .containsExactlyInAnyOrder(200, 409);
    JsonNode current =
        json(alice
                .get("/api/v1/budgets/months/2026-11")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("categories")
            .get(0);
    assertThat(current.path("limit").asString()).isIn("300.00", "350.00");
    assertThat(current.path("limitVersion").asLong()).isEqualTo(2);
  }

  @Test
  void replayAposRemocaoRecreacaoE24HorasRespeitaOEstadoAtual() throws Exception {
    String path = "/api/v1/budgets/months/2026-11/limits/general";
    String originalIntent = "create/" + UUID.randomUUID();
    JsonNode created =
        json(
            alice
                .putWithHeader(path, body("250.00"), "Budget-Precondition", originalIntent)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    String token = created.path("writeToken").asString();
    UUID originalLimitId = limitId("2026-11-01", null);

    alice.deleteWithHeader(path, "Budget-Precondition", token).andExpect(status().isNoContent());
    alice
        .putWithHeader(path, body("250.00"), "Budget-Precondition", originalIntent)
        .andExpect(status().isConflict());

    JsonNode recreated =
        json(
            alice
                .putWithHeader(
                    path, body("250.00"), "Budget-Precondition", "create/" + UUID.randomUUID())
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(limitId("2026-11-01", null)).isNotEqualTo(originalLimitId);
    alice.deleteWithHeader(path, "Budget-Precondition", token).andExpect(status().isConflict());

    jdbcTemplate.update(
        "update monthly_budget_creation_intent set created_at = now() - interval '25 hours' where intent_id = ?",
        UUID.fromString(originalIntent.substring("create/".length())));
    alice
        .putWithHeader(path, body("250.00"), "Budget-Precondition", originalIntent)
        .andExpect(status().isConflict());
  }

  private UUID limitId(String monthStart, String category) {
    return jdbcTemplate
        .query(
            "select id from monthly_budget_limit"
                + " where user_id = (select id from app_user where username_normalized = ?)"
                + " and month_start = ? and category_id is not distinct from ?",
            (rs, rowNum) -> rs.getObject(1, UUID.class),
            ALICE.toLowerCase(java.util.Locale.ROOT),
            java.time.LocalDate.parse(monthStart),
            category == null ? null : UUID.fromString(category))
        .stream()
        .findFirst()
        .orElse(null);
  }

  private List<MvcResult> runConcurrently(Callable<?> first, Callable<?> second) throws Exception {
    CountDownLatch start = new CountDownLatch(1);
    ExecutorService executor = Executors.newFixedThreadPool(2);
    try {
      Future<?> left =
          executor.submit(
              () -> {
                start.await();
                return first.call();
              });
      Future<?> right =
          executor.submit(
              () -> {
                start.await();
                return second.call();
              });
      start.countDown();
      MvcResult leftResult = (MvcResult) left.get(30, TimeUnit.SECONDS);
      MvcResult rightResult = (MvcResult) right.get(30, TimeUnit.SECONDS);
      return List.of(leftResult, rightResult);
    } finally {
      executor.shutdownNow();
    }
  }

  private Map<String, Object> body(String amount) {
    return Map.of("limit", amount, "currency", "BRL");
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

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}
