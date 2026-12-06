package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.support.RecurringPluggyBase;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Reconhecimento automático de ocorrências fixas depois da importação bancária. */
class RecurringAutoMatchIT extends RecurringPluggyBase {

  private static final String ACCOUNT = "acc-auto";
  private static final String MANUAL = "mode=MANUAL&from=2027-05-01&to=2027-05-31";

  private String connection;
  private String account;
  private String occurrence;

  @BeforeEach
  void connectAccount() throws Exception {
    stubAccount("item-auto", ACCOUNT, "BANK");
    stubTransaction(ACCOUNT, "t-0", "Padaria", "-12.00", "2027-05-02", "POSTED");
    connection = connect("item-auto");
    account = importedAccount("BANK");
    expense(alice, "Internet", account, "2027-05-05", "100.00");
    occurrence = occurrenceId(alice, "Internet");
  }

  @Test
  void reconheceFixaExataUnicaEDesfazerVetaNovaImportacao() throws Exception {
    stubTransaction(ACCOUNT, "t-1", "Provedor", "-100.00", "2027-05-04", "POSTED");
    sync(connection);

    JsonNode detail = detail(alice, occurrence);
    assertThat(detail.path("match").isNull()).isFalse();
    assertThat(detail.path("match").path("matchId").asString()).isNotBlank();
    assertThat(detail.path("occurrence").path("matchOrigin").asString()).isEqualTo("AUTO");
    assertThat(summary(alice, "2027-05").path("groups").get(0).path("openCount").asInt()).isZero();
    assertThat(
            jdbcTemplate.queryForObject(
                "select origin from recurring_match where state = 'ACTIVE'", String.class))
        .isEqualTo("AUTO");

    String matchId = detail.path("match").path("matchId").asString();
    long version = detail.path("match").path("version").asLong();
    ok(
        alice.post(
            "/api/v1/recurring/matches/" + matchId + "/undo", Map.of("expectedVersion", version)));
    assertThat(detail(alice, occurrence).path("match").isNull()).isTrue();
    assertThat(count("select count(*) from recurring_match where state = 'UNDONE'")).isEqualTo(1);
    assertThat(summary(alice, "2027-05").path("groups").get(0).path("openCount").asInt())
        .isEqualTo(1);

    // Reimportar os mesmos dados respeita o veto do par desfeito.
    sync(connection);
    assertThat(detail(alice, occurrence).path("match").isNull()).isTrue();
    assertThat(count("select count(*) from recurring_match where state = 'ACTIVE'")).isZero();
  }

  @Test
  void doisCandidatosNaoAssociamAutomaticamente() throws Exception {
    stubTransaction(ACCOUNT, "t-1", "Provedor A", "-100.00", "2027-05-04", "POSTED");
    stubTransaction(ACCOUNT, "t-2", "Provedor B", "-100.00", "2027-05-05", "POSTED");
    sync(connection);

    assertThat(detail(alice, occurrence).path("match").isNull()).isTrue();
    assertThat(count("select count(*) from recurring_match where origin = 'AUTO'")).isZero();
    assertThat(candidates(alice, occurrence, "mode=SUGGESTED").path("items")).hasSize(2);
  }

  @Test
  void valorDiferenteOuVariableNaoAssocia() throws Exception {
    stubTransaction(ACCOUNT, "t-1", "Provedor", "-99.00", "2027-05-04", "POSTED");
    sync(connection);

    assertThat(detail(alice, occurrence).path("match").isNull()).isTrue();
    assertThat(count("select count(*) from recurring_match")).isZero();
  }
}
