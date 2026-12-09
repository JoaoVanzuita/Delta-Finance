package com.deltafinance.reporting.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** F27: os nove motivos continuam no detalhe e se agrupam em três grupos públicos. */
class SpendingExclusionGroupTest {

  @Test
  void agrupaOsNoveMotivosEAsEntradas() {
    for (String reason :
        new String[] {
          "OWN_TRANSFER",
          "INVOICE_PAYMENT",
          "INVESTMENT_MOVEMENT",
          "IGNORED_BY_USER",
          "SOURCE_REMOVED",
          "UNLINKED_REFUND",
          "NO_EXPENSE_EFFECT",
          "INCOME"
        }) {
      assertThat(SpendingExclusionGroup.of(reason))
          .as(reason)
          .isEqualTo(SpendingExclusionGroup.NOT_SPENDING);
    }
    assertThat(SpendingExclusionGroup.of("PENDING_PURCHASE"))
        .isEqualTo(SpendingExclusionGroup.PENDING);
    assertThat(SpendingExclusionGroup.of("FOREIGN_CURRENCY"))
        .isEqualTo(SpendingExclusionGroup.OTHER_CURRENCY);
  }

  @Test
  void aExclusaoExpoeOGrupoSemPerderOMotivoExato() {
    SpendingExclusion exclusion =
        new SpendingExclusion(
            "line",
            "TRANSACTION",
            UUID.randomUUID(),
            null,
            null,
            null,
            null,
            LocalDate.of(2026, 11, 1),
            "Compra",
            "IMPORTED",
            null,
            null,
            new BigDecimal("10.00"),
            "USD",
            "FOREIGN_CURRENCY");

    assertThat(exclusion.reasonGroup()).isEqualTo(SpendingExclusionGroup.OTHER_CURRENCY);
    assertThat(exclusion.reasonCode()).isEqualTo("FOREIGN_CURRENCY");
  }
}
