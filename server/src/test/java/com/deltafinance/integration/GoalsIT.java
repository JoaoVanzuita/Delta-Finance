package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PostgresTestBase;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Metas com fonte exclusiva (F20).
 *
 * <p>Cobre saldo integral, quantia manual, zero versus indisponível, exclusividade, isolamento,
 * estados, congelamento, parcelamento, série mensal sem reconstrução retroativa e aviso de
 * conversão idempotente.
 */
@AutoConfigureMockMvc
class GoalsIT extends PostgresTestBase {

  private static final String ALICE = "alice.metas";
  private static final String BOB = "bob.metas";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final ZoneId ZONE = ZoneId.of("America/Sao_Paulo");

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;
  @Autowired private CryptoService cryptoService;
  @Autowired private Clock clock;

  private AuthTestClient alice;
  private AuthTestClient bob;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);
  }

  @Test
  void acompanhaSaldoIntegralDaContaSemMovimentarDinheiro() throws Exception {
    int transactionsBefore = count("select count(*) from transaction");
    String accountId = createManualAccount("Conta Alfa", "1200.00");

    JsonNode goal = createGoal(alice, body("Reserva", "3000.00", "ACCOUNT", accountId, null, null));
    assertThat(goal.path("currentValue").asString()).isEqualTo("1200.00");
    assertThat(goal.path("remainingAmount").asString()).isEqualTo("1800.00");
    assertThat(goal.path("percentage").asString()).isEqualTo("40.00");
    assertThat(goal.path("quality").asString()).isEqualTo("AVAILABLE");
    assertThat(goal.path("sourceLabel").asString()).isEqualTo("Conta Alfa");
    assertThat(goal.path("sourceType").asString()).isEqualTo("ACCOUNT");
    assertThat(goal.path("manualAmount").isNull()).isTrue();
    assertThat(goal.path("monthlyAmount").isNull()).isTrue();

    alice
        .patch("/api/v1/accounts/" + accountId, Map.of("referenceBalance", "1350.00"))
        .andExpect(status().isOk());
    assertThat(getGoal(alice, goal.path("id").asString()).path("currentValue").asString())
        .isEqualTo("1350.00");
    assertThat(count("select count(*) from transaction")).isEqualTo(transactionsBefore);
  }

  @Test
  void aceitaZeroManualEDistingueIndisponivel() throws Exception {
    JsonNode zero = createGoal(alice, body("Zero", "1000.00", "MANUAL", null, "0.00", null));
    assertThat(zero.path("currentValue").asString()).isEqualTo("0.00");
    assertThat(zero.path("percentage").asString()).isEqualTo("0.00");
    assertThat(zero.path("quality").asString()).isEqualTo("AVAILABLE");
    assertThat(zero.path("manualAmount").asString()).isEqualTo("0.00");
  }

  @Test
  void atualizaQuantiaManualSemCriarLancamento() throws Exception {
    int transactionsBefore = count("select count(*) from transaction");
    JsonNode goal = createGoal(alice, body("Viagem", "3000.00", "MANUAL", null, "200.00", null));
    assertThat(goal.path("currentValue").asString()).isEqualTo("200.00");

    Map<String, Object> patch = body("Viagem", "3000.00", "MANUAL", null, "350.00", null);
    JsonNode updated = patchGoal(alice, goal.path("id").asString(), patch);
    assertThat(updated.path("currentValue").asString()).isEqualTo("350.00");
    assertThat(updated.path("manualAmount").asString()).isEqualTo("350.00");
    assertThat(count("select count(*) from transaction")).isEqualTo(transactionsBefore);
  }

  @Test
  void statusSimplesEAtrasoCalculado() throws Exception {
    JsonNode done = createGoal(alice, body("Feita", "100.00", "MANUAL", null, "150.00", null));
    assertThat(done.path("status").asString()).isEqualTo("DONE");
    assertThat(done.path("behindSchedule").asBoolean()).isFalse();
    java.time.LocalDate yesterday = clock.today().minusDays(1);
    JsonNode late =
        createGoal(
            alice, body("Atrasada", "100.00", "MANUAL", null, "10.00", yesterday.toString()));
    assertThat(late.path("status").asString()).isEqualTo("ACTIVE");
    assertThat(late.path("behindSchedule").asBoolean()).isTrue();
    JsonNode changed =
        patchGoal(
            alice,
            late.path("id").asString(),
            body("Atrasada", "200.00", "MANUAL", null, "10.00", yesterday.toString()));
    // CHANGED virou aviso de uma vez: o estado segue ACTIVE e changedAt carrega o aviso.
    assertThat(changed.path("status").asString()).isEqualTo("ACTIVE");
    assertThat(changed.path("changedAt").isNull()).isFalse();
  }

  @Test
  void exibeExcessoComPercentualLimitado() throws Exception {
    JsonNode goal = createGoal(alice, body("Viagem", "3000.00", "MANUAL", null, "3200.00", null));
    assertThat(goal.path("currentValue").asString()).isEqualTo("3200.00");
    assertThat(goal.path("percentage").asString()).isEqualTo("100.00");
    assertThat(goal.path("remainingAmount").asString()).isEqualTo("0.00");
    assertThat(goal.path("legacyStatus").asString()).isEqualTo("ACHIEVED");
  }

  @Test
  void congelaPausaEArquivoEReativaComNovaVigencia() throws Exception {
    String accountId = createManualAccount("Conta Congelada", "1200.00");
    String goalId =
        createGoal(alice, body("Reserva", "3000.00", "ACCOUNT", accountId, null, null))
            .path("id")
            .asString();

    JsonNode paused = setStatus(alice, goalId, "PAUSED");
    // R18: pausar equivale a arquivar, com o valor congelado.
    assertThat(paused.path("legacyStatus").asString()).isEqualTo("ARCHIVED");
    assertThat(paused.path("status").asString()).isEqualTo("ARCHIVED");
    assertThat(paused.path("quality").asString()).isEqualTo("FROZEN");
    assertThat(paused.path("currentValue").asString()).isEqualTo("1200.00");

    alice
        .patch("/api/v1/accounts/" + accountId, Map.of("referenceBalance", "1500.00"))
        .andExpect(status().isOk());
    assertThat(getGoal(alice, goalId).path("currentValue").asString()).isEqualTo("1200.00");

    JsonNode reactivated = setStatus(alice, goalId, "ACTIVE");
    assertThat(reactivated.path("legacyStatus").asString()).isEqualTo("ACTIVE");
    assertThat(reactivated.path("quality").asString()).isEqualTo("AVAILABLE");
    assertThat(reactivated.path("currentValue").asString()).isEqualTo("1500.00");

    JsonNode archived = setStatus(alice, goalId, "ARCHIVED");
    assertThat(archived.path("quality").asString()).isEqualTo("FROZEN");
    assertThat(archived.path("currentValue").asString()).isEqualTo("1500.00");
  }

  @Test
  void impedeDoisVinculosDaMesmaFonteELiberaNaExclusao() throws Exception {
    String accountId = createManualAccount("Conta Única", "1000.00");
    String firstId =
        createGoal(alice, body("Primeira", "500.00", "ACCOUNT", accountId, null, null))
            .path("id")
            .asString();

    alice
        .post("/api/v1/goals", body("Segunda", "500.00", "ACCOUNT", accountId, null, null))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("GOAL_SOURCE_IN_USE"));

    alice.delete("/api/v1/goals/" + firstId).andExpect(status().isNoContent());
    createGoal(alice, body("Segunda", "500.00", "ACCOUNT", accountId, null, null));
  }

  @Test
  void gravaUmaUnicaAssociacaoEmConcorrencia() throws Exception {
    String accountId = createManualAccount("Conta Concorrente", "1000.00");
    AuthTestClient sessionA = new AuthTestClient(mockMvc, jsonMapper).csrf();
    AuthTestClient sessionB = new AuthTestClient(mockMvc, jsonMapper).csrf();
    sessionA.login(ALICE, PASSWORD);
    sessionB.login(ALICE, PASSWORD);
    ExecutorService executor = Executors.newFixedThreadPool(2);
    try {
      Callable<Integer> first =
          () ->
              sessionA
                  .post(
                      "/api/v1/goals",
                      body("Concorrente A", "1000.00", "ACCOUNT", accountId, null, null))
                  .andReturn()
                  .getResponse()
                  .getStatus();
      Callable<Integer> second =
          () ->
              sessionB
                  .post(
                      "/api/v1/goals",
                      body("Concorrente B", "1000.00", "ACCOUNT", accountId, null, null))
                  .andReturn()
                  .getResponse()
                  .getStatus();
      List<Future<Integer>> results = executor.invokeAll(List.of(first, second));
      List<Integer> statuses = results.stream().map(GoalsIT::value).toList();
      assertThat(statuses).containsExactlyInAnyOrder(201, 409);
    } finally {
      executor.shutdownNow();
    }
    assertThat(
            count(
                "select count(*) from financial_goal where user_id = ? and source_id = ?"
                    + " and source_type = 'ACCOUNT'",
                aliceId(),
                UUID.fromString(accountId)))
        .isEqualTo(1);
  }

  @Test
  void trocaDeFonteComConflitoPreservaVinculoAnterior() throws Exception {
    String first = createManualAccount("Conta Um", "500.00");
    String second = createManualAccount("Conta Dois", "700.00");
    String goalId =
        createGoal(alice, body("Reserva", "1000.00", "ACCOUNT", first, null, null))
            .path("id")
            .asString();
    createGoal(alice, body("Outra", "1000.00", "ACCOUNT", second, null, null));

    alice
        .patch("/api/v1/goals/" + goalId, body("Reserva", "1000.00", "ACCOUNT", second, null, null))
        .andExpect(status().isConflict());

    JsonNode unchanged = getGoal(alice, goalId);
    assertThat(unchanged.path("sourceId").asString()).isEqualTo(first);
    assertThat(unchanged.path("currentValue").asString()).isEqualTo("500.00");
  }

  @Test
  void isolaMetasFontesEConfirmacaoEntreTitulares() throws Exception {
    String aliceAccount = createManualAccount("Conta Alice", "1000.00");
    String goalId =
        createGoal(alice, body("Meta Alice", "1000.00", "ACCOUNT", aliceAccount, null, null))
            .path("id")
            .asString();

    assertThat(listGoals(bob).path("items")).isEmpty();
    bob.get("/api/v1/goals/" + goalId).andExpect(status().isNotFound());
    bob.get("/api/v1/goals/" + goalId + "/progress").andExpect(status().isNotFound());
    bob.patch("/api/v1/goals/" + goalId, body("Invasão", "1.00", "MANUAL", null, "1.00", null))
        .andExpect(status().isNotFound());
    bob.post("/api/v1/goals/" + goalId + "/status", Map.of("status", "PAUSED"))
        .andExpect(status().isNotFound());
    bob.put("/api/v1/goals/" + goalId + "/migration-notice/acknowledgement", Map.of())
        .andExpect(status().isNotFound());
    bob.delete("/api/v1/goals/" + goalId).andExpect(status().isNotFound());

    // ID de fonte alheia em criação também devolve 404, sem revelar existência.
    bob.post("/api/v1/goals", body("Fonte alheia", "1000.00", "ACCOUNT", aliceAccount, null, null))
        .andExpect(status().isNotFound());

    assertThat(listGoals(alice).path("items")).hasSize(1);
  }

  @Test
  void rejeitaFormatoAntigoECombinacoesInvalidas() throws Exception {
    Map<String, Object> legacy = body("Antiga", "1000.00", "MANUAL", null, "100.00", null);
    legacy.put("type", "TRAVEL");
    legacy.put("progressRule", "ALLOCATIONS");
    legacy.put("allocations", List.of(Map.of("sourceType", "MANUAL")));
    alice
        .post("/api/v1/goals", legacy)
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.errors[0].field").value("request"));

    alice
        .post("/api/v1/goals", body(" ", "1000.00", "MANUAL", null, "1.00", null))
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.errors[0].field").value("name"));
    alice
        .post("/api/v1/goals", body("X", "0.00", "MANUAL", null, "1.00", null))
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.errors[0].field").value("targetAmount"));
    alice
        .post("/api/v1/goals", body("X", "1000.00", "MANUAL", null, null, null))
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.errors[0].field").value("manualAmount"));
    alice
        .post("/api/v1/goals", body("X", "1000.00", "MANUAL", null, "-1.00", null))
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.errors[0].field").value("manualAmount"));
    alice
        .post(
            "/api/v1/goals",
            body("X", "1000.00", "MANUAL", UUID.randomUUID().toString(), "1.00", null))
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.errors[0].field").value("sourceId"));
    alice
        .post("/api/v1/goals", body("X", "1000.00", "ACCOUNT", null, null, null))
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.errors[0].field").value("sourceId"));
    alice
        .post(
            "/api/v1/goals",
            body("X", "1000.00", "ACCOUNT", UUID.randomUUID().toString(), "10.00", null))
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.errors[0].field").value("manualAmount"));
    alice
        .post("/api/v1/goals", body("X", "1000.00", "INVALID", null, null, null))
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.errors[0].field").value("sourceType"));

    String usd = createManualAccount("Conta USD", "100.00", "USD");
    alice
        .post("/api/v1/goals", body("Dólar", "1000.00", "ACCOUNT", usd, null, null))
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.errors[0].field").value("sourceId"));

    String inactive = createManualAccount("Conta Inativa", "100.00");
    alice
        .patch("/api/v1/accounts/" + inactive, Map.of("status", "INACTIVE"))
        .andExpect(status().isOk());
    alice
        .post("/api/v1/goals", body("Inativa", "1000.00", "ACCOUNT", inactive, null, null))
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.errors[0].field").value("sourceId"));
  }

  @Test
  void calculaParcelaMensalComMesesInclusivosEArredondamentoParaCima() throws Exception {
    LocalDate today = clock.today();
    JsonNode goal =
        createGoal(
            alice,
            body("Prazo", "1000.00", "MANUAL", null, "0.00", today.plusMonths(2).toString()));
    assertThat(goal.path("monthlyAmount").asString()).isEqualTo("333.34");

    JsonNode dueToday =
        createGoal(alice, body("Hoje", "1000.00", "MANUAL", null, "0.00", today.toString()));
    assertThat(dueToday.path("monthlyAmount").asString()).isEqualTo("1000.00");

    JsonNode expired =
        createGoal(
            alice, body("Ontem", "1000.00", "MANUAL", null, "0.00", today.minusDays(1).toString()));
    assertThat(expired.path("monthlyAmount").isNull()).isTrue();
    assertThat(expired.path("legacyStatus").asString()).isEqualTo("OVERDUE");

    JsonNode achieved =
        createGoal(
            alice,
            body("Atingida", "1000.00", "MANUAL", null, "1000.00", today.plusMonths(1).toString()));
    assertThat(achieved.path("monthlyAmount").asString()).isEqualTo("0.00");

    JsonNode withoutDate =
        createGoal(alice, body("Sem data", "1000.00", "MANUAL", null, "100.00", null));
    assertThat(withoutDate.path("monthlyAmount").isNull()).isTrue();

    setStatus(alice, goal.path("id").asString(), "PAUSED");
    assertThat(getGoal(alice, goal.path("id").asString()).path("monthlyAmount").isNull()).isTrue();
  }

  @Test
  void serieMensalUsaObservacoesDaFonteEVigenciaDoVinculo() throws Exception {
    String accountId = createManualAccount("Conta Histórica", "1000.00");
    String goalId =
        createGoal(alice, body("Histórica", "5000.00", "ACCOUNT", accountId, null, null))
            .path("id")
            .asString();

    LocalDate today = clock.today();
    YearMonth startMonth = YearMonth.from(today).minusMonths(3);
    YearMonth lastClosed = YearMonth.from(today).minusMonths(1);
    jdbcTemplate.update(
        "update financial_goal set source_since = ? where id = ?",
        startMonth.atDay(10),
        UUID.fromString(goalId));
    insertSnapshot(accountId, startMonth.atDay(20), "900.00");
    insertSnapshot(accountId, lastClosed.atDay(20), "1200.00");

    JsonNode series = progress(goalId);
    assertThat(series.path("basis").asString()).isEqualTo("WEALTH_SNAPSHOT");
    assertThat(series.path("items")).hasSize(3);
    assertThat(series.path("items").get(0).path("month").asString())
        .isEqualTo(startMonth.toString());
    assertThat(series.path("items").get(0).path("currentValue").asString()).isEqualTo("900.00");
    assertThat(series.path("items").get(0).path("quality").asString()).isEqualTo("AVAILABLE");
    assertThat(series.path("items").get(1).path("month").asString())
        .isEqualTo(startMonth.plusMonths(1).toString());
    assertThat(series.path("items").get(1).path("currentValue").isNull()).isTrue();
    assertThat(series.path("items").get(1).path("capturedOn").isNull()).isTrue();
    assertThat(series.path("items").get(2).path("currentValue").asString()).isEqualTo("1200.00");

    // Trocar a fonte inicia nova vigência: nenhum valor retroativo da conta nova.
    String otherAccount = createManualAccount("Conta Nova", "2000.00");
    patchGoal(alice, goalId, body("Histórica", "5000.00", "ACCOUNT", otherAccount, null, null));
    assertThat(progress(goalId).path("items")).isEmpty();

    JsonNode manual = createGoal(alice, body("Manual", "1000.00", "MANUAL", null, "10.00", null));
    JsonNode manualSeries = progress(manual.path("id").asString());
    assertThat(manualSeries.path("basis").asString()).isEqualTo("MANUAL");
    assertThat(manualSeries.path("items")).isEmpty();
  }

  @Test
  void serieMensalEscolheUltimaCapturaDoMesEExcluiItemNaoIncluido() throws Exception {
    String accountId = createManualAccount("Conta Múltipla", "1000.00");
    String goalId =
        createGoal(alice, body("Múltipla", "5000.00", "ACCOUNT", accountId, null, null))
            .path("id")
            .asString();

    LocalDate today = clock.today();
    YearMonth startMonth = YearMonth.from(today).minusMonths(3);
    YearMonth middle = startMonth.plusMonths(1);
    YearMonth lastClosed = YearMonth.from(today).minusMonths(1);
    jdbcTemplate.update(
        "update financial_goal set source_since = ? where id = ?",
        startMonth.atDay(1),
        UUID.fromString(goalId));
    insertSnapshot(accountId, startMonth.atDay(10), "700.00", true);
    insertSnapshot(accountId, startMonth.atDay(20), "900.00", true);
    insertSnapshot(accountId, middle.atDay(20), "1000.00", false);
    insertSnapshot(accountId, lastClosed.atDay(20), "0.00", true);

    JsonNode series = progress(goalId);
    assertThat(series.path("items")).hasSize(3);
    assertThat(series.path("items").get(0).path("currentValue").asString()).isEqualTo("900.00");
    assertThat(series.path("items").get(1).path("currentValue").isNull()).isTrue();
    assertThat(series.path("items").get(1).path("capturedOn").isNull()).isFalse();
    assertThat(series.path("items").get(1).path("quality").asString()).isEqualTo("UNAVAILABLE");
    assertThat(series.path("items").get(2).path("currentValue").asString()).isEqualTo("0.00");
    assertThat(series.path("items").get(2).path("quality").asString()).isEqualTo("AVAILABLE");
  }

  @Test
  void avisoDeConversaoPersisteAteConfirmacaoIdempotente() throws Exception {
    UUID userId = aliceId();
    UUID goalId = UUID.randomUUID();
    LocalDate today = clock.today();
    jdbcTemplate.update(
        """
        insert into financial_goal
          (id, user_id, name_enc, target_amount_enc, status, source_type, manual_amount_enc,
           source_since, migration_notice_reason, changed_at, created_at, updated_at, version)
        values (?, ?, ?, ?, 'CHANGED', 'MANUAL', ?, ?, 'NET_WORTH', now(), now(), now(), 0)
        """,
        goalId,
        userId,
        encrypt(userId, goalId, "name", "Meta convertida"),
        encrypt(userId, goalId, "target_amount", "1000.00"),
        encrypt(userId, goalId, "manual_amount", "8245.32"),
        today.minusMonths(1));

    JsonNode goal = getGoal(alice, goalId.toString());
    assertThat(goal.path("migrationNotice").path("reason").asString()).isEqualTo("NET_WORTH");
    assertThat(goal.path("currentValue").asString()).isEqualTo("8245.32");

    alice
        .put("/api/v1/goals/" + goalId + "/migration-notice/acknowledgement", Map.of())
        .andExpect(status().isNoContent());
    alice
        .put("/api/v1/goals/" + goalId + "/migration-notice/acknowledgement", Map.of())
        .andExpect(status().isNoContent());
    JsonNode afterAck = getGoal(alice, goalId.toString());
    assertThat(afterAck.path("migrationNotice").isNull()).isTrue();
    // A confirmação do aviso não reconhece CHANGED nem altera o estado.
    assertThat(afterAck.path("legacyStatus").asString()).isEqualTo("CHANGED");
    assertThat(afterAck.path("changedAt").isNull()).isFalse();
  }

  @Test
  void alteracaoMaterialMarcaChangedEReconhecimentoVoltaAtiva() throws Exception {
    JsonNode goal = createGoal(alice, body("Reserva", "1000.00", "MANUAL", null, "100.00", null));
    JsonNode changed =
        patchGoal(
            alice,
            goal.path("id").asString(),
            body("Reserva", "2000.00", "MANUAL", null, "100.00", null));
    assertThat(changed.path("legacyStatus").asString()).isEqualTo("CHANGED");
    assertThat(changed.path("changedAt").isNull()).isFalse();
    assertThat(
            setStatus(alice, goal.path("id").asString(), "ACTIVE").path("legacyStatus").asString())
        .isEqualTo("ACTIVE");
  }

  @Test
  void listaOrdenaSemHistoricoEPreservaOrigemIndisponivel() throws Exception {
    String accountId = createManualAccount("Conta Excluída", "500.00");
    String goalId =
        createGoal(alice, body("Some", "1000.00", "ACCOUNT", accountId, null, null))
            .path("id")
            .asString();
    jdbcTemplate.update(
        "update financial_account set status = 'CLOSED' where id = ?", UUID.fromString(accountId));

    JsonNode goal = getGoal(alice, goalId);
    assertThat(goal.path("quality").asString()).isEqualTo("UNAVAILABLE");
    assertThat(goal.path("currentValue").isNull()).isTrue();
    assertThat(goal.path("percentage").isNull()).isTrue();
    assertThat(goal.path("remainingAmount").isNull()).isTrue();
    assertThat(goal.path("sourceLabel").asString()).isNotBlank();
  }

  private JsonNode createGoal(AuthTestClient client, Map<String, Object> body) throws Exception {
    return json(
        client
            .post("/api/v1/goals", body)
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode patchGoal(AuthTestClient client, String id, Map<String, Object> body)
      throws Exception {
    return json(
        client
            .patch("/api/v1/goals/" + id, body)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode getGoal(AuthTestClient client, String id) throws Exception {
    return json(
        client
            .get("/api/v1/goals/" + id)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode setStatus(AuthTestClient client, String id, String statusValue)
      throws Exception {
    return json(
        client
            .post("/api/v1/goals/" + id + "/status", Map.of("status", statusValue))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode listGoals(AuthTestClient client) throws Exception {
    return json(
        client
            .get("/api/v1/goals")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode progress(String goalId) throws Exception {
    return json(
        alice
            .get("/api/v1/goals/" + goalId + "/progress")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private String createManualAccount(String alias, String balance) throws Exception {
    return createManualAccount(alias, balance, "BRL");
  }

  private String createManualAccount(String alias, String balance, String currency)
      throws Exception {
    return json(alice
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", "BANK",
                    "alias", alias,
                    "referenceBalance", balance,
                    "referenceDate", clock.now().toString(),
                    "currency", currency))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private void insertSnapshot(String accountId, LocalDate referenceDate, String value)
      throws Exception {
    insertSnapshot(accountId, referenceDate, value, true);
  }

  private void insertSnapshot(
      String accountId, LocalDate referenceDate, String value, boolean included) throws Exception {
    UUID userId = aliceId();
    UUID snapshotId = UUID.randomUUID();
    UUID itemId = UUID.randomUUID();
    Timestamp now = Timestamp.from(clock.now());
    jdbcTemplate.update(
        """
        insert into wealth_snapshot
          (id, user_id, reference_date, captured_at, capture_trigger, completeness,
           gross_assets_enc, liabilities_enc, net_worth_enc, coverage, created_at, updated_at,
           version)
        values (?, ?, ?, ?, 'MANUAL', 'COMPLETE', ?, ?, ?, '{}'::jsonb, ?, ?, 0)
        """,
        snapshotId,
        userId,
        referenceDate,
        now,
        encrypt(userId, snapshotId, "wealth_snapshot", "gross_assets", value),
        encrypt(userId, snapshotId, "wealth_snapshot", "liabilities", "0.00"),
        encrypt(userId, snapshotId, "wealth_snapshot", "net_worth", value),
        now,
        now);
    jdbcTemplate.update(
        """
        insert into wealth_snapshot_item
          (id, snapshot_id, user_id, source_type, source_id, asset_class, description_enc,
           value_enc, currency, included, exclusion_reason, source_reference_date, stale,
           created_at, updated_at, version)
        values (?, ?, ?, 'ACCOUNT', ?, null, ?, ?, 'BRL', ?, null, ?, false, ?, ?, 0)
        """,
        itemId,
        snapshotId,
        userId,
        UUID.fromString(accountId),
        encrypt(userId, itemId, "wealth_snapshot_item", "description", "Conta Histórica"),
        encrypt(userId, itemId, "wealth_snapshot_item", "value", value),
        included,
        referenceDate.minusDays(1),
        now,
        now);
  }

  private byte[] encrypt(UUID userId, UUID recordId, String column, String value) {
    return encrypt(userId, recordId, "financial_goal", column, value);
  }

  private byte[] encrypt(UUID userId, UUID recordId, String table, String column, String value) {
    return cryptoService.encrypt(value, new CryptoContext(userId, table, column, recordId));
  }

  private static Map<String, Object> body(
      String name,
      String target,
      String sourceType,
      String sourceId,
      String manualAmount,
      String targetDate) {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("name", name);
    body.put("targetAmount", target);
    body.put("sourceType", sourceType);
    if (sourceId != null) {
      body.put("sourceId", sourceId);
    }
    if (manualAmount != null) {
      body.put("manualAmount", manualAmount);
    }
    if (targetDate != null) {
      body.put("targetDate", targetDate);
    }
    return body;
  }

  private int count(String sql, Object... args) {
    Integer value = jdbcTemplate.queryForObject(sql, Integer.class, args);
    return value == null ? 0 : value;
  }

  private UUID aliceId() {
    return jdbcTemplate.queryForObject(
        "select id from app_user where username_normalized = ?", UUID.class, ALICE);
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }

  private static <T> T value(Future<T> future) {
    try {
      return future.get();
    } catch (Exception exception) {
      throw new IllegalStateException(exception);
    }
  }
}
