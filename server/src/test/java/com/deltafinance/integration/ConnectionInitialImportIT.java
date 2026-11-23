package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.connections.application.SyncJobService;
import com.deltafinance.integrations.infrastructure.ApiKeyCache;
import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PluggyStub.TransactionFixture;
import com.deltafinance.support.PostgresTestBase;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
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
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Importação inicial assíncrona (F02).
 *
 * <p>Com {@code enqueueInitialImport=true} a conexão é validada e persistida, o job {@code
 * SYNC_CONNECTION} é enfileirado e a resposta não importa dados. O worker existente processa a
 * importação e grava {@code SYNCED}; reprocessar não duplica dados. O caminho padrão continua
 * síncrono.
 */
@AutoConfigureMockMvc
class ConnectionInitialImportIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String USER = "alice.async";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-async";
  private static final String SECRET = "secret-alice-async";
  private static final String ITEM = "item-async";
  private static final String ACCOUNT = "acc-async";

  @DynamicPropertySource
  static void properties(DynamicPropertyRegistry registry) {
    registry.add("delta.pluggy.base-url", PLUGGY::baseUrl);
    registry.add("delta.pluggy.connection-limit", () -> 2);
    registry.add("delta.sync.scheduler-enabled", () -> false);
  }

  @AfterAll
  static void stopStub() {
    PLUGGY.stop();
  }

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;
  @Autowired private SyncJobService syncJobService;
  @Autowired private PluggyRateLimiter rateLimiter;
  @Autowired private ApiKeyCache apiKeyCache;

  private AuthTestClient user;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, SECRET);
    fixtures();

    user = new AuthTestClient(mockMvc, jsonMapper).csrf();
    user.register(USER, PASSWORD).login(USER, PASSWORD);
    user.put("/api/v1/integrations/pluggy", Map.of("clientId", CLIENT, "clientSecret", SECRET))
        .andExpect(status().isOk());
  }

  @Test
  void modoAssincronoRespondeSemImportarEProcessaJob() throws Exception {
    JsonNode created = json(postAsync(ITEM).andExpect(status().isCreated()).andReturn());

    assertThat(created.path("status").asString()).isEqualTo("ACTIVE");
    assertThat(created.path("accountCount").asInt()).isZero();
    assertThat(created.path("quality").path("state").asString()).isEqualTo("IMPORT_PENDING");
    assertThat(created.path("quality").path("coverageState").asString()).isEqualTo("UNKNOWN");
    assertThat(created.path("itemIdMasked").asString()).doesNotContain(ITEM);

    assertThat(itemsCount("/api/v1/accounts")).isZero();
    assertThat(itemsCount("/api/v1/transactions")).isZero();
    assertThat(syncJobService.pendingCount(userId())).isEqualTo(1);
    assertThat(count("sync_run")).isZero();

    assertThat(syncJobService.processNext("worker", "async-1")).isPresent();

    JsonNode connection = connections().path("items").get(0);
    assertThat(connection.path("status").asString()).isEqualTo("SYNCED");
    assertThat(connection.path("accountCount").asInt()).isEqualTo(1);
    assertThat(connection.path("quality").path("state").asString()).isNotEqualTo("IMPORT_PENDING");
    assertThat(itemsCount("/api/v1/accounts")).isEqualTo(1);
    assertThat(itemsCount("/api/v1/transactions")).isEqualTo(1);
    assertThat(count("sync_run")).isEqualTo(1);

    // Reprocessar/repetir não duplica contas, transações nem execuções.
    assertThat(syncJobService.processNext("worker", "async-2")).isEmpty();
    postAsync(ITEM).andExpect(status().isConflict());
    assertThat(itemsCount("/api/v1/accounts")).isEqualTo(1);
    assertThat(itemsCount("/api/v1/transactions")).isEqualTo(1);
    assertThat(count("sync_run")).isEqualTo(1);
  }

  @Test
  void modoPadraoContinuaSincrono() throws Exception {
    user.post("/api/v1/connections", Map.of("itemId", ITEM)).andExpect(status().isCreated());

    assertThat(itemsCount("/api/v1/accounts")).isEqualTo(1);
    assertThat(itemsCount("/api/v1/transactions")).isEqualTo(1);
    assertThat(syncJobService.pendingCount(userId())).isZero();
  }

  @Test
  void itemInvalidoOuMalformadoNaoCriaConexao() throws Exception {
    postAsync("item-inexistente").andExpect(status().isUnprocessableEntity());
    postAsync("item-de-outra-aplicacao").andExpect(status().isUnprocessableEntity());
    postAsync("   ").andExpect(status().isUnprocessableEntity());

    assertThat(itemsCount("/api/v1/connections")).isZero();
    assertThat(itemsCount("/api/v1/accounts")).isZero();
    assertThat(syncJobService.pendingCount(userId())).isZero();
  }

  @Test
  void credenciaisRecusadasNaoCriamConexaoNemImportam() throws Exception {
    // A configuração válida permanece, mas o provedor passa a recusá-la (secret rotacionado).
    JsonNode integration =
        json(user.get("/api/v1/integrations/pluggy").andExpect(status().isOk()).andReturn());
    PLUGGY.registerClient(CLIENT, "segredo-rotacionado");
    apiKeyCache.invalidate(UUID.fromString(integration.path("id").asString()));

    postAsync(ITEM)
        .andExpect(status().isBadGateway())
        .andExpect(jsonPath("$.code").value("PROVIDER_AUTH_FAILED"));
    assertThat(itemsCount("/api/v1/connections")).isZero();
    assertThat(itemsCount("/api/v1/accounts")).isZero();
  }

  @Test
  void provedorIndisponivelRetornaErroSanitizadoSemConexao() throws Exception {
    PLUGGY.failPath("/items", 503, 1);

    postAsync(ITEM).andExpect(status().isBadGateway()).andExpect(jsonPath("$.code").exists());
    assertThat(itemsCount("/api/v1/connections")).isZero();
    assertThat(itemsCount("/api/v1/accounts")).isZero();
  }

  @Test
  void duplicidadeNaoCriaSegundaConexao() throws Exception {
    user.post("/api/v1/connections", Map.of("itemId", ITEM)).andExpect(status().isCreated());

    postAsync(ITEM)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("ITEM_ALREADY_CONNECTED"));
    assertThat(itemsCount("/api/v1/connections")).isEqualTo(1);
  }

  @Test
  void limiteAtingidoNaoCriaConexao() throws Exception {
    PLUGGY.addItem("item-async-2", "Banco Async 2", "UPDATED");
    PLUGGY.addItem("item-async-3", "Banco Async 3", "UPDATED");

    postAsync(ITEM).andExpect(status().isCreated());
    postAsync("item-async-2").andExpect(status().isCreated());
    postAsync("item-async-3")
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("CONNECTION_LIMIT_REACHED"));

    assertThat(itemsCount("/api/v1/connections")).isEqualTo(2);
  }

  @Test
  void usuarioSemSessaoNaoCriaConexao() throws Exception {
    AuthTestClient anonymous = new AuthTestClient(mockMvc, jsonMapper).csrf();
    anonymous
        .post("/api/v1/connections?enqueueInitialImport=true", Map.of("itemId", ITEM))
        .andExpect(status().isUnauthorized());
    assertThat(count("pluggy_connection")).isZero();
  }

  @Test
  void itemValidoComConsentimentoExpiradoFicaEmAcaoNecessariaSemJob() throws Exception {
    PLUGGY.setItemConsentExpiresAt(ITEM, Instant.now().minusSeconds(120));

    JsonNode created = json(postAsync(ITEM).andExpect(status().isCreated()).andReturn());

    assertThat(created.path("status").asString()).isIn("AUTHORIZATION_EXPIRED", "ACTION_REQUIRED");
    assertThat(created.path("quality").path("state").asString()).isEqualTo("ACTION_REQUIRED");
    assertThat(syncJobService.pendingCount(userId())).isZero();
    assertThat(itemsCount("/api/v1/accounts")).isZero();
  }

  private org.springframework.test.web.servlet.ResultActions postAsync(String itemId)
      throws Exception {
    return user.post("/api/v1/connections?enqueueInitialImport=true", Map.of("itemId", itemId));
  }

  private void fixtures() {
    PLUGGY.addItem(ITEM, "Banco Async", "UPDATED");
    PLUGGY.setItemNextAutoSyncAt(ITEM, null);
    PLUGGY.setResourcesCollectedAt(ITEM, Instant.now().minusSeconds(600));
    PLUGGY.addAccount(
        ITEM,
        new AccountFixture(ACCOUNT, "BANK", "CHECKING_ACCOUNT", "Conta Async", "1000.00", null));
    PLUGGY.addTransaction(
        ACCOUNT,
        new TransactionFixture(
            "tx-async", ACCOUNT, "Mercado", "-25.00", "2026-11-20", "POSTED", "Mercado"));
    PLUGGY.setInvestmentResources(
        ITEM,
        List.of(Map.of("resourceId", "res-account", "type", "ACCOUNT", "status", "AVAILABLE")));
  }

  private JsonNode connections() throws Exception {
    return listJson("/api/v1/connections");
  }

  private JsonNode json(MvcResult result) throws Exception {
    return jsonMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
  }

  private JsonNode listJson(String path) throws Exception {
    return json(user.get(path).andExpect(status().isOk()).andReturn());
  }

  private int itemsCount(String path) throws Exception {
    return listJson(path).path("items").size();
  }

  private int count(String table) {
    return jdbcTemplate.queryForObject("select count(*) from " + table, Integer.class);
  }

  private UUID userId() {
    return jdbcTemplate.queryForObject(
        "select id from app_user where username_normalized = ?", UUID.class, USER);
  }
}

