package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.recurring.application.RecurringMaintenance;
import com.deltafinance.support.RecurringTestBase;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/** Vigência de edição, pausa, retomada e encerramento, preservando decisões. */
class RecurringLifecycleIT extends RecurringTestBase {

  @DynamicPropertySource
  static void manualMatchingOnly(DynamicPropertyRegistry registry) {
    // A suíte caracteriza a revisão manual da F07.
    registry.add("delta.matching.auto-confirm", () -> "false");
  }

  @Autowired private RecurringMaintenance maintenance;

  @Test
  void edicaoRecalculaSomenteFuturasAbertas() throws Exception {
    clock.setDay("2027-04-01");
    String account = account(alice, "Conta vigência");
    JsonNode rule = expense(alice, "Curso", account, "2027-04-05", "100.00");
    // Abril fica passada em aberto; maio é associada, junho pulada e julho aberta.
    moveTo("2027-05-04");
    String debit = transaction(alice, "DEBIT", account, "100.00", "Escola", "2027-05-04");
    Map<String, String> ids = idsByDate("Curso");
    JsonNode matched = confirm(alice, ids.get("2027-05-05"), debit, "MANUAL");
    skip(ids.get("2027-06-05"));

    JsonNode edited =
        ok(
            alice.patch(
                BASE + "/rules/" + rule.path("id").asString(),
                Map.of(
                    "amount", "150.00",
                    "firstExpectedOn", "2027-05-10",
                    "expectedVersion", 1)));
    assertThat(edited.path("version").asLong()).isEqualTo(2);
    assertThat(edited.path("effectiveOn").asString()).isEqualTo("2027-05-04");

    assertOccurrence(ids.get("2027-04-05"), "OVERDUE", "100.00");
    assertOccurrence(ids.get("2027-05-05"), "MATCHED", "100.00");
    assertOccurrence(ids.get("2027-06-05"), "SKIPPED", "100.00");
    assertThat(openDates("Curso"))
        .containsExactly("2027-04-05", "2027-05-10", "2027-06-10", "2027-07-10");
    assertThat(detail(alice, ids.get("2027-05-05")).path("match").path("matchId"))
        .isEqualTo(matched.path("match").path("matchId"));
    // Desfazer a data fora da nova cadência não a devolve à agenda.
    JsonNode undone = undo(alice, matched);
    assertThat(undone.path("returnsToAgenda").asBoolean()).isFalse();

    ok(
        alice.patch(
            BASE + "/rules/" + rule.path("id").asString(),
            Map.of("frequency", "WEEKLY", "expectedVersion", 2)));
    assertThat(openDates("Curso")).contains("2027-05-10", "2027-05-17", "2027-05-24");
    assertThat(idsByDate("Curso").get("2027-04-05")).isEqualTo(ids.get("2027-04-05"));
  }

  @Test
  void pausaNaoAcumulaERetomadaSegueACadencia() throws Exception {
    clock.setDay("2027-04-04");
    String account = account(alice, "Conta vigência");
    String rule = expense(alice, "Academia", account, "2027-04-05", "90.00").path("id").asString();
    String april = idsByDate("Academia").get("2027-04-05");

    moveTo("2027-04-05");
    JsonNode paused = lifecycle(rule, "PAUSE", 1);
    assertThat(paused.path("state").asString()).isEqualTo("PAUSED");
    assertThat(paused.path("nextExpectedOn").isNull()).isTrue();
    assertThat(openDates("Academia")).isEmpty();

    moveTo("2027-05-06");
    maintenance.run();
    JsonNode resumed = lifecycle(rule, "RESUME", 2);
    assertThat(resumed.path("nextExpectedOn").asString()).isEqualTo("2027-06-05");
    // Janela [06/05, 03/08]: nada de 05/05, que caiu durante a pausa.
    assertThat(openDates("Academia")).containsExactly("2027-06-05", "2027-07-05");
    // A data materializada de abril mantém a identidade, fora de circulação.
    assertThat(count("select count(*) from recurring_occurrence where id = cast(? as uuid)", april))
        .isEqualTo(1);
    assertThat(
            count(
                "select count(*) from recurring_occurrence where expected_on = date '2027-05-05'"
                    + " and availability = 'ACTIVE'"))
        .isZero();
  }

