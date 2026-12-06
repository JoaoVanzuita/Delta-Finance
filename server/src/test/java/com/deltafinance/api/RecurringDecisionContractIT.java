package com.deltafinance.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.RecurringTestBase;
import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/** Candidatos, prévia, confirmação, ignorar e desfazer: contrato e isolamento. */
class RecurringDecisionContractIT extends RecurringTestBase {

  @DynamicPropertySource
  static void manualMatchingOnly(DynamicPropertyRegistry registry) {
    // A suíte caracteriza a revisão manual da F07.
    registry.add("delta.matching.auto-confirm", () -> "false");
  }

  private String account;
  private String occurrence;
  private String first;
  private String second;

  @BeforeEach
  void pair() throws Exception {
    account = account(alice, "Conta decisão");
    expense(alice, "Aluguel", account, "2027-05-05", "1000.00");
    first = transaction(alice, "DEBIT", account, "1000.00", "Imobiliária", "2027-05-04");
    second = transaction(alice, "DEBIT", account, "980.00", "Imobiliária", "2027-05-04");
    occurrence = occurrenceId(alice, "Aluguel");
  }

  @Test
  void sugestaoExigeValorExatoEManualFlexibilizaDataEValor() throws Exception {
    String old = transaction(alice, "DEBIT", account, "1000.00", "Antigo", "2027-04-01");
    JsonNode suggested = candidates(alice, occurrence, "mode=SUGGESTED");
    assertThat(candidateIds(suggested)).containsExactly(first);
    assertThat(suggested.path("items").get(0).path("reasons").toString())
        .contains("EXACT_AMOUNT", "NEAR_DATE");
    JsonNode manual =
        candidates(alice, occurrence, "mode=MANUAL&from=2027-04-01&to=2027-05-31&pageSize=2");
    // Valor coincidente vem antes da proximidade de data.
    assertThat(candidateIds(manual)).containsExactly(first, old);
    JsonNode next =
        candidates(
            alice,
            occurrence,
            "mode=MANUAL&from=2027-04-01&to=2027-05-31&pageSize=2&cursor="
                + manual.path("nextCursor").asString());
    assertThat(candidateIds(next)).containsExactly(second);
    json(alice.get(BASE + "/occurrences/" + occurrence + "/candidates?mode=AUTO"), 422);
    json(alice.get(BASE + "/occurrences/" + occurrence + "/candidates?mode=MANUAL"), 422);
    json(previewRequest(alice, occurrence, second, "SUGGESTED"), 409);
    assertThat(count("select count(*) from recurring_match")).isZero();
  }

  @Test
  void respostaERecargaIdentificamOLancamentoEscolhidoEOVinculo() throws Exception {
    String rows = financialRows();
    JsonNode matched = confirm(alice, occurrence, second, "MANUAL");
    JsonNode identity = matched.path("match");
    assertThat(identity.path("transactionId").asString()).isEqualTo(second);
    assertThat(matched.path("transaction").path("id").asString()).isEqualTo(second);
    assertThat(identity.path("matchId").asString()).isNotEqualTo(second);
    assertThat(identity.path("version").asLong()).isEqualTo(1);
    assertThat(matched.path("occurrence").path("state").asString()).isEqualTo("MATCHED");

    JsonNode reloaded = detail(alice, occurrence);
    assertThat(reloaded.path("match")).isEqualTo(identity);
    assertThat(reloaded.path("transaction").path("id").asString()).isEqualTo(second);
    assertThat(reloaded.path("returnsToAgendaOnUndo").asBoolean()).isTrue();

    String undo = BASE + "/matches/" + identity.path("matchId").asString() + "/undo";
    json(alice.post(undo, Map.of("expectedVersion", 7)), 409);
    JsonNode undone = ok(alice.post(undo, Map.of("expectedVersion", 1)));
    assertThat(undone.path("matchState").asString()).isEqualTo("UNDONE");
    assertThat(undone.path("returnsToAgenda").asBoolean()).isTrue();
    json(alice.post(undo, Map.of("expectedVersion", 1)), 409);
    JsonNode after = detail(alice, occurrence);
    assertThat(after.path("match").isNull()).isTrue();
    assertThat(after.path("transaction").isNull()).isTrue();
    assertThat(after.path("decisions").toString()).contains("MATCH_CONFIRMED", "MATCH_UNDONE");
    assertThat(financialRows()).isEqualTo(rows);
  }

  @Test
  void ignorarAfastaSomenteOParEContinuaNaBuscaManual() throws Exception {
    String third = transaction(alice, "DEBIT", account, "1000.00", "Outro", "2027-05-06");
    String path = BASE + "/occurrences/" + occurrence + "/ignore";
    Map<String, Object> body = Map.of("transactionId", first, "expectedVersion", 1);
    assertThat(ok(alice.post(path, body)).path("state").asString()).isEqualTo("IGNORED");
    ok(alice.post(path, body));
    assertThat(count("select count(*) from recurring_history where action = 'SUGGESTION_IGNORED'"))
        .isEqualTo(1);
    assertThat(candidateIds(candidates(alice, occurrence, "mode=SUGGESTED")))
        .containsExactly(third);
    JsonNode manual = candidates(alice, occurrence, "mode=MANUAL&from=2027-05-01&to=2027-05-31");
    assertThat(candidateIds(manual)).contains(first);
    assertThat(manual.toString()).contains("PREVIOUSLY_IGNORED");
    confirm(alice, occurrence, first, "MANUAL");
  }

