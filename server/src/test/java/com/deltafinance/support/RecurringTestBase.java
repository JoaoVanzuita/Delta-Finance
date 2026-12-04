package com.deltafinance.support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.shared.time.Clock;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Dois titulares, relógio fixo e atalhos HTTP da recorrência. Somente dados sintéticos. */
@AutoConfigureMockMvc
@Import(RecurringTestBase.ClockConfig.class)
public abstract class RecurringTestBase extends PostgresTestBase {

  protected static final String ALICE = "alice.previsoes";
  protected static final String BOB = "bob.previsoes";
  protected static final String PASSWORD = "cavalo correto bateria grampo";
  protected static final String BASE = "/api/v1/recurring";

  @TestConfiguration
  public static class ClockConfig {
    static final MutableTestClock CLOCK = new MutableTestClock();

    @Bean
    @Primary
    Clock mutableClock() {
      return CLOCK;
    }
  }

  @Autowired protected MockMvc mockMvc;
  @Autowired protected JsonMapper jsonMapper;

  protected final MutableTestClock clock = ClockConfig.CLOCK;
  protected AuthTestClient alice;
  protected AuthTestClient bob;

  @BeforeEach
  void identities() throws Exception {
    clock.setDay("2027-05-04");
    cleanIdentityData();
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);
  }

  /** Avança o relógio; a sessão antiga expira junto, então os titulares entram de novo. */
  protected void moveTo(String day) throws Exception {
    clock.setDay(day);
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf().login(ALICE, PASSWORD);
    bob = new AuthTestClient(mockMvc, jsonMapper).csrf().login(BOB, PASSWORD);
  }

  protected UUID userId(String username) {
    return jdbcTemplate.queryForObject(
        "select id from app_user where username_normalized = ?", UUID.class, username);
  }

  protected JsonNode json(ResultActions actions, int expected) throws Exception {
    var response = actions.andReturn().getResponse();
    assertThat(response.getStatus()).as(response.getContentAsString()).isEqualTo(expected);
    return jsonMapper.readTree(response.getContentAsString());
  }

  protected JsonNode ok(ResultActions actions) throws Exception {
    return json(actions, 200);
  }

  protected String account(AuthTestClient client, String alias) throws Exception {
    return account(client, alias, "BANK");
  }

  protected String account(AuthTestClient client, String alias, String type) throws Exception {
    return json(
            client.post(
                "/api/v1/accounts",
                Map.of(
                    "type",
                    type,
                    "alias",
                    alias,
                    "referenceBalance",
                    "5000.00",
                    "referenceDate",
                    "2027-01-01T12:00:00Z")),
            201)
        .path("id")
        .asString();
  }

  protected String category(AuthTestClient client, String name, String kind) throws Exception {
    return json(client.post("/api/v1/categories", Map.of("name", name, "kind", kind)), 201)
        .path("id")
        .asString();
  }

  protected String transaction(
      AuthTestClient client,
      String type,
      String account,
      String amount,
      String description,
      String postedOn)
      throws Exception {
    Map<String, Object> request = new LinkedHashMap<>();
    request.put("accountId", account);
    request.put("type", type);
    request.put("amount", amount);
    request.put("description", description);
    request.put("postedOn", postedOn);
    return json(client.post("/api/v1/transactions", request), 201).path("id").asString();
  }

  protected static Map<String, Object> ruleBody(
      String name,
      String direction,
      String account,
      String frequency,
      String first,
      String amount) {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("ruleId", UUID.randomUUID().toString());
    body.put("name", name);
    body.put("direction", direction);
    body.put("accountId", account);
    body.put("currency", "BRL");
    body.put("frequency", frequency);
    body.put("firstExpectedOn", first);
    body.put("amountMode", amount == null ? "VARIABLE" : "FIXED");
    body.put("amount", amount);
    return body;
  }

  protected JsonNode createRule(AuthTestClient client, Map<String, Object> body) throws Exception {
    return json(client.post(BASE + "/rules", body), 201);
  }

  protected JsonNode expense(
      AuthTestClient client, String name, String account, String first, String amount)
      throws Exception {
    return createRule(client, ruleBody(name, "EXPENSE", account, "MONTHLY", first, amount));
  }

  protected JsonNode agenda(AuthTestClient client, String from, String to) throws Exception {
    return ok(client.get(BASE + "/occurrences?from=" + from + "&to=" + to + "&pageSize=100"));
  }

  /** Primeira ocorrência do nome em maio de 2027 em diante. */
  protected JsonNode occurrence(AuthTestClient client, String name) throws Exception {
    for (JsonNode item : agenda(client, "2027-01-01", "2027-12-31").path("items")) {
      if (name.equals(item.path("name").asString())) {
        return item;
      }
    }
    throw new AssertionError("Sem ocorrência de " + name);
  }

  protected String occurrenceId(AuthTestClient client, String name) throws Exception {
    return occurrence(client, name).path("id").asString();
  }

  protected JsonNode detail(AuthTestClient client, String occurrenceId) throws Exception {
    return ok(client.get(BASE + "/occurrences/" + occurrenceId));
  }

  protected JsonNode summary(AuthTestClient client, String month) throws Exception {
    return ok(client.get(BASE + "/summary?from=" + month + "-01&to=" + month + "-28"));
  }

  protected JsonNode candidates(AuthTestClient client, String occurrenceId, String query)
      throws Exception {
    return ok(client.get(BASE + "/occurrences/" + occurrenceId + "/candidates?" + query));
  }

  protected static List<String> candidateIds(JsonNode page) {
    java.util.ArrayList<String> ids = new java.util.ArrayList<>();
    page.path("items").forEach(item -> ids.add(item.path("transaction").path("id").asString()));
    return ids;
  }

  protected ResultActions previewRequest(
      AuthTestClient client, String occurrenceId, String transactionId, String mode)
      throws Exception {
    return client.post(
        BASE + "/occurrences/" + occurrenceId + "/preview",
        Map.of("transactionId", transactionId, "mode", mode));
  }

  protected ResultActions confirmRequest(
      AuthTestClient client,
      String occurrenceId,
      String transactionId,
      String mode,
      String reviewToken)
      throws Exception {
    return client.post(
        BASE + "/occurrences/" + occurrenceId + "/matches",
        Map.of("transactionId", transactionId, "mode", mode, "reviewToken", reviewToken));
  }

  protected JsonNode confirm(
      AuthTestClient client, String occurrenceId, String transactionId, String mode)
      throws Exception {
    String token =
        ok(previewRequest(client, occurrenceId, transactionId, mode))
            .path("reviewToken")
            .asString();
    return ok(confirmRequest(client, occurrenceId, transactionId, mode, token));
  }

  protected JsonNode undo(AuthTestClient client, JsonNode outcome) throws Exception {
    return ok(
        client.post(
            BASE + "/matches/" + outcome.path("match").path("matchId").asString() + "/undo",
            Map.of("expectedVersion", outcome.path("match").path("version").asLong())));
  }

  protected int count(String sql, Object... args) {
    return jdbcTemplate.queryForObject(sql, Integer.class, args);
  }

  /** Impressão dos registros financeiros: qualquer escrita neles altera o resultado. */
  protected String financialRows() {
    return jdbcTemplate.queryForObject(
        "select concat_ws('/',"
            + " (select md5(coalesce(string_agg(t::text, ',' order by t.id), '')) from transaction t),"
            + " (select md5(coalesce(string_agg(a::text, ',' order by a.id), '')) from financial_account a),"
            + " (select md5(coalesce(string_agg(i::text, ',' order by i.id), '')) from invoice_item i),"
            + " (select md5(coalesce(string_agg(p::text, ',' order by p.id), '')) from invoice_payment p),"
            + " (select md5(coalesce(string_agg(v::text, ',' order by v.id), '')) from invoice v))",
        String.class);
  }

  /** Leituras do realizado que a recorrência nunca pode alterar. */
  protected String realizedViews(AuthTestClient client, String month) throws Exception {
    StringBuilder result = new StringBuilder();
    for (String path :
        List.of(
            "/api/v1/dashboard/summary?from=" + month + "-01&to=" + month + "-28",
            "/api/v1/budgets/months/" + month,
            "/api/v1/accounts")) {
      result.append(
          client
              .get(path)
              .andExpect(status().isOk())
              .andReturn()
              .getResponse()
              .getContentAsString()
              .replaceAll("\"(generatedAt|calculatedAt|asOf|updatedAt)\":\"[^\"]*\"", ""));
    }
    return result.toString();
  }
}
