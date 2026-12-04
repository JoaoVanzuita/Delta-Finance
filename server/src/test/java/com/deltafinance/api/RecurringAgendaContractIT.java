package com.deltafinance.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.RecurringTestBase;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tools.jackson.databind.JsonNode;

/** Contrato da agenda: escopo, validação, paginação e modelos próprios. */
class RecurringAgendaContractIT extends RecurringTestBase {

  @Test
  void leiturasSaoPrivadasSemCacheEExigemSessaoECsrf() throws Exception {
    String account = account(alice, "Conta contrato");
    JsonNode rule = expense(alice, "Aluguel", account, "2027-05-05", "1000.00");
    String occurrence = occurrenceId(alice, "Aluguel");
    alice
        .get(BASE + "/occurrences/" + occurrence)
        .andExpect(status().isOk())
        .andExpect(
            header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")));

    AuthTestClient anonymous = new AuthTestClient(mockMvc, jsonMapper).csrf();
    for (String path :
        new String[] {
          "/settings",
          "/rules",
          "/rules/" + rule.path("id").asString(),
          "/occurrences?from=2027-05-01&to=2027-05-31",
          "/occurrences/" + occurrence,
          "/summary?from=2027-05-01&to=2027-05-31"
        }) {
      anonymous.get(BASE + path).andExpect(status().isUnauthorized());
    }
    // Somente o cookie de sessão, sem o par de CSRF.
    mockMvc
        .perform(
            post(BASE + "/occurrences/" + occurrence + "/decision")
                .cookie(
                    new jakarta.servlet.http.Cookie(
                        AuthTestClient.SESSION_COOKIE, alice.sessionId()))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"action\":\"SKIP\",\"expectedVersion\":1}"))
        .andExpect(status().isForbidden());
  }

  @Test
  void alvoAlheioEInexistenteRespondemIgualENadaMuda() throws Exception {
    String account = account(alice, "Conta contrato");
    String category = category(alice, "Moradia previsões", "EXPENSE");
    Map<String, Object> body =
        ruleBody("Aluguel", "EXPENSE", account, "MONTHLY", "2027-05-05", "1000.00");
    body.put("categoryId", category);
    String rule = createRule(alice, body).path("id").asString();
    String occurrence = occurrenceId(alice, "Aluguel");
    String missing = UUID.randomUUID().toString();

    for (String id : new String[] {rule, missing}) {
      assertThat(json(bob.get(BASE + "/rules/" + id), 404).path("code").asString())
          .isEqualTo("NOT_FOUND");
    }
    for (String id : new String[] {occurrence, missing}) {
      json(bob.get(BASE + "/occurrences/" + id), 404);
      json(
          bob.post(
              BASE + "/occurrences/" + id + "/decision",
              Map.of("action", "SKIP", "expectedVersion", 1)),
          404);
    }
    String range = "?from=2027-05-01&to=2027-05-31";
    for (String filter : new String[] {"&accountId=" + account, "&categoryId=" + category}) {
      json(bob.get(BASE + "/occurrences" + range + filter), 404);
      json(bob.get(BASE + "/rules?pageSize=10" + filter), 404);
    }
    assertThat(ok(bob.get(BASE + "/occurrences" + range)).path("items")).isEmpty();
    assertThat(ok(bob.get(BASE + "/summary" + range)).path("groups")).isEmpty();
    assertThat(ok(bob.get(BASE + "/rules")).path("items")).isEmpty();
    // Conta bancária e categoria alheias não servem para criar regra.
    json(
        bob.post(
            BASE + "/rules",
            ruleBody("Invasão", "EXPENSE", account, "MONTHLY", "2027-05-05", "1.00")),
        404);
    // O mesmo ID de intenção de A não revela nem altera a regra de A.
    Map<String, Object> reused =
        ruleBody("Outra", "EXPENSE", account(bob, "Conta B"), "MONTHLY", "2027-05-05", "1.00");
    reused.put("ruleId", rule);
    json(bob.post(BASE + "/rules", reused), 409);
    assertThat(count("select count(*) from recurring_rule where user_id = ?", userId(BOB)))
        .isZero();
    assertThat(detail(alice, occurrence).path("occurrence").path("state").asString())
        .isEqualTo("UPCOMING");
  }

  @Test
  void criacaoValidaCamposRecusaTitularNoCorpoERepeteAMesmaIntencao() throws Exception {
    String account = account(alice, "Conta contrato");
    Map<String, Object> body =
        ruleBody("Aluguel", "EXPENSE", account, "MONTHLY", "2027-05-05", "1000.00");

    Map<String, Object> intruder = new LinkedHashMap<>(body);
    intruder.put("userId", userId(BOB).toString());
    json(alice.post(BASE + "/rules", intruder), 422);

    for (Object[] invalid :
        new Object[][] {
          {"amount", null},
          {"amount", "0.00"},
          {"amount", "-1.00"},
          {"currency", "USD"},
          {"name", "  "},
          {"frequency", "DAILY"},
          {"firstExpectedOn", "05/05/2027"},
          {"categoryId", category(alice, "Salários previsões", "INCOME")}
        }) {
      Map<String, Object> changed = new LinkedHashMap<>(body);
      changed.put((String) invalid[0], invalid[1]);
      json(alice.post(BASE + "/rules", changed), 422);
    }
    assertThat(count("select count(*) from recurring_rule")).isZero();

    JsonNode created = createRule(alice, body);
    assertThat(created.path("version").asLong()).isEqualTo(1);
    assertThat(created.path("nextExpectedOn").asString()).isEqualTo("2027-05-05");
    assertThat(created.path("generatedThrough").asString()).isEqualTo("2027-08-01");
    assertThat(createRule(alice, body).path("id")).isEqualTo(created.path("id"));
    Map<String, Object> different = new LinkedHashMap<>(body);
    different.put("amount", "999.00");
    json(alice.post(BASE + "/rules", different), 409);
    assertThat(count("select count(*) from recurring_rule")).isEqualTo(1);
    assertThat(count("select count(*) from recurring_occurrence")).isEqualTo(3);
    assertThat(count("select count(*) from transaction")).isZero();
  }

