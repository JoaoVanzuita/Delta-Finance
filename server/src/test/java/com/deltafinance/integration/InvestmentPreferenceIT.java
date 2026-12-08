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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Referência pessoal: unicidade, concorrência, validação, auditoria e isolamento. */
@AutoConfigureMockMvc
class InvestmentPreferenceIT extends PostgresTestBase {

  private static final String ALICE = "alice.preference";
  private static final String BOB = "bob.preference";
  private static final String PASSWORD = "cavalo correto bateria grampo";

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;

  private AuthTestClient alice;
  private AuthTestClient bob;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);
  }

  @Test
  void primeiraEscritaECRepeticaoMantemUmaLinhaEUmEventoPorEscrita() throws Exception {
    save(alice, "Cofrinho", "0.80").andExpect(status().isOk());
    save(alice, "Cofrinho", "0.80").andExpect(status().isOk());

    assertThat(count("alice.preference")).isEqualTo(1);
    JsonNode returns = get(alice, "/api/v1/investments/returns?to=2026-11");
    assertThat(returns.path("preference").path("referenceLabel").asString()).isEqualTo("Cofrinho");
    assertThat(returns.path("preference").path("referenceMonthlyRate").asString())
        .isEqualTo("0.800000");
    assertThat(auditCount()).isEqualTo(2);
    for (String metadata : auditMetadata()) {
      assertThat(metadata).doesNotContain("Cofrinho").doesNotContain("0.800000");
    }
  }

  @Test
  void alteracaoSubstituiORotuloEATaxaJuntos() throws Exception {
    save(alice, "Cofrinho", "0.80").andExpect(status().isOk());
    save(alice, "Tesouro", "1.05").andExpect(status().isOk());

    JsonNode returns = get(alice, "/api/v1/investments/returns?to=2026-11");
    assertThat(returns.path("preference").path("referenceLabel").asString()).isEqualTo("Tesouro");
    assertThat(returns.path("preference").path("referenceMonthlyRate").asString())
        .isEqualTo("1.050000");
    assertThat(count("alice.preference")).isEqualTo(1);
  }

  @Test
  void entradasInvalidasRetornamValidacao() throws Exception {
    save(alice, "   ", "0.80").andExpect(status().isUnprocessableEntity());
    save(alice, "x".repeat(81), "0.80").andExpect(status().isUnprocessableEntity());
    save(alice, "Cofrinho", "").andExpect(status().isUnprocessableEntity());
    save(alice, "Cofrinho", "abc").andExpect(status().isUnprocessableEntity());
    save(alice, "Cofrinho", "1.1234567").andExpect(status().isUnprocessableEntity());
    save(alice, "Cofrinho", "-100.000001").andExpect(status().isUnprocessableEntity());
    assertThat(count("alice.preference")).isZero();
  }

  @Test
  void escritaSemSessaoRetorna401ESemCsrfRetorna403() throws Exception {
    new AuthTestClient(mockMvc, jsonMapper)
        .csrf()
        .put(
            "/api/v1/investments/preferences",
            Map.of("referenceLabel", "Cofrinho", "referenceMonthlyRate", "0.80"))
        .andExpect(status().isUnauthorized());

    AuthTestClient sessionOnly =
        new AuthTestClient(mockMvc, jsonMapper).withSession(alice.sessionId());
    sessionOnly
        .put(
            "/api/v1/investments/preferences",
            Map.of("referenceLabel", "Cofrinho", "referenceMonthlyRate", "0.80"))
        .andExpect(status().isForbidden());
    assertThat(count("alice.preference")).isZero();
  }

  @Test
  void doisTitularesMantemPreferenciasIndependentes() throws Exception {
    save(alice, "Cofrinho", "0.80").andExpect(status().isOk());
    save(bob, "Poupança", "0.50").andExpect(status().isOk());

    assertThat(
            get(alice, "/api/v1/investments/returns?to=2026-11")
                .path("preference")
                .path("referenceLabel")
                .asString())
        .isEqualTo("Cofrinho");
    assertThat(
            get(bob, "/api/v1/investments/returns?to=2026-11")
                .path("preference")
                .path("referenceLabel")
                .asString())
        .isEqualTo("Poupança");
  }

  @Test
  void escritasConcorrentesCriamUmaUnicaLinha() throws Exception {
    AuthTestClient second = new AuthTestClient(mockMvc, jsonMapper).csrf();
    second.login(ALICE, PASSWORD);
    CountDownLatch start = new CountDownLatch(1);
    ExecutorService pool = Executors.newFixedThreadPool(2);
    try {
      List<Future<Integer>> results =
          List.of(
              pool.submit(attempt(() -> put(alice, "Primeira", "1.00"), start)),
              pool.submit(attempt(() -> put(second, "Segunda", "2.00"), start)));
      start.countDown();
      for (Future<Integer> result : results) {
        assertThat(result.get()).isEqualTo(200);
      }
    } finally {
      pool.shutdownNow();
    }
    assertThat(count("alice.preference")).isEqualTo(1);
    JsonNode returns = get(alice, "/api/v1/investments/returns?to=2026-11");
    assertThat(returns.path("preference").path("referenceLabel").asString())
        .isIn("Primeira", "Segunda");
  }

  private Callable<Integer> attempt(Callable<Integer> call, CountDownLatch start) {
    return () -> {
      start.await();
      return call.call();
    };
  }

  private int put(AuthTestClient owner, String label, String rate) throws Exception {
    return owner
        .put(
            "/api/v1/investments/preferences",
            Map.of("referenceLabel", label, "referenceMonthlyRate", rate))
        .andReturn()
        .getResponse()
        .getStatus();
  }

  private org.springframework.test.web.servlet.ResultActions save(
      AuthTestClient owner, String label, String rate) throws Exception {
    return owner.put(
        "/api/v1/investments/preferences",
        Map.of("referenceLabel", label, "referenceMonthlyRate", rate));
  }

  private JsonNode get(AuthTestClient owner, String path) throws Exception {
    return json(
        owner.get(path).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }

  private int count(String username) {
    UUID userId =
        jdbcTemplate.queryForObject(
            "select id from app_user where username_display = ?", UUID.class, username);
    Integer count =
        jdbcTemplate.queryForObject(
            "select count(*) from investment_preference where user_id = ?", Integer.class, userId);
    return count == null ? 0 : count;
  }

  private int auditCount() {
    Integer count =
        jdbcTemplate.queryForObject(
            "select count(*) from audit_event where event_type = 'INVESTMENT_PREFERENCE_UPDATED'",
            Integer.class);
    return count == null ? 0 : count;
  }

  private List<String> auditMetadata() {
    return jdbcTemplate.queryForList(
        "select metadata::text from audit_event where event_type = 'INVESTMENT_PREFERENCE_UPDATED'",
        String.class);
  }
}
