package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.recurring.application.RecurringMaintenance;
import com.deltafinance.support.RecurringPluggyBase;
import java.time.Duration;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/** Importação real: chegada tardia, correções, remoção, recuperação e preservação do vínculo. */
class RecurringImportIT extends RecurringPluggyBase {

  private static final String ACCOUNT = "acc-import";
  private static final String MANUAL = "mode=MANUAL&from=2027-05-01&to=2027-05-31";

  @DynamicPropertySource
  static void autoConfirmDisabled(DynamicPropertyRegistry registry) {
    // Esta suíte caracteriza a revisão manual da F07; o reconhecimento automático tem suíte
    // própria para não misturar os dois contratos.
    registry.add("delta.matching.auto-confirm", () -> "false");
  }

  @Autowired private RecurringMaintenance maintenance;
  @Autowired private org.springframework.transaction.PlatformTransactionManager transactionManager;

  private String connection;
  private String account;
  private String occurrence;

  @BeforeEach
  void connectAccount() throws Exception {
    stubAccount("item-import", ACCOUNT, "BANK");
    stubTransaction(ACCOUNT, "t-0", "Padaria", "-12.00", "2027-05-02", "POSTED");
    connection = connect("item-import");
    account = importedAccount("BANK");
    expense(alice, "Internet", account, "2027-05-05", "100.00");
    occurrence = occurrenceId(alice, "Internet");
  }

  @Test
  void importacaoTardiaSugereSemConfirmarEPendenteSoEntraAposEfetivar() throws Exception {
    assertThat(candidates(alice, occurrence, "mode=SUGGESTED").path("items")).isEmpty();
    stubTransaction(ACCOUNT, "t-1", "Provedor", "-100.00", "2027-05-04", "PENDING");
    resync();
    assertThat(candidates(alice, occurrence, "mode=SUGGESTED").path("items")).isEmpty();

    replace(ACCOUNT, "t-1", "Provedor", "-100.00", "2027-05-04", "POSTED");
    resync();
    JsonNode page = candidates(alice, occurrence, "mode=SUGGESTED");
    assertThat(candidateIds(page)).containsExactly(importedTransaction("Provedor"));
    assertThat(page.path("extract").path("origin").asString()).isEqualTo("IMPORTED");
    // Candidato único nunca se confirma sozinho.
    assertThat(count("select count(*) from recurring_match")).isZero();

    jdbcTemplate.update(
        "update transaction set status = 'RECONCILED' where id = cast(? as uuid)",
        importedTransaction("Provedor"));
    assertThat(candidates(alice, occurrence, "mode=SUGGESTED").path("items")).hasSize(1);
  }

  @ParameterizedTest
  @ValueSource(strings = {"SUGGESTED", "MANUAL"})
  void correcaoDeValorOuDataDentroDaToleranciaInvalidaUmaVez(String mode) throws Exception {
    String source = confirmed("-100.00", "2027-05-04", mode);
    replace(ACCOUNT, "t-1", "Provedor", "-100.00", "2027-05-06", "POSTED");
    resync();

    assertInvalidated("SOURCE_CHANGED", 1);
    // Nova decisão explícita; correção só de valor invalida de novo.
    confirm(alice, occurrence, source, mode);
    replace(ACCOUNT, "t-1", "Provedor", "-99.00", "2027-05-06", "POSTED");
    resync();
    assertInvalidated("SOURCE_CHANGED", 2);
  }

  @ParameterizedTest
  @ValueSource(strings = {"SUGGESTED", "MANUAL"})
  void perdaERecuperacaoEntreLeiturasInvalidaMesmoVoltandoAoOriginal(String mode) throws Exception {
    confirmed("-100.00", "2027-05-04", mode);
    replace(ACCOUNT, "t-1", "Provedor", "-100.00", "2027-05-04", "PENDING");
    resync();
    replace(ACCOUNT, "t-1", "Provedor", "-100.00", "2027-05-04", "POSTED");
    resync();

    maintenance.run();
    maintenance.run();

    assertThat(count("select count(*) from recurring_history where action = 'MATCH_INVALIDATED'"))
        .isEqualTo(1);
    assertThat(detail(alice, occurrence).path("match").isNull()).isTrue();
    assertThat(candidates(alice, occurrence, MANUAL).path("items")).isNotEmpty();
  }

