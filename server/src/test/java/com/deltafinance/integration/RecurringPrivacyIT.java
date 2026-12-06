package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.support.RecurringPluggyBase;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;

/** Descarte do extrato, revogação do replay, remoção manual e isolamento. */
class RecurringPrivacyIT extends RecurringPluggyBase {

  @DynamicPropertySource
  static void manualMatchingOnly(DynamicPropertyRegistry registry) {
    // A suíte caracteriza a revisão manual da F07.
    registry.add("delta.matching.auto-confirm", () -> "false");
  }

  private static final String ACCOUNT = "acc-privado";
  private static final String SECRET_TEXT = "Descrição sintética sigilosa";
  private static final String KEY = "chave-previsoes-0001";

  private String connection;
  private String occurrence;
  private String source;
  private Map<String, Object> command;
  private JsonNode accepted;
  private String bobOccurrence;

  @BeforeEach
  void confirmedImportedPair() throws Exception {
    stubAccount("item-privado", ACCOUNT, "BANK");
    stubTransaction(ACCOUNT, "t-1", SECRET_TEXT, "-100.00", "2027-05-05", "POSTED");
    connection = connect("item-privado");
    expense(alice, "Internet", importedAccount("BANK"), "2027-05-05", "100.00");
    occurrence = occurrenceId(alice, "Internet");
    source = importedTransaction(SECRET_TEXT);
    String token =
        ok(previewRequest(alice, occurrence, source, "SUGGESTED")).path("reviewToken").asString();
    command = Map.of("transactionId", source, "mode", "SUGGESTED", "reviewToken", token);
    accepted = ok(send());

    String bobAccount = account(bob, "Conta B");
    expense(bob, "Aluguel B", bobAccount, "2027-05-05", "10.00");
    bobOccurrence = occurrenceId(bob, "Aluguel B");
    confirm(
        bob,
        bobOccurrence,
        transaction(bob, "DEBIT", bobAccount, "10.00", "Débito B", "2027-05-05"),
        "SUGGESTED");
  }

  @Test
  void repeticaoDentroDoPrazoDevolveOMesmoAceiteSemSegundoEfeito() throws Exception {
    assertThat(ok(send())).isEqualTo(accepted);
    assertThat(count("select count(*) from recurring_history where action = 'MATCH_CONFIRMED'"))
        .isEqualTo(2);
    // A mesma chave com outro conteúdo é conflito.
    alice
        .postWithHeader(
            matchesPath(),
            Map.of("transactionId", source, "mode", "MANUAL", "reviewToken", "1.x"),
            "Idempotency-Key",
            KEY)
        .andExpect(status().isConflict());
    // O aceite antigo não reativa um vínculo desfeito.
    undo(alice, accepted);
    ok(send());
    assertThat(detail(alice, occurrence).path("match").isNull()).isTrue();
  }

  @ParameterizedTest
  @ValueSource(strings = {"CONNECTION", "GLOBAL"})
  void descarteApagaCopiasDaOrigemERevogaOsComprovantes(String scope) throws Exception {
    discard(scope).andExpect(status().is2xxSuccessful());

    JsonNode revoked = json(send(), 409);
    assertThat(revoked.path("code").asString()).isEqualTo("RECURRING_RECEIPT_REVOKED");
    assertThat(revoked.toString()).doesNotContain(source).doesNotContain(SECRET_TEXT);

    JsonNode current = detail(alice, occurrence);
    assertThat(current.path("match").isNull()).isTrue();
    assertThat(current.path("transaction").isNull()).isTrue();
    assertThat(current.toString()).doesNotContain(source).doesNotContain(SECRET_TEXT);
    assertThat(current.path("decisions").toString())
        .contains("MATCH_CONFIRMED", "MATCH_INVALIDATED", "SOURCE_DISCARDED");
    String rule = current.path("occurrence").path("ruleId").asString();
    assertThat(ok(alice.get(BASE + "/rules/" + rule + "/history")).toString())
        .doesNotContain(source)
        .doesNotContain(SECRET_TEXT);
    assertThat(
            count(
                "select count(*) from recurring_match where user_id = ? and (transaction_id is not"
                    + " null or observed_amount_enc is not null or observed_posted_on is not null)",
                userId(ALICE)))
        .isZero();
    assertThat(count("select count(*) from recurring_match where purged_at is not null"))
        .isEqualTo(1);
    // B permanece intacto.
    assertThat(detail(bob, bobOccurrence).path("match").isNull()).isFalse();
  }

