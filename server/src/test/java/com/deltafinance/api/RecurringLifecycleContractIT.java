package com.deltafinance.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.RecurringTestBase;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** PATCH, ciclo de vida e histórico: versões, nulos e isolamento. */
class RecurringLifecycleContractIT extends RecurringTestBase {

  @Test
  void patchComNuloRemoveCategoriaEEstimativaEVersaoObsoletaNaoAltera() throws Exception {
    String account = account(alice, "Conta");
    Map<String, Object> body = ruleBody("Água", "EXPENSE", account, "MONTHLY", "2027-05-10", null);
    body.put("amount", "80.00");
    body.put("categoryId", category(alice, "Casa previsões", "EXPENSE"));
    String rule = createRule(alice, body).path("id").asString();

    Map<String, Object> clear = new LinkedHashMap<>();
    clear.put("categoryId", null);
    clear.put("amount", null);
    clear.put("expectedVersion", 1);
    JsonNode edited = ok(alice.patch(BASE + "/rules/" + rule, clear));
    assertThat(edited.path("categoryId").isNull()).isTrue();
    assertThat(edited.path("amount").isNull()).isTrue();
    assertThat(edited.path("name").asString()).isEqualTo("Água");
    JsonNode group = summary(alice, "2027-05").path("groups").get(0);
    assertThat(group.path("knownAmount").isNull()).isTrue();
    assertThat(group.path("unknownCount").asInt()).isEqualTo(1);

    json(alice.patch(BASE + "/rules/" + rule, clear), 409);
    json(
        alice.patch(BASE + "/rules/" + rule, Map.of("amountMode", "FIXED", "expectedVersion", 2)),
        422);
    json(
        alice.patch(
            BASE + "/rules/" + rule,
            Map.of("userId", userId(BOB).toString(), "expectedVersion", 2)),
        422);
    assertThat(ok(alice.get(BASE + "/rules/" + rule)).path("version").asLong()).isEqualTo(2);
  }

  @Test
  void acoesPorEstadoERepeticao() throws Exception {
    String rule =
        expense(alice, "Aluguel", account(alice, "Conta"), "2027-05-05", "1000.00")
            .path("id")
            .asString();
    String lifecycle = BASE + "/rules/" + rule + "/lifecycle";
    assertThat(ok(alice.get(BASE + "/rules/" + rule)).path("actions").toString())
        .isEqualTo("[\"EDIT\",\"PAUSE\",\"END\"]");
    JsonNode paused = ok(alice.post(lifecycle, Map.of("action", "PAUSE", "expectedVersion", 1)));
    assertThat(paused.path("effectiveOn").asString()).isEqualTo("2027-05-04");
    assertThat(paused.path("actions").toString()).isEqualTo("[\"EDIT\",\"RESUME\",\"END\"]");
    json(alice.post(lifecycle, Map.of("action", "PAUSE", "expectedVersion", 1)), 409);
    json(alice.post(lifecycle, Map.of("action", "PAUSE", "expectedVersion", 2)), 409);
    json(alice.post(lifecycle, Map.of("action", "DELETE", "expectedVersion", 2)), 422);
    assertThat(
            ok(alice.get(BASE + "/rules?state=PAUSED")).path("items").get(0).path("id").asString())
        .isEqualTo(rule);
  }

  @Test
  void historicoPaginaEmOrdemENaoVazaParaOutroTitular() throws Exception {
    String rule =
        expense(alice, "Aluguel", account(alice, "Conta"), "2027-05-05", "1000.00")
            .path("id")
            .asString();
    ok(alice.patch(BASE + "/rules/" + rule, Map.of("amount", "1100.00", "expectedVersion", 1)));
    ok(
        alice.post(
            BASE + "/rules/" + rule + "/lifecycle",
            Map.of("action", "PAUSE", "expectedVersion", 2)));

    JsonNode first = ok(alice.get(BASE + "/rules/" + rule + "/history?pageSize=2"));
    assertThat(first.path("items").get(0).path("action").asString()).isEqualTo("PAUSED");
    assertThat(first.path("items").get(1).path("action").asString()).isEqualTo("EDITED");
    assertThat(first.path("items").get(1).path("terms").path("amount").asString())
        .isEqualTo("1100.00");
    assertThat(first.path("items").get(1).path("actor").asString()).isEqualTo("OWNER");
    String cursor = first.path("nextCursor").asString();
    JsonNode second =
        ok(alice.get(BASE + "/rules/" + rule + "/history?pageSize=2&cursor=" + cursor));
    assertThat(second.path("items")).hasSize(1);
    assertThat(second.path("items").get(0).path("action").asString()).isEqualTo("CREATED");

    json(bob.get(BASE + "/rules/" + rule + "/history"), 404);
    json(bob.get(BASE + "/rules/" + UUID.randomUUID() + "/history"), 404);
    json(bob.patch(BASE + "/rules/" + rule, Map.of("name", "X", "expectedVersion", 3)), 404);
    json(
        bob.post(
            BASE + "/rules/" + rule + "/lifecycle", Map.of("action", "END", "expectedVersion", 3)),
        404);
    String other =
        expense(bob, "Outra", account(bob, "Conta B"), "2027-05-05", "1.00").path("id").asString();
    json(bob.get(BASE + "/rules/" + other + "/history?cursor=" + cursor), 422);
    // Troca de referência para recurso alheio responde como inexistente.
    json(
        bob.patch(
            BASE + "/rules/" + other,
            Map.of(
                "accountId",
                ok(alice.get(BASE + "/rules/" + rule)).path("accountId").asString(),
                "expectedVersion",
                1)),
        404);
    new AuthTestClient(mockMvc, jsonMapper)
        .csrf()
        .get(BASE + "/rules/" + rule + "/history")
        .andExpect(status().isUnauthorized());
  }
}
