package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.support.RecurringTestBase;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/** Revisão material gravada pelos produtores, inclusive quando o fato volta ao original. */
class RecurringRevisionIT extends RecurringTestBase {

  @DynamicPropertySource
  static void manualMatchingOnly(DynamicPropertyRegistry registry) {
    // A suíte caracteriza a revisão manual da F07.
    registry.add("delta.matching.auto-confirm", () -> "false");
  }

  private String bank;
  private String debit;
  private String occurrence;
  private String bobDebit;

  @BeforeEach
  void confirmedPair() throws Exception {
    bank = account(alice, "Conta A");
    expense(alice, "Internet", bank, "2027-05-05", "100.00");
    debit = transaction(alice, "DEBIT", bank, "100.00", "Débito A", "2027-05-05");
    occurrence = occurrenceId(alice, "Internet");
    confirm(alice, occurrence, debit, "SUGGESTED");
    bobDebit =
        transaction(bob, "DEBIT", account(bob, "Conta B"), "100.00", "Débito B", "2027-05-05");
  }

  @Test
  void contaDeInvestimentoIdaEVoltaInvalidaUmaVezSemAvancarOutroTitular() throws Exception {
    // A conta manual não aceita a marcação pela API; o gatilho observa a coluna em qualquer
    // escrita.
    for (boolean investment : new boolean[] {true, false}) {
      jdbcTemplate.update(
          "update financial_account set investment_account = ? where id = ?",
          investment,
          UUID.fromString(bank));
    }

    assertThat(revision(debit)).isEqualTo(2);
    assertThat(revision(bobDebit)).isZero();
    JsonNode after = detail(alice, occurrence);
    assertThat(after.path("match").isNull()).isTrue();
    detail(alice, occurrence);
    assertThat(
            count(
                "select count(*) from recurring_history where action = 'MATCH_INVALIDATED'"
                    + " and user_id = ?",
                userId(ALICE)))
        .isEqualTo(1);
  }

  @Test
  void reconciliacaoIdaEVoltaAvancaARevisaoEInvalida() throws Exception {
    reconciliation("MATCHED");
    reconciliation("NONE");

    assertThat(revision(debit)).isEqualTo(2);
    assertThat(revision(bobDebit)).isZero();
    assertThat(detail(alice, occurrence).path("match").isNull()).isTrue();
  }

  @Test
  void descricaoDaMesmaNaturezaConservaARevisaoEOVinculo() throws Exception {
    alice
        .patch("/api/v1/transactions/" + debit, Map.of("description", "Outro texto"))
        .andExpect(status().isOk());

    assertThat(revision(debit)).isZero();
    assertThat(detail(alice, occurrence).path("match").isNull()).isFalse();
  }

  private void reconciliation(String state) {
    jdbcTemplate.update(
        "update transaction set reconciliation_state = ? where id = ?",
        state,
        UUID.fromString(debit));
  }

  private int revision(String transactionId) {
    return count(
        "select coalesce(max(revision), 0) from transaction_material_revision"
            + " where transaction_id = cast(? as uuid)",
        transactionId);
  }
}
