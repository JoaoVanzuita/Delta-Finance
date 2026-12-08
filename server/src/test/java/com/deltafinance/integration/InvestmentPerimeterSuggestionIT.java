package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PostgresTestBase;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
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

/** Sugestão de conta do perímetro: cobertura verificada, candidatas e isolamento. */
@AutoConfigureMockMvc
class InvestmentPerimeterSuggestionIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.perimeter";
  private static final String BOB = "bob.perimeter";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final List<Map<String, Object>> AVAILABLE_RESOURCE =
      List.of(Map.of("resourceId", "r-1", "type", "VARIABLE_INCOME", "status", "AVAILABLE"));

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

  private AuthTestClient alice;
  private AuthTestClient bob;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    alice = owner(ALICE, "alice");
    bob = owner(BOB, "bob");
  }

  @Test
  void sugereSomenteContasBancariasImportadasEAtivasDaConexaoVerificada() throws Exception {
    String main = "item-main";
    PLUGGY.registerClient("client-main", "secret-main");
    PLUGGY.addItem(main, "Corretora", "UPDATED");
    PLUGGY.setInvestmentResources(main, AVAILABLE_RESOURCE);
    PLUGGY.setAccounts(
        main,
        List.of(
            bank("acc-main-1", "Conta Um"),
            bank("acc-main-2", "Conta Dois"),
            new AccountFixture("acc-card", "CREDIT", "CREDIT_CARD", "Cartão", "0.00", null)));
    connect(alice, main, "client-main", "secret-main");
    alice
        .post(
            "/api/v1/accounts",
            Map.of(
                "type", "CASH",
                "alias", "Carteira manual",
                "referenceBalance", "10.00",
                "referenceDate", "2026-10-01T12:00:00Z"))
        .andExpect(status().isCreated());

    JsonNode suggestions = suggestions(alice);

    assertThat(suggestions.path("items")).hasSize(1);
    JsonNode group = suggestions.path("items").get(0);
    assertThat(group.path("accounts")).hasSize(2);
    List<String> names = new java.util.ArrayList<>();
    group.path("accounts").forEach(account -> names.add(account.path("displayName").asString()));
    assertThat(names).containsExactlyInAnyOrder("Conta Um", "Conta Dois");

    String card = accountId(alice, "Cartão");
    String manual = accountId(alice, "Carteira manual");
    assertThat(accountIds(suggestions)).doesNotContain(card, manual);
  }

  @Test
  void contaInativaNaoApareceEJaConfiguradaEliminaOGrupo() throws Exception {
    String inactiveItem = "item-inactive";
    PLUGGY.registerClient("client-inactive", "secret-inactive");
    PLUGGY.addItem(inactiveItem, "Corretora", "UPDATED");
    PLUGGY.setInvestmentResources(inactiveItem, AVAILABLE_RESOURCE);
    PLUGGY.setAccounts(
        inactiveItem,
        List.of(bank("acc-active", "Conta Ativa"), bank("acc-inactive", "Conta Inativa")));
    connect(alice, inactiveItem, "client-inactive", "secret-inactive");
    jdbcTemplate.update(
        "update financial_account set status = 'INACTIVE' where id = ?",
        UUID.fromString(accountId(alice, "Conta Inativa")));

    JsonNode suggestions = suggestions(alice);
    assertThat(accountIds(suggestions)).contains(accountId(alice, "Conta Ativa"));
    assertThat(accountIds(suggestions)).doesNotContain(accountId(alice, "Conta Inativa"));

    String configuredItem = "item-configured";
    PLUGGY.registerClient("client-configured", "secret-configured");
    PLUGGY.addItem(configuredItem, "Corretora", "UPDATED");
    PLUGGY.setInvestmentResources(configuredItem, AVAILABLE_RESOURCE);
    PLUGGY.setAccounts(configuredItem, List.of(bank("acc-configured", "Conta Marcada")));
    connect(alice, configuredItem, "client-configured", "secret-configured");
    String configured = accountId(alice, "Conta Marcada");
    alice
        .put("/api/v1/accounts/" + configured + "/investment", Map.of("investmentAccount", true))
        .andExpect(status().isOk());

    assertThat(accountIds(suggestions(alice))).doesNotContain(configured);
  }

  @Test
  void coberturaNaoVerificadaOuSemRecursosNaoSugere() throws Exception {
    Map<String, String> scopes =
        Map.of(
            "UNKNOWN", "item-unknown",
            "ERROR", "item-error",
            "NOT_SHARED", "item-not-shared",
            "PENDING_AUTHORIZATION", "item-pending");
    for (Map.Entry<String, String> entry : scopes.entrySet()) {
      String item = entry.getValue();
      PLUGGY.registerClient("client-" + item, "secret-" + item);
      PLUGGY.addItem(item, "Corretora", "UPDATED");
      PLUGGY.setInvestmentResources(item, AVAILABLE_RESOURCE);
      PLUGGY.setAccounts(item, List.of(bank("acc-" + item, "Conta " + entry.getKey())));
      String connection = connect(alice, item, "client-" + item, "secret-" + item);
      jdbcTemplate.update(
          "update provider_investment_sync set scope = ? where connection_id = ?",
          entry.getKey(),
          UUID.fromString(connection));
    }

    String noResources = "item-no-resources";
    PLUGGY.registerClient("client-no-resources", "secret-no-resources");
    PLUGGY.addItem(noResources, "Corretora", "UPDATED");
    PLUGGY.setInvestmentResources(noResources, List.of());
    PLUGGY.setAccounts(noResources, List.of(bank("acc-nores", "Conta Sem Recurso")));
    connect(alice, noResources, "client-no-resources", "secret-no-resources");

    assertThat(suggestions(alice).path("items")).isEmpty();
  }

  @Test
  void doisTitularesNaoCompartilhamSugestoesEConfirmacaoAlheiaRetorna404() throws Exception {
    String aliceItem = "item-alice";
    PLUGGY.registerClient("client-ap", "secret-ap");
    PLUGGY.addItem(aliceItem, "Corretora", "UPDATED");
    PLUGGY.setInvestmentResources(aliceItem, AVAILABLE_RESOURCE);
    PLUGGY.setAccounts(aliceItem, List.of(bank("acc-ap", "Conta Alice")));
    connect(alice, aliceItem, "client-ap", "secret-ap");

    String bobItem = "item-bob";
    PLUGGY.registerClient("client-bp", "secret-bp");
    PLUGGY.addItem(bobItem, "Corretora", "UPDATED");
    PLUGGY.setInvestmentResources(bobItem, AVAILABLE_RESOURCE);
    PLUGGY.setAccounts(bobItem, List.of(bank("acc-bp", "Conta Bob")));
    connect(bob, bobItem, "client-bp", "secret-bp");

    JsonNode aliceSuggestions = suggestions(alice);
    JsonNode bobSuggestions = suggestions(bob);
    assertThat(aliceSuggestions.toString()).contains("Conta Alice").doesNotContain("Conta Bob");
    assertThat(bobSuggestions.toString()).contains("Conta Bob").doesNotContain("Conta Alice");

    String bobAccount = accountId(bob, "Conta Bob");
    alice
        .put("/api/v1/accounts/" + bobAccount + "/investment", Map.of("investmentAccount", true))
        .andExpect(status().isNotFound());
    alice
        .put(
            "/api/v1/accounts/" + UUID.randomUUID() + "/investment",
            Map.of("investmentAccount", true))
        .andExpect(status().isNotFound());

    String aliceAccount = accountId(alice, "Conta Alice");
    alice
        .put("/api/v1/accounts/" + aliceAccount + "/investment", Map.of("investmentAccount", true))
        .andExpect(status().isOk());
    assertThat(suggestions(alice).path("items")).isEmpty();

    alice
        .put("/api/v1/accounts/" + aliceAccount + "/investment", Map.of("investmentAccount", false))
        .andExpect(status().isOk());
    assertThat(suggestions(alice).path("items")).hasSize(1);
  }

  private AuthTestClient owner(String username, String suffix) throws Exception {
    AuthTestClient client = new AuthTestClient(mockMvc, jsonMapper).csrf();
    client.register(username, PASSWORD).login(username, PASSWORD);
    return client;
  }

  private String connect(AuthTestClient owner, String item, String clientId, String secret)
      throws Exception {
    Set<String> before = connectionIds(owner);
    owner
        .put("/api/v1/integrations/pluggy", Map.of("clientId", clientId, "clientSecret", secret))
        .andExpect(status().isOk());
    owner.post("/api/v1/connections", Map.of("itemId", item)).andExpect(status().isCreated());
    Set<String> after = connectionIds(owner);
    after.removeAll(before);
    assertThat(after).hasSize(1);
    return after.iterator().next();
  }

  private Set<String> connectionIds(AuthTestClient owner) throws Exception {
    Set<String> ids = new LinkedHashSet<>();
    for (JsonNode connection : get(owner, "/api/v1/connections").path("items")) {
      ids.add(connection.path("id").asString());
    }
    return ids;
  }

  private JsonNode suggestions(AuthTestClient owner) throws Exception {
    return get(owner, "/api/v1/investments/perimeter-suggestions");
  }

  private String accountId(AuthTestClient owner, String alias) throws Exception {
    for (JsonNode account : get(owner, "/api/v1/accounts").path("items")) {
      if (alias.equals(account.path("alias").asString())) {
        return account.path("id").asString();
      }
    }
    throw new AssertionError("Conta não encontrada: " + alias);
  }

  private static Set<String> accountIds(JsonNode suggestions) {
    Set<String> ids = new LinkedHashSet<>();
    for (JsonNode group : suggestions.path("items")) {
      for (JsonNode account : group.path("accounts")) {
        ids.add(account.path("accountId").asString());
      }
    }
    return ids;
  }

  private JsonNode get(AuthTestClient owner, String path) throws Exception {
    return json(
        owner.get(path).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }

  private static AccountFixture bank(String id, String name) {
    return new AccountFixture(id, "BANK", "CHECKING_ACCOUNT", name, "10.00", null);
  }
}
