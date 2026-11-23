package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.connections.application.SyncJobService;
import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PostgresTestBase;
import java.time.Instant;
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

/** Três referências temporais e resumo de qualidade sem inventar datas. */
@AutoConfigureMockMvc
class ConnectionQualityIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.quality";
  private static final String BOB = "bob.quality";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-quality";
  private static final Instant PROVIDER_UPDATED = Instant.now().minusSeconds(3600);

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
  @Autowired private PluggyRateLimiter rateLimiter;
  @Autowired private SyncJobService syncJobService;

  private AuthTestClient alice;
  private String connectionId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret-alice");
    PLUGGY.addItem("item-quality", "Banco Quality", "UPDATED");
    PLUGGY.setItemLastUpdatedAt("item-quality", PROVIDER_UPDATED);
    PLUGGY.setItemNextAutoSyncAt("item-quality", null);
    PLUGGY.setResourcesCollectedAt("item-quality", PROVIDER_UPDATED.minusSeconds(600));
    PLUGGY.addAccount(
        "item-quality",
        new AccountFixture(
            "acc-quality", "BANK", "CHECKING_ACCOUNT", "Conta Quality", "500.00", null));
    PLUGGY.addTransaction(
        "acc-quality",
        new PluggyStub.TransactionFixture(
            "tx-quality", "acc-quality", "Mercado", "-10.00", "2026-11-20", "POSTED", null));
    PLUGGY.setInvestmentResources(
        "item-quality",
        List.of(Map.of("resourceId", "res-account", "type", "ACCOUNT", "status", "AVAILABLE")));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
    connectionId =
        jsonMapper
            .readTree(
                alice
                    .post("/api/v1/connections", Map.of("itemId", "item-quality"))
                    .andExpect(status().isCreated())
                    .andReturn()
                    .getResponse()
                    .getContentAsString())
            .path("id")
            .asString();
  }

  @Test
  void listaEDetalheExibemTresTemposENextAutoSyncNulo() throws Exception {
    JsonNode connection = connections().path("items").get(0).path("quality");

    assertThat(Instant.parse(connection.path("providerLastUpdatedAt").asString()).toEpochMilli())
        .isEqualTo(PROVIDER_UPDATED.toEpochMilli());
    assertThat(connection.path("metadataCheckedAt").isNull()).isFalse();
    assertThat(connection.path("lastImportCompletedAt").isNull()).isFalse();
    assertThat(connection.path("nextAutoSyncAt").isNull()).isTrue();
    assertThat(connection.path("state").asString()).isEqualTo("UPDATED");

    JsonNode detail = json(alice.get("/api/v1/connections/" + connectionId + "/quality"));
    assertThat(
            Instant.parse(detail.path("summary").path("providerLastUpdatedAt").asString())
                .toEpochMilli())
        .isEqualTo(PROVIDER_UPDATED.toEpochMilli());
    assertThat(detail.path("products")).hasSize(4);
    assertThat(detail.path("products").get(0).path("product").asString()).isEqualTo("ACCOUNTS");
    assertThat(detail.path("products").get(0).path("originAvailability").asString())
        .isEqualTo("AVAILABLE");
    assertThat(detail.path("products").get(2).path("product").asString()).isEqualTo("TRANSACTIONS");
    assertThat(detail.path("products").get(2).path("originAvailability").asString())
        .isEqualTo("NOT_APPLICABLE");
    assertThat(detail.path("products").get(2).path("observedAt").isNull()).isTrue();
  }

  @Test
  void conexaoCriadaAssincronamenteExpoeQualidadePendenteEConclui() throws Exception {
    PLUGGY.addItem("item-quality-async", "Banco Async", "UPDATED");
    PLUGGY.setItemNextAutoSyncAt("item-quality-async", null);
    PLUGGY.addAccount(
        "item-quality-async",
        new AccountFixture(
            "acc-quality-async", "BANK", "CHECKING_ACCOUNT", "Conta Async", "10.00", null));

    JsonNode created =
        json(
            alice
                .post(
                    "/api/v1/connections?enqueueInitialImport=true",
                    Map.of("itemId", "item-quality-async"))
                .andExpect(status().isCreated()));
    String asyncId = created.path("id").asString();

    assertThat(created.path("status").asString()).isEqualTo("ACTIVE");
    assertThat(created.path("accountCount").asInt()).isZero();
    assertThat(created.path("quality").path("state").asString()).isEqualTo("IMPORT_PENDING");
    assertThat(syncJobService.pendingCount(userId())).isGreaterThan(0);

    JsonNode pending =
        json(alice.get("/api/v1/connections/" + asyncId + "/quality")).path("summary");
    assertThat(pending.path("state").asString()).isEqualTo("IMPORT_PENDING");

    syncJobService.processNext("worker", "async-quality");

    JsonNode done = json(alice.get("/api/v1/connections/" + asyncId + "/quality")).path("summary");
    assertThat(done.path("state").asString()).isNotEqualTo("IMPORT_PENDING");
    assertThat(done.path("lastImportCompletedAt").isNull()).isFalse();
    assertThat(done.toString()).doesNotContain("item-quality-async");

    JsonNode connection = json(alice.get("/api/v1/connections")).path("items");
    String body = connection.toString();
    assertThat(body).doesNotContain("item-quality-async");
  }

  @Test
  void outroUsuarioNaoLeQualidadeDaConexao() throws Exception {
    AuthTestClient bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);

    bob.get("/api/v1/connections/" + connectionId + "/quality").andExpect(status().isNotFound());
  }

  private JsonNode connections() throws Exception {
    return json(alice.get("/api/v1/connections"));
  }

  @Test
  void nextAutoSyncNuloExplicitoLimpaDataAnterior() throws Exception {
    Instant future = Instant.now().plusSeconds(3600);
    PLUGGY.setItemNextAutoSyncAt("item-quality", future);
    syncAndProcess();
    assertThat(Instant.parse(connectionQuality().path("nextAutoSyncAt").asString()).toEpochMilli())
        .isEqualTo(future.toEpochMilli());

    PLUGGY.setItemNextAutoSyncAt("item-quality", null);
    syncAndProcess();

    assertThat(connectionQuality().path("nextAutoSyncAt").isNull()).isTrue();
  }

  @Test
  void proximoAutoSyncAusentePreservaValorConhecido() throws Exception {
    Instant future = Instant.now().plusSeconds(7200);
    PLUGGY.setItemNextAutoSyncAt("item-quality", future);
    syncAndProcess();

    PLUGGY.setItemNextAutoSyncAtAbsent("item-quality", true);
    syncAndProcess();

    assertThat(Instant.parse(connectionQuality().path("nextAutoSyncAt").asString()).toEpochMilli())
        .isEqualTo(future.toEpochMilli());
  }

  private JsonNode connectionQuality() throws Exception {
    return json(alice.get("/api/v1/connections/" + connectionId + "/quality")).path("summary");
  }

  private void syncAndProcess() throws Exception {
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    java.util.Optional<java.util.UUID> processed = syncJobService.processNext("worker", "corr");
    assertThat(processed.isPresent() || syncJobService.pendingCount(userId()) > 0).isTrue();
  }

  private java.util.UUID userId() {
    return jdbcTemplate.queryForObject(
        "select id from app_user where username_normalized = ?", java.util.UUID.class, ALICE);
  }

  private JsonNode json(org.springframework.test.web.servlet.ResultActions actions)
      throws Exception {
    return jsonMapper.readTree(actions.andReturn().getResponse().getContentAsString());
  }
}
