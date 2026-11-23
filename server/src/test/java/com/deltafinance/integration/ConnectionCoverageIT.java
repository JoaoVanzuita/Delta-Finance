package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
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

/** Cobertura por produto baseada em recursos, preservando saúde da conexão. */
@AutoConfigureMockMvc
class ConnectionCoverageIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.coverage";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-coverage";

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

  private AuthTestClient alice;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret-alice");
    PLUGGY.addItem("item-coverage", "Banco Coverage", "UPDATED");
    PLUGGY.addAccount(
        "item-coverage",
        new AccountFixture(
            "acc-coverage", "BANK", "CHECKING_ACCOUNT", "Conta Coverage", "100.00", null));
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
  }

  @Test
  void produtoPendenteExigeAcaoSemDerrubarConexao() throws Exception {
    PLUGGY.setInvestmentResources(
        "item-coverage",
        List.of(
            Map.of("resourceId", "acc", "type", "ACCOUNT", "status", "AVAILABLE"),
            Map.of(
                "resourceId",
                "card",
                "type",
                "CREDIT_CARD_ACCOUNT",
                "status",
                "PENDING_AUTHORISATION")));
    String connectionId = addConnection();

    JsonNode detail = detail(connectionId);
    JsonNode accounts = product(detail, "ACCOUNTS");
    JsonNode cards = product(detail, "CREDIT_CARDS");

    assertThat(accounts.path("originAvailability").asString()).isEqualTo("AVAILABLE");
    assertThat(cards.path("originAvailability").asString()).isEqualTo("PENDING_AUTHORIZATION");
    assertThat(detail.path("summary").path("state").asString()).isEqualTo("ACTION_REQUIRED");
    assertThat(detail.path("summary").path("action").asString()).isEqualTo("AUTHORIZE_AT_BANK");
    assertThat(detail.path("summary").path("coverageState").asString()).isEqualTo("PARTIAL");

    JsonNode connection = connection(connectionId);
    assertThat(connection.path("status").asString()).isEqualTo("SYNCED");
    assertThat(connection.path("quality").path("state").asString()).isEqualTo("ACTION_REQUIRED");
  }

  @Test
  void listaVaziaSemResourcesCollectedAtFicaDesconhecida() throws Exception {
    PLUGGY.setInvestmentResources("item-coverage", List.of());
    PLUGGY.setResourcesCollectedAt("item-coverage", null);
    PLUGGY.addTransaction(
        "acc-coverage",
        new PluggyStub.TransactionFixture(
            "tx-coverage", "acc-coverage", "Padaria", "-5.00", "2026-11-20", "POSTED", null));
    String connectionId = addConnection();

    JsonNode detail = detail(connectionId);
    assertThat(product(detail, "ACCOUNTS").path("originAvailability").asString())
        .isEqualTo("UNKNOWN");
    assertThat(detail.path("summary").path("coverageState").asString()).isEqualTo("UNKNOWN");
    assertThat(detail.path("summary").path("state").asString()).isEqualTo("UNKNOWN");
    assertThat(detail.path("summary").path("reasonCode").asString()).isEqualTo("COVERAGE_UNKNOWN");
  }

  private String addConnection() throws Exception {
    String body =
        alice
            .post("/api/v1/connections", Map.of("itemId", "item-coverage"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return jsonMapper.readTree(body).path("id").asString();
  }

  private JsonNode detail(String connectionId) throws Exception {
    return jsonMapper.readTree(
        alice
            .get("/api/v1/connections/" + connectionId + "/quality")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode connection(String connectionId) throws Exception {
    JsonNode page =
        jsonMapper.readTree(
            alice
                .get("/api/v1/connections")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    for (JsonNode item : page.path("items")) {
      if (connectionId.equals(item.path("id").asString())) {
        return item;
      }
    }
    return jsonMapper.valueToTree(Map.of());
  }

  private static JsonNode product(JsonNode detail, String product) {
    for (JsonNode item : detail.path("products")) {
      if (product.equals(item.path("product").asString())) {
        return item;
      }
    }
    return detail.path("products").get(0);
  }
}
