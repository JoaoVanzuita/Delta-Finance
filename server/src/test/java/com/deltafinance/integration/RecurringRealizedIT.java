package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.recurring.application.RecurringMaintenance;
import com.deltafinance.support.RecurringTestBase;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

/** Previsões e decisões nunca alteram saldo, orçamento, resultado ou o lançamento. */
class RecurringRealizedIT extends RecurringTestBase {

  @Autowired private RecurringMaintenance maintenance;

  @Test
  void preverGerarEAvancarORelogioNaoMudaORealizado() throws Exception {
    String account = account(alice, "Conta realizada");
    String emptyViews = realizedViews(alice, "2027-05");
    expense(alice, "Aluguel", account, "2027-05-05", "1000.00");
    assertThat(realizedViews(alice, "2027-05")).isEqualTo(emptyViews);

    transaction(alice, "DEBIT", account, "75.00", "Mercado", "2027-05-03");
    String views = realizedViews(alice, "2027-05");
    String rows = financialRows();

    createRule(alice, ruleBody("Salário", "INCOME", account, "MONTHLY", "2027-05-05", "3000.00"));
    moveTo("2027-05-20");
    maintenance.run();

    assertThat(financialRows()).isEqualTo(rows);
    assertThat(realizedViews(alice, "2027-05")).isEqualTo(views);
  }

  @Test
  void confirmarEDesfazerMovemSomenteOPrevisto() throws Exception {
    moveTo("2027-05-01");
    String account = account(alice, "Conta realizada");
    expense(alice, "Aluguel", account, "2027-05-05", "1000.00");
    createRule(alice, ruleBody("Salário", "INCOME", account, "MONTHLY", "2027-05-05", "3000.00"));
    Map<String, Object> water = ruleBody("Água", "EXPENSE", account, "MONTHLY", "2027-05-10", null);
    water.put("amount", "80.00");
    createRule(alice, water);
    expense(alice, "Assinatura", account, "2027-05-12", "200.00");
    expense(alice, "Luz", account, "2027-05-15", null);

    String rent = transaction(alice, "DEBIT", account, "980.00", "Boleto", "2027-05-05");
    String salary = transaction(alice, "CREDIT", account, "3100.00", "Folha", "2027-05-05");
    String light = transaction(alice, "DEBIT", account, "95.00", "Energia", "2027-05-15");
    String rows = financialRows();
    String views = realizedViews(alice, "2027-05");

    // Água, assinatura, luz sem valor e aluguel: 1.280 conhecidos, uma desconhecida.
    assertGroup("EXPENSE", "1280.00", 4, 1);
    assertGroup("INCOME", "3000.00", 1, 0);

    JsonNode preview = ok(previewRequest(alice, occurrenceId(alice, "Aluguel"), rent, "MANUAL"));
    assertThat(preview.path("impact").path("difference").path("magnitude").asString())
        .isEqualTo("20.00");
    assertThat(preview.path("impact").path("difference").path("relation").asString())
        .isEqualTo("LOWER");
    assertThat(preview.path("impact").path("before").path("knownAmount").asString())
        .isEqualTo("1280.00");
    assertThat(preview.path("impact").path("after").path("knownAmount").asString())
        .isEqualTo("280.00");
    // Cancelar é não confirmar: nada foi gravado.
    assertThat(count("select count(*) from recurring_match")).isZero();
    assertGroup("EXPENSE", "1280.00", 4, 1);

    JsonNode matched = confirm(alice, occurrenceId(alice, "Aluguel"), rent, "MANUAL");
    assertThat(matched.path("transaction").path("effectiveAmount").asString()).isEqualTo("980.00");
    assertGroup("EXPENSE", "280.00", 3, 1);
    confirm(alice, occurrenceId(alice, "Salário"), salary, "MANUAL");
    assertGroup("INCOME", "0.00", 0, 0);

    JsonNode lightPreview = ok(previewRequest(alice, occurrenceId(alice, "Luz"), light, "MANUAL"));
    assertThat(lightPreview.path("impact").path("difference").isNull()).isTrue();
    JsonNode lightMatch = confirm(alice, occurrenceId(alice, "Luz"), light, "MANUAL");
    assertGroup("EXPENSE", "280.00", 2, 0);

    undo(alice, lightMatch);
    assertGroup("EXPENSE", "280.00", 3, 1);
    undo(alice, matched);
    assertGroup("EXPENSE", "1280.00", 4, 1);

    assertThat(financialRows()).isEqualTo(rows);
    assertThat(realizedViews(alice, "2027-05")).isEqualTo(views);
  }

  private void assertGroup(String direction, String known, int open, int unknown) throws Exception {
    for (JsonNode group : summary(alice, "2027-05").path("groups")) {
      if (direction.equals(group.path("direction").asString())) {
        assertThat(group.path("knownAmount").asString()).isEqualTo(known);
        assertThat(group.path("openCount").asInt()).isEqualTo(open);
        assertThat(group.path("unknownCount").asInt()).isEqualTo(unknown);
        assertThat(group.path("partial").asBoolean()).isEqualTo(unknown > 0);
        return;
      }
    }
    throw new AssertionError("Sem grupo " + direction);
  }
}