  @Test
  void associadaNaoPodeSerPuladaEPuladaEncerraABusca() throws Exception {
    JsonNode matched = confirm(alice, occurrence, first, "SUGGESTED");
    long version = matched.path("occurrence").path("version").asLong();
    String decision = BASE + "/occurrences/" + occurrence + "/decision";
    json(alice.post(decision, Map.of("action", "SKIP", "expectedVersion", version)), 409);
    JsonNode undone = undo(alice, matched);
    ok(
        alice.post(
            decision,
            Map.of(
                "action",
                "SKIP",
                "expectedVersion",
                undone.path("occurrence").path("version").asLong())));
    assertThat(candidates(alice, occurrence, "mode=SUGGESTED").path("items")).isEmpty();
    json(previewRequest(alice, occurrence, first, "SUGGESTED"), 409);
  }

  @Test
  void titularBNaoLeNemDecideSobreNadaDeA() throws Exception {
    String bobAccount = account(bob, "Conta B");
    expense(bob, "Aluguel B", bobAccount, "2027-05-05", "1000.00");
    String bobOccurrence = occurrenceId(bob, "Aluguel B");
    String bobDebit = transaction(bob, "DEBIT", bobAccount, "1000.00", "Débito B", "2027-05-05");
    JsonNode preview = ok(previewRequest(alice, occurrence, first, "SUGGESTED"));
    String token = preview.path("reviewToken").asString();
    String missing = UUID.randomUUID().toString();

    json(bob.get(BASE + "/occurrences/" + occurrence + "/candidates?mode=SUGGESTED"), 404);
    json(previewRequest(bob, occurrence, bobDebit, "MANUAL"), 404);
    // Lançamento alheio e inexistente respondem do mesmo modo.
    for (String foreign : List.of(first, missing)) {
      json(previewRequest(bob, bobOccurrence, foreign, "MANUAL"), 404);
      json(confirmRequest(bob, bobOccurrence, foreign, "MANUAL", token), 404);
      json(
          bob.post(
              BASE + "/occurrences/" + bobOccurrence + "/ignore",
              Map.of("transactionId", foreign, "expectedVersion", 1)),
          404);
    }
    // Revisão emitida para A não vale para o par de B.
    json(confirmRequest(bob, bobOccurrence, bobDebit, "MANUAL", token), 409);
    assertThat(candidateIds(candidates(bob, bobOccurrence, "mode=SUGGESTED")))
        .containsExactly(bobDebit);

    JsonNode matched = confirm(alice, occurrence, first, "SUGGESTED");
    String matchId = matched.path("match").path("matchId").asString();
    for (String id : List.of(matchId, missing)) {
      json(bob.post(BASE + "/matches/" + id + "/undo", Map.of("expectedVersion", 1)), 404);
    }
    json(bob.get(BASE + "/occurrences/" + occurrence), 404);
    assertThat(detail(alice, occurrence).path("match").path("matchId").asString())
        .isEqualTo(matchId);
  }

  @Test
  void escritasExigemSessaoECsrfERecusamTitularNoCorpo() throws Exception {
    AuthTestClient anonymous = new AuthTestClient(mockMvc, jsonMapper).csrf();
    anonymous
        .get(BASE + "/occurrences/" + occurrence + "/candidates?mode=SUGGESTED")
        .andExpect(status().isUnauthorized());
    for (String path :
        List.of(
            "/occurrences/" + occurrence + "/preview",
            "/occurrences/" + occurrence + "/matches",
            "/occurrences/" + occurrence + "/ignore",
            "/occurrences/" + occurrence + "/decision",
            "/matches/" + UUID.randomUUID() + "/undo")) {
      anonymous.post(BASE + path, Map.of()).andExpect(status().isUnauthorized());
      mockMvc
          .perform(
              post(BASE + path)
                  .cookie(new Cookie(AuthTestClient.SESSION_COOKIE, alice.sessionId()))
                  .contentType(MediaType.APPLICATION_JSON)
                  .content("{}"))
          .andExpect(status().isForbidden());
    }
    json(
        alice.post(
            BASE + "/occurrences/" + occurrence + "/preview",
            Map.of("transactionId", first, "mode", "SUGGESTED", "userId", missingId())),
        422);
    json(confirmRequest(alice, occurrence, first, "SUGGESTED", "1.forjado"), 409);
    assertThat(count("select count(*) from recurring_match")).isZero();
  }

  private static String missingId() {
    return UUID.randomUUID().toString();
  }
}