/**
 * Falha do enfileiramento depois da persistência: a conexão não pode ficar órfã em estado pronto.
 *
 * <p>Classe separada no mesmo arquivo porque substitui {@link SyncJobService} por um mock que falha
 * no enfileiramento; o restante do contexto é real.
 */
@AutoConfigureMockMvc
class ConnectionInitialImportEnqueueFailureIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String USER = "alice.enqueue";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-enqueue";

  @DynamicPropertySource
  static void properties(DynamicPropertyRegistry registry) {
    registry.add("delta.pluggy.base-url", PLUGGY::baseUrl);
    registry.add("delta.sync.scheduler-enabled", () -> false);
  }

  @AfterAll
  static void stopStub() {
    PLUGGY.stop();
  }

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;
  @MockitoBean private SyncJobService syncJobService;

  @Test
  void falhaAoEnfileirarNaoDeixaConexaoOrfa() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    PLUGGY.registerClient(CLIENT, "secret");
    PLUGGY.addItem("item-enqueue", "Banco Enqueue", "UPDATED");
    PLUGGY.addAccount(
        "item-enqueue",
        new AccountFixture("acc-enqueue", "BANK", "CHECKING_ACCOUNT", "Conta", "10.00", null));

    when(syncJobService.enqueueConnection(any(), any(), any(), any()))
        .thenThrow(new IllegalStateException("fila indisponível"));

    AuthTestClient user = new AuthTestClient(mockMvc, jsonMapper).csrf();
    user.register(USER, PASSWORD).login(USER, PASSWORD);
    user.put("/api/v1/integrations/pluggy", Map.of("clientId", CLIENT, "clientSecret", "secret"))
        .andExpect(status().isOk());

    user.post("/api/v1/connections?enqueueInitialImport=true", Map.of("itemId", "item-enqueue"))
        .andExpect(status().isInternalServerError());

    Integer connections =
        jdbcTemplate.queryForObject("select count(*) from pluggy_connection", Integer.class);
    assertThat(connections).isZero();
  }
}