  @Test
  void encerramentoEDefinitivoEPreservaPassadoEHistorico() throws Exception {
    clock.setDay("2027-04-01");
    String account = account(alice, "Conta vigência");
    String rule = expense(alice, "Seguro", account, "2027-04-05", "70.00").path("id").asString();
    moveTo("2027-05-04");

    JsonNode ended = lifecycle(rule, "END", 1);
    assertThat(ended.path("actions")).isEmpty();
    json(
        alice.post(
            BASE + "/rules/" + rule + "/lifecycle",
            Map.of("action", "RESUME", "expectedVersion", 2)),
        409);
    json(alice.patch(BASE + "/rules/" + rule, Map.of("name", "Outro", "expectedVersion", 2)), 409);
    maintenance.run();
    assertThat(openDates("Seguro")).containsExactly("2027-04-05");
    assertThat(ok(alice.get(BASE + "/rules/" + rule + "/history")).path("items").toString())
        .contains("ENDED", "CREATED");
  }

  @Test
  void geracaoEEncerramentoSimultaneosNaoDeixamDataFutura() throws Exception {
    String account = account(alice, "Conta vigência");
    String rule = expense(alice, "Clube", account, "2027-05-05", "30.00").path("id").asString();
    clock.setDay("2027-05-04");
    CompletableFuture<Void> worker = CompletableFuture.runAsync(maintenance::run);
    lifecycle(rule, "END", 1);
    worker.join();
    assertThat(openDates("Clube")).isEmpty();
  }

  @Test
  void contaRemovidaPausaARegraEExigeCorrecaoParaRetomar() throws Exception {
    String account = account(alice, "Conta que sai");
    String rule = expense(alice, "Plano", account, "2027-05-05", "30.00").path("id").asString();
    jdbcTemplate.update("delete from financial_account where id = cast(? as uuid)", account);

    JsonNode current = ok(alice.get(BASE + "/rules/" + rule));
    assertThat(current.path("state").asString()).isEqualTo("PAUSED");
    assertThat(current.path("account").isNull()).isTrue();
    json(
        alice.post(
            BASE + "/rules/" + rule + "/lifecycle",
            Map.of("action", "RESUME", "expectedVersion", current.path("version").asLong())),
        422);
    assertThat(ok(alice.get(BASE + "/rules/" + rule + "/history")).toString())
        .contains("ACCOUNT_REMOVED");

    Map<String, Object> change = new LinkedHashMap<>();
    change.put("accountId", account(alice, "Conta nova"));
    change.put("expectedVersion", current.path("version").asLong());
    JsonNode fixed = ok(alice.patch(BASE + "/rules/" + rule, change));
    lifecycle(rule, "RESUME", fixed.path("version").asLong());
    assertThat(openDates("Plano")).isNotEmpty();
  }

  private JsonNode lifecycle(String rule, String action, long version) throws Exception {
    return ok(
        alice.post(
            BASE + "/rules/" + rule + "/lifecycle",
            Map.of("action", action, "expectedVersion", version)));
  }

  private void skip(String occurrence) throws Exception {
    long version = detail(alice, occurrence).path("occurrence").path("version").asLong();
    ok(
        alice.post(
            BASE + "/occurrences/" + occurrence + "/decision",
            Map.of("action", "SKIP", "expectedVersion", version)));
  }

  private Map<String, String> idsByDate(String name) throws Exception {
    Map<String, String> result = new LinkedHashMap<>();
    for (JsonNode item : agenda(alice, "2027-01-01", "2027-12-31").path("items")) {
      if (name.equals(item.path("name").asString())) {
        result.put(item.path("expectedOn").asString(), item.path("id").asString());
      }
    }
    return result;
  }

  private List<String> openDates(String name) throws Exception {
    java.util.ArrayList<String> dates = new java.util.ArrayList<>();
    for (JsonNode item : agenda(alice, "2027-01-01", "2027-12-31").path("items")) {
      String state = item.path("state").asString();
      if (name.equals(item.path("name").asString())
          && !state.equals("MATCHED")
          && !state.equals("SKIPPED")) {
        dates.add(item.path("expectedOn").asString());
      }
    }
    return dates;
  }

  private void assertOccurrence(String id, String state, String amount) throws Exception {
    JsonNode occurrence = detail(alice, UUID.fromString(id).toString()).path("occurrence");
    assertThat(occurrence.path("state").asString()).isEqualTo(state);
    assertThat(occurrence.path("amount").asString()).isEqualTo(amount);
  }
}
