package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.recurring.application.OccurrenceGenerationService;
import com.deltafinance.recurring.application.RecurringMaintenance;
import com.deltafinance.support.RecurringTestBase;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;

/** Geração idempotente, janela, recuperação e independência entre titulares. */
class RecurringGenerationIT extends RecurringTestBase {

  @Autowired private RecurringMaintenance maintenance;
  @Autowired private OccurrenceGenerationService generation;
  @Autowired private PlatformTransactionManager transactionManager;

  @Test
  void duasRegrasNoMesmoDiaGeramIdentidadesEstaveisMesmoSobDisputa() throws Exception {
    String account = account(alice, "Conta agenda");
    expense(alice, "Aluguel", account, "2027-05-05", "1000.00");
    expense(alice, "Condomínio", account, "2027-05-05", "300.00");
    List<String> before = occurrenceKeys(userId(ALICE));
    // Janela [04/05, 01/08]: 05/05, 05/06 e 05/07 em cada regra.
    assertThat(before).hasSize(6);
    int transactions = count("select count(*) from transaction");

    UUID user = userId(ALICE);
    CompletableFuture.allOf(
            CompletableFuture.runAsync(() -> generation.generate(user)),
            CompletableFuture.runAsync(() -> generation.generate(user)))
        .join();
    maintenance.run();

    assertThat(occurrenceKeys(user)).isEqualTo(before);
    assertThat(count("select count(*) from transaction")).isEqualTo(transactions);
  }

  @Test
  void reduzirEAmpliarAJanelaPreservaIdentidadesEDecisoes() throws Exception {
    String account = account(alice, "Conta agenda");
    expense(alice, "Aluguel", account, "2027-05-05", "1000.00");
    List<String> before = occurrenceKeys(userId(ALICE));
    JsonNode june = agenda(alice, "2027-06-01", "2027-06-30").path("items").get(0);
    ok(
        alice.post(
            BASE + "/occurrences/" + june.path("id").asString() + "/decision",
            Map.of("action", "SKIP", "expectedVersion", june.path("version").asLong())));

    JsonNode settings = ok(alice.get(BASE + "/settings"));
    JsonNode reduced = horizon(1, settings.path("version").asLong());
    assertThat(reduced.path("endsOn").asString()).isEqualTo("2027-05-04");
    // Fora do horizonte, a decisão não reaparece na janela futura nem é apagada.
    assertThat(agenda(alice, "2027-05-05", "2027-08-31").path("items")).isEmpty();
    assertThat(occurrenceKeys(userId(ALICE))).isEqualTo(before);

    horizon(90, reduced.path("version").asLong());
    assertThat(occurrenceKeys(userId(ALICE))).isEqualTo(before);
    assertThat(
            detail(alice, june.path("id").asString()).path("occurrence").path("state").asString())
        .isEqualTo("SKIPPED");
  }

  @Test
  void falhaAntesDoCommitNaoDeixaMetadeEReinicioCompletaSemRetroativos() throws Exception {
    String account = account(alice, "Conta agenda");
    expense(alice, "Aluguel", account, "2027-05-05", "1000.00");
    UUID user = userId(ALICE);
    List<String> before = occurrenceKeys(user);

    moveTo("2027-12-10");
    TransactionTemplate template = new TransactionTemplate(transactionManager);
    template.executeWithoutResult(
        status -> {
          generation.generate(user);
          status.setRollbackOnly();
        });
    assertThat(occurrenceKeys(user)).isEqualTo(before);

    maintenance.run();
    maintenance.run();

    // O intervalo sem geração não é preenchido: apenas a janela a partir de hoje.
    assertThat(
            count(
                "select count(*) from recurring_occurrence"
                    + " where expected_on between '2027-08-02' and '2027-12-09'"))
        .isZero();
    assertThat(count("select count(*) from recurring_occurrence")).isEqualTo(before.size() + 3);
    JsonNode agenda = agenda(alice, "2027-09-01", "2027-09-30");
    assertThat(agenda.path("coverage").path("complete").asBoolean()).isFalse();
    assertThat(agenda.path("coverage").path("gapFrom").asString()).isEqualTo("2027-08-02");
    assertThat(agenda.path("coverage").path("gapTo").asString()).isEqualTo("2027-12-09");
  }

  @Test
  void cadaTitularTemASuaJanelaEAViradaAcrescentaSomenteODiaNovo() throws Exception {
    expense(alice, "Aluguel", account(alice, "Conta A"), "2027-05-05", "1000.00");
    createRule(
        bob,
        ruleBody("Feira", "EXPENSE", account(bob, "Conta B"), "WEEKLY", "2027-05-04", "50.00"));
    JsonNode settings = ok(bob.get(BASE + "/settings"));
    ok(
        bob.put(
            BASE + "/settings",
            Map.of("horizonDays", 8, "expectedVersion", settings.path("version").asLong())));
    List<String> aliceBefore = occurrenceKeys(userId(ALICE));
    assertThat(agenda(bob, "2027-05-01", "2027-06-30").path("items")).hasSize(2);

    moveTo("2027-05-11");
    maintenance.run();

    assertThat(occurrenceKeys(userId(ALICE))).containsAll(aliceBefore);
    assertThat(agenda(bob, "2027-05-11", "2027-06-30").path("items")).hasSize(2);
    // As datas além do horizonte reduzido continuam guardadas, apenas fora de circulação.
    assertThat(
            count(
                "select count(*) from recurring_occurrence"
                    + " where user_id = ? and availability = 'ACTIVE'",
                userId(BOB)))
        .isEqualTo(3);
  }

  private JsonNode horizon(int days, long version) throws Exception {
    return ok(
        alice.put(BASE + "/settings", Map.of("horizonDays", days, "expectedVersion", version)));
  }

  private List<String> occurrenceKeys(UUID user) {
    return new ArrayList<>(
        jdbcTemplate.queryForList(
            "select concat_ws('/', rule_id, expected_on, id) from recurring_occurrence"
                + " where user_id = ? order by rule_id, expected_on",
            String.class,
            user));
  }
}
