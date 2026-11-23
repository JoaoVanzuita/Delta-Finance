package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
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
import java.util.UUID;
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

/** Falha, vazio e parcial preservam contas, transações e a última conclusão local. */
@AutoConfigureMockMvc
class ConnectionQualityPreservationIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.quality.preserve";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-quality-preserve";

  @DynamicPropertySource
  static void properties(DynamicPropertyRegistry registry) {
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

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret-alice");
    PLUGGY.addItem("item-preserve", "Banco Preserve", "UPDATED");
    PLUGGY.addAccount(
        "item-preserve",
        new AccountFixture(
            "acc-preserve", "BANK", "CHECKING_ACCOUNT", "Conta Preserve", "900.00", null));
    PLUGGY.addTransaction(
        "acc-preserve",
        new TransactionFixture(
            "tx-preserve", "acc-preserve", "Mercado", "-25.00", "2026-11-20", "POSTED", null));
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
  }

  @Test
  void falhaDoProvedorPreservaDadosEConclusaoAnterior() throws Exception {
    String connectionId = addConnection();
    String completedBefore =
        quality(connectionId).path("summary").path("lastImportCompletedAt").asString();
    assertThat(accounts().path("items")).hasSize(1);
    assertThat(transactions().path("items")).hasSize(1);

    PLUGGY.failPath("/items/", 500, 1);
    syncAndProcess(connectionId);

    JsonNode quality = quality(connectionId).path("summary");
    assertThat(quality.path("state").asString()).isEqualTo("TEMPORARY_ERROR");
    assertThat(quality.path("lastImportCompletedAt").asString()).isEqualTo(completedBefore);
    assertThat(quality.path("providerLastUpdatedAt").isNull()).isFalse();
    assertThat(accounts().path("items")).hasSize(1);
    assertThat(transactions().path("items")).hasSize(1);
  }

  @Test
  void listaVaziaDeTransacoesNaoRemoveHistorico() throws Exception {
    String connectionId = addConnection();
    PLUGGY.setTransactions("acc-preserve", List.of());
    syncAndProcess(connectionId);

    assertThat(transactions().path("items")).hasSize(1);
    JsonNode quality = quality(connectionId).path("summary");
    assertThat(quality.path("state").asString()).isIn("NO_DATA", "UNKNOWN", "POSSIBLY_OUTDATED");
    assertThat(quality.path("lastImportCompletedStatus").asString()).isEqualTo("EMPTY");
  }

  private String addConnection() throws Exception {
    String body =
        alice
            .post("/api/v1/connections", Map.of("itemId", "item-preserve"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return jsonMapper.readTree(body).path("id").asString();
  }

  private void syncAndProcess(String connectionId) throws Exception {
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    java.util.Optional<UUID> processed = syncJobService.processNext("worker", "corr");
    assertThat(processed.isPresent() || syncJobService.pendingCount(userId()) > 0).isTrue();
  }

  private JsonNode quality(String connectionId) throws Exception {
    return jsonMapper.readTree(
        alice
            .get("/api/v1/connections/" + connectionId + "/quality")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode accounts() throws Exception {
    return json(
        alice
            .get("/api/v1/accounts")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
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

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }

  private UUID userId() {
    return jdbcTemplate.queryForObject(
        "select id from app_user where username_normalized = ?", UUID.class, ALICE);
  }
}