  @Test
  void reimportacaoIdenticaCategoriaERollbackConservamOVinculo() throws Exception {
    String source = confirmed("-100.00", "2027-05-04", "SUGGESTED");
    JsonNode identity = detail(alice, occurrence).path("match");
    String history = historyFingerprint();
    resync();
    long version = ok(alice.get("/api/v1/transactions/" + source)).path("version").asLong();
    ok(
        alice.patch(
            "/api/v1/transactions/" + source,
            Map.of(
                "categoryId", category(alice, "Casa importada", "EXPENSE"), "version", version)));
    // Correção desfeita antes do commit não avança a revisão material.
    new org.springframework.transaction.support.TransactionTemplate(transactionManager)
        .executeWithoutResult(
            status -> {
              jdbcTemplate.update(
                  "update transaction set status = 'PENDING' where id = cast(? as uuid)", source);
              status.setRollbackOnly();
            });
    maintenance.run();

    assertThat(detail(alice, occurrence).path("match")).isEqualTo(identity);
    assertThat(historyFingerprint()).isEqualTo(history);
    assertThat(summary(alice, "2027-05").path("groups").get(0).path("openCount").asInt()).isZero();
  }

  @Test
  void remocaoNaOrigemInvalidaEReabreEFalhaDeSincronizacaoPreserva() throws Exception {
    confirmed("-100.00", "2027-05-04", "SUGGESTED");
    PLUGGY.failPath("/transactions", 500, 10);
    resync();
    maintenance.run();
    assertThat(detail(alice, occurrence).path("match").isNull()).isFalse();

    PLUGGY.reset();
    PLUGGY.registerClient("client-previsoes", "secret-previsoes");
    stubAccount("item-import", ACCOUNT, "BANK");
    stubTransaction(ACCOUNT, "t-0", "Padaria", "-12.00", "2027-05-02", "POSTED");
    resync();

    assertInvalidated("SOURCE_CHANGED", 1);
    assertThat(candidates(alice, occurrence, MANUAL).path("items").toString())
        .doesNotContain("Provedor");
  }

  @Test
  void parIgnoradoPermaneceIgnoradoAposReimportar() throws Exception {
    stubTransaction(ACCOUNT, "t-1", "Provedor", "-100.00", "2027-05-04", "POSTED");
    resync();
    ok(
        alice.post(
            BASE + "/occurrences/" + occurrence + "/ignore",
            Map.of("transactionId", importedTransaction("Provedor"), "expectedVersion", 1)));
    resync();
    assertThat(candidates(alice, occurrence, "mode=SUGGESTED").path("items")).isEmpty();
    // O mesmo lançamento continua sugerível para a ocorrência seguinte quando couber.
    assertThat(count("select count(*) from recurring_match where state = 'IGNORED'")).isEqualTo(1);
  }

  private String confirmed(String amount, String day, String mode) throws Exception {
    stubTransaction(ACCOUNT, "t-1", "Provedor", amount, day, "POSTED");
    resync();
    String source = importedTransaction("Provedor");
    String rows = financialRows();
    confirm(alice, occurrence, source, mode);
    assertThat(financialRows()).isEqualTo(rows);
    return source;
  }

  private void resync() throws Exception {
    clock.advance(Duration.ofMinutes(2));
    sync(connection);
  }

  private void assertInvalidated(String reason, int times) throws Exception {
    JsonNode current = detail(alice, occurrence);
    assertThat(current.path("match").isNull()).isTrue();
    assertThat(current.path("occurrence").path("state").asString()).isEqualTo("UPCOMING");
    assertThat(
            jdbcTemplate.queryForList(
                "select reason from recurring_match where state = 'INVALIDATED'", String.class))
        .hasSize(times)
        .allMatch(value -> value.equals(reason) || value.equals("SOURCE_INELIGIBLE"));
    assertThat(summary(alice, "2027-05").path("groups").get(0).path("openCount").asInt())
        .isEqualTo(1);
  }

  private String historyFingerprint() {
    return jdbcTemplate.queryForObject(
        "select coalesce(string_agg(id::text, ',' order by sequence), '') from recurring_history",
        String.class);
  }
}