  @Test
  void desconexaoSemDescartePreservaVinculoEComprovante() throws Exception {
    alice.delete("/api/v1/connections/" + connection).andExpect(status().isNoContent());

    assertThat(ok(send())).isEqualTo(accepted);
    assertThat(detail(alice, occurrence).path("match").isNull()).isFalse();
  }

  @Test
  void falhaNoExpurgoDesfazTudoSemExporDados() throws Exception {
    jdbcTemplate.execute(
        "alter table recurring_history add constraint falha_sintetica"
            + " check (action <> 'MATCH_INVALIDATED') not valid");
    try {
      String body =
          discard("CONNECTION")
              .andExpect(status().is5xxServerError())
              .andReturn()
              .getResponse()
              .getContentAsString();
      assertThat(body).doesNotContain(SECRET_TEXT).doesNotContain("100.00").doesNotContain(source);
    } finally {
      jdbcTemplate.execute("alter table recurring_history drop constraint falha_sintetica");
    }
    assertThat(ok(send())).isEqualTo(accepted);
    assertThat(detail(alice, occurrence).path("transaction").path("id").asString())
        .isEqualTo(source);
    assertThat(
            count(
                // A reserva cria a linha na geração zero; o rollback não a avança.
                "select generation from idempotency_privacy_generation where user_id = ?",
                userId(ALICE)))
        .isZero();
  }

  @Test
  void exclusaoFisicaDeLancamentoManualInvalidaSemApagarADecisao() throws Exception {
    JsonNode current = detail(bob, bobOccurrence);
    String debit = current.path("transaction").path("id").asString();
    bob.delete("/api/v1/transactions/" + debit).andExpect(status().is2xxSuccessful());

    JsonNode after = detail(bob, bobOccurrence);
    assertThat(after.path("match").isNull()).isTrue();
    assertThat(after.path("decisions").toString())
        .contains("MATCH_CONFIRMED", "MATCH_INVALIDATED", "SOURCE_REMOVED");
    assertThat(
            count(
                "select count(*) from recurring_match where transaction_id = cast(? as uuid)",
                debit))
        .isEqualTo(1);
    assertThat(detail(alice, occurrence).path("match").isNull()).isFalse();
  }

  @Test
  void preenchimentoQueTerminaDepoisDoExpurgoNaoRepoeOComprovante() throws Exception {
    // Reserva anterior ao expurgo: a geração dela fica para trás.
    jdbcTemplate.update(
        "update idempotency_key set privacy_generation = privacy_generation - 1 where key = ?",
        KEY);

    JsonNode revoked = json(send(), 409);
    assertThat(revoked.path("code").asString()).isEqualTo("RECURRING_RECEIPT_REVOKED");
    assertThat(revoked.toString()).doesNotContain(source).doesNotContain(SECRET_TEXT);
  }

  @Test
  void aposVinteEQuatroHorasAChaveNaoDevolveOAceiteAntigo() throws Exception {
    undo(alice, accepted);
    moveTo("2027-05-06");

    // Expirada, a chave executa de novo: a revisão antiga é recusada, sem replay do aceite.
    JsonNode outcome = json(send(), 409);
    assertThat(outcome.path("code").asString()).isEqualTo("RECURRING_REVIEW_CHANGED");
    assertThat(detail(alice, occurrence).path("match").isNull()).isTrue();
  }

  @Test
  void excluirOTitularRemoveAsPrevisoesSemTocarEmB() throws Exception {
    UUID aliceId = userId(ALICE);
    alice
        .post("/api/v1/me/delete", Map.of("password", PASSWORD, "confirmation", "EXCLUIR"))
        .andExpect(status().is2xxSuccessful());

    for (String table :
        new String[] {
          "recurring_preference",
          "recurring_rule",
          "recurring_occurrence",
          "recurring_match",
          "recurring_history",
          "transaction_material_revision",
          "idempotency_privacy_generation",
          "idempotency_key"
        }) {
      assertThat(count("select count(*) from " + table + " where user_id = ?", aliceId))
          .as(table)
          .isZero();
    }
    assertThat(detail(bob, bobOccurrence).path("match").isNull()).isFalse();
  }

  private ResultActions send() throws Exception {
    return alice.postWithHeader(matchesPath(), command, "Idempotency-Key", KEY);
  }

  private String matchesPath() {
    return BASE + "/occurrences/" + UUID.fromString(occurrence) + "/matches";
  }

  private ResultActions discard(String scope) throws Exception {
    return "GLOBAL".equals(scope)
        ? alice.delete("/api/v1/integrations/pluggy?deleteImportedData=true")
        : alice.delete("/api/v1/connections/" + connection + "?deleteHistory=true");
  }
}