  @Test
  void horizonteAceitaDeUmANoventaEPreservaAPreferenciaNosInvalidos() throws Exception {
    JsonNode initial = ok(alice.get(BASE + "/settings"));
    assertThat(initial.path("horizonDays").asInt()).isEqualTo(90);
    assertThat(initial.path("today").asString()).isEqualTo("2027-05-04");
    assertThat(initial.path("endsOn").asString()).isEqualTo("2027-08-01");
    long version = initial.path("version").asLong();
    for (int invalid : new int[] {0, 91}) {
      json(
          alice.put(BASE + "/settings", Map.of("horizonDays", invalid, "expectedVersion", version)),
          422);
    }
    assertThat(ok(alice.get(BASE + "/settings")).path("horizonDays").asInt()).isEqualTo(90);
    JsonNode one =
        ok(alice.put(BASE + "/settings", Map.of("horizonDays", 1, "expectedVersion", version)));
    assertThat(one.path("endsOn").asString()).isEqualTo("2027-05-04");
    json(alice.put(BASE + "/settings", Map.of("horizonDays", 30, "expectedVersion", version)), 409);
    ok(
        alice.put(
            BASE + "/settings",
            Map.of("horizonDays", 90, "expectedVersion", one.path("version").asLong())));
  }

  @Test
  void agendaPaginaFiltraEResumoCobreOMesInteiro() throws Exception {
    String first = account(alice, "Primeira conta");
    String second = account(alice, "Segunda conta");
    expense(alice, "Aluguel", first, "2027-05-05", "1000.00");
    expense(alice, "Assinatura", second, "2027-05-12", "200.00");

    String range = BASE + "/occurrences?from=2027-05-01&to=2027-05-31";
    JsonNode page = ok(alice.get(range + "&pageSize=1"));
    assertThat(page.path("items")).hasSize(1);
    assertThat(page.path("today").asString()).isEqualTo("2027-05-04");
    assertThat(page.path("zone").asString()).isEqualTo("America/Sao_Paulo");
    String cursor = page.path("nextCursor").asString();
    assertThat(
            ok(alice.get(range + "&pageSize=1&cursor=" + cursor))
                .path("items")
                .get(0)
                .path("name")
                .asString())
        .isEqualTo("Assinatura");
    json(alice.get(range + "&pageSize=1&cursor=" + cursor + "x"), 422);
    json(alice.get(range + "&accountId=" + first + "&cursor=" + cursor), 422);
    json(bob.get(range + "&cursor=" + cursor), 422);
    json(alice.get(range + "&pageSize=101"), 422);
    json(alice.get(BASE + "/occurrences?from=2027-05-02&to=2027-05-01"), 422);
    json(alice.get(BASE + "/occurrences?from=2027-01-01&to=2028-01-03"), 422);
    json(alice.get(BASE + "/occurrences?from=ontem&to=2027-05-01"), 400);

    assertThat(ok(alice.get(range + "&accountId=" + first)).path("items")).hasSize(1);
    assertThat(ok(alice.get(range + "&state=OVERDUE")).path("items")).isEmpty();
    assertThat(ok(alice.get(range + "&direction=INCOME")).path("items")).isEmpty();

    JsonNode summary =
        ok(alice.get(BASE + "/summary?from=2027-05-01&to=2027-05-31&accountId=" + first));
    assertThat(summary.path("scope").asString()).isEqualTo("MONTH_ALL");
    assertThat(summary.path("period").asString()).isEqualTo("2027-05");
    assertThat(summary.path("groups").get(0).path("knownAmount").asString()).isEqualTo("1200.00");
    json(alice.get(BASE + "/summary?from=2027-05-01&to=2027-06-01"), 422);
  }

  @Test
  void pularEReabrirSaoVersionadosENaoTocamOExtrato() throws Exception {
    expense(alice, "Aluguel", account(alice, "Conta"), "2027-05-05", "1000.00");
    String id = occurrenceId(alice, "Aluguel");
    String rows = financialRows();
    String decision = BASE + "/occurrences/" + id + "/decision";
    moveTo("2027-05-06");

    JsonNode skipped = ok(alice.post(decision, Map.of("action", "SKIP", "expectedVersion", 1)));
    assertThat(skipped.path("occurrence").path("state").asString()).isEqualTo("SKIPPED");
    assertThat(skipped.path("impact").path("before").path("knownAmount").asString())
        .isEqualTo("1000.00");
    assertThat(skipped.path("impact").path("after").path("knownAmount").asString())
        .isEqualTo("0.00");
    json(alice.post(decision, Map.of("action", "SKIP", "expectedVersion", 1)), 409);
    json(alice.post(decision, Map.of("action", "PAY", "expectedVersion", 2)), 422);

    JsonNode reopened = ok(alice.post(decision, Map.of("action", "REOPEN", "expectedVersion", 2)));
    assertThat(reopened.path("occurrence").path("state").asString()).isEqualTo("OVERDUE");
    assertThat(reopened.path("returnsToAgenda").asBoolean()).isTrue();
    assertThat(financialRows()).isEqualTo(rows);
    assertThat(count("select count(*) from recurring_history where action = 'SKIPPED'"))
        .isEqualTo(1);
  }
}
