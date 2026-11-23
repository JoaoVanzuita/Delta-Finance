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
import java.time.Instant;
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

/** Estados de ação, erro temporário e recuperação sem apagar dados. */
@AutoConfigureMockMvc
class ConnectionQualityStatesIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.quality.states";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-quality-states";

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
    PLUGGY.addItem("item-states", "Banco States", "UPDATED");
    PLUGGY.addAccount(
        "item-states",
        new AccountFixture(
            "acc-states", "BANK", "CHECKING_ACCOUNT", "Conta States", "300.00", null));
    PLUGGY.addTransaction(
        "acc-states",
        new TransactionFixture(
            "tx-states", "acc-states", "Mercado", "-15.00", "2026-11-20", "POSTED", null));
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
  }

  @Test
  void consentimentoExpiradoTemAcaoPropriaEDadosPreservados() throws Exception {
    PLUGGY.setItemConsentExpiresAt("item-states", Instant.now().minusSeconds(60));
    String connectionId = addConnection();

    JsonNode detail = quality(connectionId);
    assertThat(detail.path("summary").path("state").asString()).isEqualTo("ACTION_REQUIRED");
    assertThat(detail.path("summary").path("reasonCode").asString()).isEqualTo("CONSENT_EXPIRED");
    assertThat(detail.path("summary").path("action").asString())
        .isEqualTo("REAUTHORIZE_MEU_PLUGGY");
    assertThat(detail.path("summary").path("lastImportCompletedAt").isNull()).isTrue();
    assertThat(transactions().path("items")).isEmpty();
  }

  @Test
  void erroTemporarioNaoPedeCredencialEPreservaDados() throws Exception {
    String connectionId = addConnection();
    JsonNode before = quality(connectionId);
    String completedBefore = before.path("summary").path("lastImportCompletedAt").asString();
    assertThat(transactions().path("items")).hasSize(1);

    PLUGGY.failPath("/items/", 500, 1);
    syncAndProcess(connectionId);

    JsonNode failed = quality(connectionId);
    assertThat(failed.path("summary").path("state").asString()).isEqualTo("TEMPORARY_ERROR");
    assertThat(failed.path("summary").path("action").asString()).isEqualTo("WAIT_AUTOMATIC_RETRY");
    assertThat(failed.path("summary").path("actionRequired").asBoolean()).isFalse();
    assertThat(failed.path("summary").path("lastImportCompletedAt").asString())
        .isEqualTo(completedBefore);
    assertThat(transactions().path("items")).hasSize(1);
  }

  @Test
  void rateLimitProduzErroTemporario() throws Exception {
    String connectionId = addConnection();
    PLUGGY.failPath("/items/", 429, 1);

    syncAndProcess(connectionId);

    JsonNode detail = quality(connectionId);
    assertThat(detail.path("summary").path("state").asString()).isEqualTo("TEMPORARY_ERROR");
    assertThat(detail.path("summary").path("lastImportErrorCode").asString())
        .isEqualTo("RATE_LIMITED");
  }

  private String addConnection() throws Exception {
    String body =
        alice
            .post("/api/v1/connections", Map.of("itemId", "item-states"))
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

  private JsonNode transactions() throws Exception {
    return jsonMapper.readTree(
        alice
            .get("/api/v1/transactions")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private UUID userId() {
    return jdbcTemplate.queryForObject(
        "select id from app_user where username_normalized = ?", UUID.class, ALICE);
  }
}
