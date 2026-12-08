package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.connections.application.SyncJobService;
import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PostgresTestBase;
import com.deltafinance.support.QueryCountingDataSourceConfig;
import com.deltafinance.wealth.application.WealthSnapshotService;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import net.ttddyy.dsproxy.QueryCountHolder;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Série mensal de rendimento: Dietz, cobertura, referência e isolamento. */
@AutoConfigureMockMvc
@Import(QueryCountingDataSourceConfig.class)
class InvestmentReturnIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.returns";
  private static final String BOB = "bob.returns";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-returns";
  private static final String ITEM = "item-returns";
  private static final String INVESTMENT = "inv-returns";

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
  private UUID aliceId;
  private AuthTestClient bob;
  private int syncs;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret-returns");
    PLUGGY.addItem(ITEM, "Corretora", "UPDATED");
    PLUGGY.setInvestmentResources(
        ITEM,
        List.of(Map.of("resourceId", "r-1", "type", "VARIABLE_INCOME", "status", "AVAILABLE")));
    PLUGGY.setInvestments(
        ITEM, List.of(investment(INVESTMENT, "FII Alfa", "AAAA11", "50000.00", "500", "BRL")));
    PLUGGY.addInvestmentTransaction(
        INVESTMENT, transaction("income-1", "INTEREST", "400.00", "2026-11-15", "Rendimento"));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-returns"))
        .andExpect(status().isOk());
    alice.post("/api/v1/connections", Map.of("itemId", ITEM)).andExpect(status().isCreated());
    aliceId =
        jdbcTemplate.queryForObject(
            "select id from app_user where username_display = ?", UUID.class, ALICE);
  }

  @Test
  void exemploDeNovembroFechaEmQuatrocentosEZeroPontoOitenta() throws Exception {
    snapshots("2026-09-30", "2026-10-31", "2026-11-30");

    JsonNode series = returns(alice, "?from=2026-11&to=2026-11");
    JsonNode november = month(series, "2026-11");

    assertThat(series.path("currency").asString()).isEqualTo("BRL");
    assertThat(series.path("from").asString()).isEqualTo("2026-11");
    assertThat(november.path("startValue").asString()).isEqualTo("50000.00");
    assertThat(november.path("endValue").asString()).isEqualTo("50000.00");
    assertThat(november.path("netApplied").asString()).isEqualTo("0.00");
    assertThat(november.path("income").asString()).isEqualTo("400.00");
    assertThat(november.path("appreciation").asString()).isEqualTo("0.00");
    assertThat(november.path("gain").asString()).isEqualTo("400.00");
    assertThat(november.path("rate").asString()).isEqualTo("0.800000");
    assertThat(november.path("quality").asString()).isEqualTo("COMPLETE");
    assertThat(november.path("reasons")).isEmpty();
    assertThat(series.path("accumulated").path("from").asString()).isEqualTo("2026-11");
    assertThat(series.path("accumulated").path("rate").asString()).isEqualTo("0.800000");
  }

  @Test
  void aporteNoMeioDoMesUsaCapitalPonderado() throws Exception {
    snapshots("2026-10-31");
    PLUGGY.setInvestments(
        ITEM, List.of(investment(INVESTMENT, "FII Alfa", "AAAA11", "60550.00", "605", "BRL")));
    PLUGGY.setInvestmentTransactions(
        INVESTMENT, List.of(transaction("buy-1", "BUY", "10000.00", "2026-11-15", "Aplicação")));
    sync();
    snapshots("2026-11-30");

    JsonNode november = month(returns(alice, "?from=2026-11&to=2026-11"), "2026-11");

    assertThat(november.path("startValue").asString()).isEqualTo("50000.00");
    assertThat(november.path("endValue").asString()).isEqualTo("60550.00");
    assertThat(november.path("netApplied").asString()).isEqualTo("10000.00");
    assertThat(november.path("appreciation").asString()).isEqualTo("550.00");
    assertThat(november.path("gain").asString()).isEqualTo("550.00");
    assertThat(november.path("rate").asString()).isEqualTo("1.000000");
  }

  @Test
  void resgateTotalProduzZeroConhecido() throws Exception {
    snapshots("2026-10-31");
    PLUGGY.setInvestments(
        ITEM, List.of(investment(INVESTMENT, "FII Alfa", "AAAA11", "0.00", "0", "BRL")));
    PLUGGY.setInvestmentTransactions(
        INVESTMENT, List.of(transaction("sell-1", "SELL", "50000.00", "2026-11-30", "Resgate")));
    sync();
    snapshots("2026-11-30");

    JsonNode november = month(returns(alice, "?from=2026-11&to=2026-11"), "2026-11");

    assertThat(november.path("netApplied").asString()).isEqualTo("-50000.00");
    assertThat(november.path("endValue").asString()).isEqualTo("0.00");
    assertThat(november.path("gain").asString()).isEqualTo("0.00");
    assertThat(november.path("rate").asString()).isEqualTo("0.000000");
    assertThat(november.path("rate").isNull()).isFalse();
  }

  @Test
  void baseInicialZeroMantemGanhoETaxaIndisponivel() throws Exception {
    PLUGGY.setInvestments(
        ITEM, List.of(investment(INVESTMENT, "FII Alfa", "AAAA11", "0.00", "0", "BRL")));
    sync();
    snapshots("2026-10-31");
    PLUGGY.setInvestments(
        ITEM, List.of(investment(INVESTMENT, "FII Alfa", "AAAA11", "1020.00", "102", "BRL")));
    PLUGGY.setInvestmentTransactions(
        INVESTMENT, List.of(transaction("buy-zero", "BUY", "1000.00", "2026-11-05", "Aplicação")));
    sync();
    snapshots("2026-11-30");

    JsonNode november = month(returns(alice, "?from=2026-11&to=2026-11"), "2026-11");

    assertThat(november.path("startValue").asString()).isEqualTo("0.00");
    assertThat(november.path("gain").asString()).isEqualTo("20.00");
    assertThat(november.path("rate").isNull()).isTrue();
    assertThat(november.path("reasons").toString()).contains("INVALID_RATE_BASE");
  }

  @Test
  void primeiroMesSemBaseEhIndisponivel() throws Exception {
    snapshots("2026-11-30");

    JsonNode november = month(returns(alice, "?to=2026-11"), "2026-11");

    assertThat(november.path("startValue").isNull()).isTrue();
    assertThat(november.path("gain").isNull()).isTrue();
    assertThat(november.path("rate").isNull()).isTrue();
    assertThat(november.path("quality").asString()).isEqualTo("UNAVAILABLE");
    assertThat(november.path("reasons").toString()).contains("NO_OPENING_VALUE");
    assertThat(november.path("endValue").asString()).isEqualTo("50000.00");
  }

  @Test
  void lacunaIntermediariaEhParcialENaoEncadeiaAcumulado() throws Exception {
    snapshots("2026-09-30", "2026-11-30");

    JsonNode series = returns(alice, "?from=2026-10&to=2026-11");
    JsonNode october = month(series, "2026-10");

    assertThat(october.path("quality").asString()).isEqualTo("PARTIAL");
    assertThat(october.path("reasons").toString()).contains("MISSING_SNAPSHOT");
    assertThat(october.path("gain").isNull()).isTrue();
    assertThat(series.path("accumulated").path("rate").isNull()).isTrue();
    assertThat(series.path("accumulated").path("quality").asString()).isEqualTo("UNAVAILABLE");
  }

  @Test
  void fromExplicitoDepoisDoPrimeiroMesCalculavelPreservaOIntervalo() throws Exception {
    snapshots("2026-09-30", "2026-10-31", "2026-11-30");

    JsonNode defaultSeries = returns(alice, "?to=2026-11");
    assertThat(defaultSeries.path("from").asString()).isEqualTo("2026-10");
    assertThat(defaultSeries.path("accumulated").path("from").asString()).isEqualTo("2026-10");

    JsonNode lateSeries = returns(alice, "?from=2026-11&to=2026-11");
    assertThat(lateSeries.path("accumulated").path("from").asString()).isEqualTo("2026-11");
    assertThat(lateSeries.path("months")).hasSize(1);
  }

  @Test
  void moedaEstrangeiraFicaForaDosTotaisEProduzCoberturaParcial() throws Exception {
    PLUGGY.setInvestments(
        ITEM,
        List.of(
            investment(INVESTMENT, "FII Alfa", "AAAA11", "50000.00", "500", "BRL"),
            investment("inv-usd", "ETF USD", "USDX", "1000.00", "10", "USD")));
    PLUGGY.addInvestmentTransaction(
        "inv-usd", transaction("income-usd", "INTEREST", "50.00", "2026-11-15", "Rendimento USD"));
    sync();
    snapshots("2026-10-31", "2026-11-30");

    JsonNode november = month(returns(alice, "?from=2026-11&to=2026-11"), "2026-11");

    assertThat(november.path("startValue").asString()).isEqualTo("50000.00");
    assertThat(november.path("endValue").asString()).isEqualTo("50000.00");
    assertThat(november.path("income").asString()).isEqualTo("400.00");
    assertThat(november.path("quality").asString()).isEqualTo("PARTIAL");
    assertThat(november.path("reasons").toString()).contains("FOREIGN_CURRENCY");
  }

  @Test
  void filtroDeClasseRestringePosicoesEProventos() throws Exception {
    snapshots("2026-10-31", "2026-11-30");

    JsonNode fii = returns(alice, "?from=2026-11&to=2026-11&assetClass=FII");
    assertThat(month(fii, "2026-11").path("gain").asString()).isEqualTo("400.00");
    assertThat(fii.path("assetClass").asString()).isEqualTo("FII");

    JsonNode fixed = returns(alice, "?from=2026-11&to=2026-11&assetClass=RENDA_FIXA");
    JsonNode november = month(fixed, "2026-11");
    assertThat(november.path("startValue").asString()).isEqualTo("0.00");
    assertThat(november.path("income").asString()).isEqualTo("0.00");
  }

  @Test
  void referenciaPessoalApareceNaSerieEDiferencaUsaOMesmoSinal() throws Exception {
    snapshots("2026-10-31", "2026-11-30");
    alice
        .put(
            "/api/v1/investments/preferences",
            Map.of("referenceLabel", "Cofrinho", "referenceMonthlyRate", "1.00"))
        .andExpect(status().isOk());

    JsonNode series = returns(alice, "?from=2026-11&to=2026-11");
    JsonNode november = month(series, "2026-11");

    assertThat(series.path("preference").path("referenceLabel").asString()).isEqualTo("Cofrinho");
    assertThat(november.path("reference").asString()).isEqualTo("1.000000");
    assertThat(november.path("differencePp").asString()).isEqualTo("-0.200000");
  }

  @Test
  void validacoesRejeitamMesFuturoIntervaloLongoEClasseDesconhecida() throws Exception {
    returnsStatus(alice, "?to=2027-01", 422);
    returnsStatus(alice, "?from=2023-11&to=2026-11", 422);
    returnsStatus(alice, "?from=2026-12&to=2026-11", 422);
    returnsStatus(alice, "?from=2026-13&to=2026-12", 422);
    returnsStatus(alice, "?to=2026-11&assetClass=INEXISTENTE", 422);
  }

  @Test
  void serieDeTrintaESeisMesesMantemConsultasLimitadasETempoPrevisivel() throws Exception {
    LocalDate start = LocalDate.parse("2023-11-30");
    for (int index = 0; index < 37; index++) {
      snapshotService.captureScheduled(aliceId, start.plusMonths(index));
    }
    String path = "?from=2023-12&to=2026-11";
    for (int warmUp = 0; warmUp < 3; warmUp++) {
      returns(alice, path);
    }
    QueryCountHolder.clear();
    long began = System.nanoTime();
    JsonNode series = returns(alice, path);
    long millis = (System.nanoTime() - began) / 1_000_000;
    long queries = QueryCountHolder.getGrandTotal().getTotal();

    assertThat(series.path("months")).hasSize(36);
    assertThat(series.path("from").asString()).isEqualTo("2023-12");
    assertThat(series.path("to").asString()).isEqualTo("2026-11");
    assertThat(queries).as("consultas da série longa").isLessThanOrEqualTo(30);
    assertThat(millis).as("tempo da série longa em ms").isLessThan(5_000);
    System.out.println("F17 long-series queries=" + queries + " ms=" + millis);
  }

  @Test
  void outroTitularNaoVeAPosicaoNemOIntervaloDeAlice() throws Exception {
    snapshots("2026-10-31", "2026-11-30");

    JsonNode bobSeries = returns(bob, "?from=2026-11&to=2026-11");

    assertThat(bobSeries.toString()).doesNotContain("50000.00");
    assertThat(month(bobSeries, "2026-11").path("quality").asString()).isEqualTo("UNAVAILABLE");
  }

  /** Captura fechamentos datados no passado pelo serviço; o relógio permanece estável. */
  private void snapshots(String... days) {
    for (String day : days) {
      snapshotService.captureScheduled(aliceId, LocalDate.parse(day));
    }
  }

  private void sync() throws Exception {
    rateLimiter.reset();
    String connectionId =
        get(alice, "/api/v1/connections").path("items").get(0).path("id").asString();
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "returns-" + syncs++);
  }

  private JsonNode returns(AuthTestClient owner, String query) throws Exception {
    return get(owner, "/api/v1/investments/returns" + query);
  }

  private void returnsStatus(AuthTestClient owner, String query, int status) throws Exception {
    owner.get("/api/v1/investments/returns" + query).andExpect(status().is(status));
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
    throw new AssertionError("Mês ausente na série: " + month);
  }

  private static Map<String, Object> investment(
      String id, String name, String code, String balance, String quantity, String currency) {
    Map<String, Object> value = new LinkedHashMap<>();
    value.put("id", id);
    value.put("name", name);
    value.put("code", code);
    value.put("type", "EQUITY");
    value.put("subtype", "REAL_ESTATE_FUND");
    value.put("status", "ACTIVE");
    value.put("currencyCode", currency);
    value.put("balance", balance);
    value.put("quantity", quantity);
    value.put("value", quantity.equals("0") ? "0" : "100.00");
    value.put("amount", balance);
    value.put("date", "2026-11-15");
    value.put("updatedAt", "2026-11-15T12:00:00Z");
    return value;
  }

  private static Map<String, Object> transaction(
      String id, String type, String amount, String date, String description) {
    Map<String, Object> value = new LinkedHashMap<>();
    value.put("id", id);
    value.put("type", type);
    value.put("movementType", type.equals("SELL") ? "DEBIT" : "CREDIT");
    value.put("amount", amount);
    value.put("netAmount", amount);
    value.put("quantity", "0");
    value.put("value", amount);
    value.put("date", date);
    value.put("tradeDate", date);
    value.put("description", description);
    value.put("expenses", Map.of());
    return value;
  }
}
