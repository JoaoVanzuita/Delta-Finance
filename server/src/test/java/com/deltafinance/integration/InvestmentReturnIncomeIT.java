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
import com.deltafinance.wealth.application.WealthSnapshotService;
import java.time.LocalDate;
import java.util.LinkedHashMap;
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

/** Paridade entre Proventos e Rendimento, moeda e atribuição de classe. */
@AutoConfigureMockMvc
class InvestmentReturnIncomeIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.returnincome";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-returnincome";
  private static final String ITEM = "item-returnincome";
  private static final String INCOME_CATEGORY = "Proceeds interests and dividends";
  private static final String BRL_INVESTMENT = "inv-brl";
  private static final String USD_INVESTMENT = "inv-usd";
  private static final String NOVEMBER_DATES = "?from=2026-11-01&to=2026-11-30";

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
  @Autowired private SyncJobService syncJobService;
  @Autowired private WealthSnapshotService snapshotService;

  private AuthTestClient alice;
  private UUID userId;
  private int syncs;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret");
    PLUGGY.addItem(ITEM, "Corretora", "UPDATED");
    PLUGGY.addAccount(
        ITEM,
        new AccountFixture("acc-bank", "BANK", "CHECKING_ACCOUNT", "Corretora", "0.00", null));
    PLUGGY.setInvestmentResources(
        ITEM,
        List.of(Map.of("resourceId", "r-1", "type", "VARIABLE_INCOME", "status", "AVAILABLE")));
    PLUGGY.setInvestments(
        ITEM,
        List.of(
            investment(BRL_INVESTMENT, "FII Alfa", "AAAA11", "1000.00", "BRL"),
            investment(USD_INVESTMENT, "ETF USD", "USDX", "500.00", "USD")));
    PLUGGY.addInvestmentTransaction(
        BRL_INVESTMENT, transaction("provider-brl", "INTEREST", "20.00", "2026-11-09"));
    PLUGGY.addInvestmentTransaction(
        USD_INVESTMENT, transaction("provider-usd", "INTEREST", "50.00", "2026-11-10"));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .put("/api/v1/integrations/pluggy", Map.of("clientId", CLIENT, "clientSecret", "secret"))
        .andExpect(status().isOk());
    alice.post("/api/v1/connections", Map.of("itemId", ITEM)).andExpect(status().isCreated());
    markInvestmentAccount();
    userId =
        jdbcTemplate.queryForObject(
            "select id from app_user where username_display = ?", UUID.class, ALICE);

    credit("bank-linked", "Rendimento AAAA11", "10.00", "2026-11-08", "acc-bank");
    credit("bank-duplicate", "Rendimento AAAA11", "20.00", "2026-11-09", "acc-bank");
    credit("bank-no-position", "Rendimento", "5.00", "2026-11-12", "acc-bank");
    credit("bank-equal-usd", "Rendimento AAAA11", "10.00", "2026-11-10", "acc-bank");
    sync();

    String holdingId = holdingId("AAAA11");
    alice
        .post(
            "/api/v1/investments/income",
            Map.of(
                "providerInvestmentId", holdingId,
                "incomeType", "DIVIDEND",
                "incomeDate", "2026-11-11",
                "amount", "7.00",
                "description", "Provento manual"))
        .andExpect(status().isCreated());

    snapshotService.captureScheduled(userId, LocalDate.parse("2026-10-31"));
    snapshotService.captureScheduled(userId, LocalDate.parse("2026-11-30"));
  }

  @Test
  void rendimentoEProventosFechamAoCentavoNoMesmoRecorteEmReais() throws Exception {
    JsonNode income = get(alice, "/api/v1/investments/income" + NOVEMBER_DATES);
    JsonNode series = get(alice, "/api/v1/investments/returns?from=2026-11&to=2026-11");
    JsonNode november = month(series, "2026-11");

    assertThat(income.path("total").asString()).isEqualTo("52.00");
    assertThat(november.path("income").asString()).isEqualTo(income.path("total").asString());
    assertThat(november.path("startValue").asString()).isEqualTo("1000.00");
    assertThat(november.path("endValue").asString()).isEqualTo("1000.00");
  }

  @Test
  void jurosEstrangeiroNaoEntraNoTotalBrlNemSuprimeUmCreditoBrlDeMesmoValor() throws Exception {
    JsonNode income = get(alice, "/api/v1/investments/income" + NOVEMBER_DATES);

    for (JsonNode item : income.path("items")) {
      assertThat(item.path("amount").asString()).isNotEqualTo("50.00");
    }
    assertThat(income.path("total").asString()).isEqualTo("52.00");
  }

  @Test
  void creditoSemPosicaoEntraNoTotalEFicaDeForaDoFiltroDeClasse() throws Exception {
    JsonNode all = get(alice, "/api/v1/investments/returns?from=2026-11&to=2026-11");
    JsonNode fii = get(alice, "/api/v1/investments/returns?from=2026-11&to=2026-11&assetClass=FII");

    assertThat(month(all, "2026-11").path("income").asString()).isEqualTo("52.00");
    JsonNode filtered = month(fii, "2026-11");
    assertThat(filtered.path("income").asString()).isEqualTo("47.00");
    assertThat(filtered.path("reasons").toString()).contains("CLASS_UNATTRIBUTED");
    assertThat(filtered.path("quality").asString()).isEqualTo("PARTIAL");
  }

  private void markInvestmentAccount() throws Exception {
    JsonNode accounts = get(alice, "/api/v1/accounts");
    String id = accounts.path("items").get(0).path("id").asString();
    alice
        .put("/api/v1/accounts/" + id + "/investment", Map.of("investmentAccount", true))
        .andExpect(status().isOk());
  }

  private void credit(String id, String description, String amount, String date, String account) {
    PLUGGY.addTransaction(
        account,
        new TransactionFixture(id, account, description, amount, date, "POSTED", INCOME_CATEGORY));
  }

  private String holdingId(String code) throws Exception {
    for (JsonNode holding : get(alice, "/api/v1/investments/holdings").path("items")) {
      if (code.equals(holding.path("code").asString())) {
        return holding.path("id").asString();
      }
    }
    throw new AssertionError("Posição não encontrada: " + code);
  }

  private void sync() throws Exception {
    rateLimiter.reset();
    String connectionId =
        get(alice, "/api/v1/connections").path("items").get(0).path("id").asString();
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "return-income-" + syncs++);
  }

  private JsonNode get(AuthTestClient owner, String path) throws Exception {
    return json(
        owner.get(path).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }

  private static JsonNode month(JsonNode series, String month) {
    for (JsonNode value : series.path("months")) {
      if (month.equals(value.path("month").asString())) {
        return value;
      }
    }
    throw new AssertionError("Mês ausente: " + month);
  }

  private static Map<String, Object> investment(
      String id, String name, String code, String balance, String currency) {
    Map<String, Object> value = new LinkedHashMap<>();
    value.put("id", id);
    value.put("name", name);
    value.put("code", code);
    value.put("type", "EQUITY");
    value.put("subtype", "REAL_ESTATE_FUND");
    value.put("status", "ACTIVE");
    value.put("currencyCode", currency);
    value.put("balance", balance);
    value.put("quantity", "10");
    value.put("value", "100.00");
    value.put("amount", balance);
    value.put("date", "2026-11-15");
    value.put("updatedAt", "2026-11-15T12:00:00Z");
    return value;
  }

  private static Map<String, Object> transaction(
      String id, String type, String amount, String date) {
    Map<String, Object> value = new LinkedHashMap<>();
    value.put("id", id);
    value.put("type", type);
    value.put("movementType", "CREDIT");
    value.put("amount", amount);
    value.put("netAmount", amount);
    value.put("quantity", "0");
    value.put("value", amount);
    value.put("date", date);
    value.put("tradeDate", date);
    value.put("description", "Rendimento");
    value.put("expenses", Map.of());
    return value;
  }
}
