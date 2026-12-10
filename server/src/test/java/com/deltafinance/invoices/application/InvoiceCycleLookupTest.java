package com.deltafinance.invoices.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Ordenação estável e vizinha do recorte mensal, sem banco (F12). */
class InvoiceCycleLookupTest {

  private final InvoiceCycleLookup lookup =
      new InvoiceCycleLookup(null, null, null, null, null, null);

  @Test
  void ordenaPorVencimentoInicioDoCicloEId() {
    InvoiceView third = view("00000000-0000-4000-8000-000000000003", "2026-12-15", "2026-11-01");
    InvoiceView first = view("00000000-0000-4000-8000-000000000001", "2026-12-15", "2026-11-06");
    InvoiceView second = view("00000000-0000-4000-8000-000000000002", "2026-12-15", "2026-11-06");
    InvoiceView otherMonth =
        view("00000000-0000-4000-8000-000000000004", "2026-11-15", "2026-10-06");

    List<InvoiceView> ordered =
        lookup.sameMonth(List.of(second, third, otherMonth, first), YearMonth.of(2026, 12));

    assertThat(ordered)
        .extracting(InvoiceView::id)
        .containsExactly(third.id(), first.id(), second.id());
  }

  @Test
  void vizinhaPrefereOMesmoMesEAnteriorNoEmpate() {
    InvoiceView before = view("00000000-0000-4000-8000-000000000001", "2026-05-15", "2026-04-06");
    InvoiceView after = view("00000000-0000-4000-8000-000000000002", "2026-07-15", "2026-06-06");

    assertThat(lookup.nearest(List.of(after, before), YearMonth.of(2026, 6))).isEqualTo(before);
  }

  @Test
  void vizinhaEscolheOMenorAfastamentoEmMesesCivis() {
    InvoiceView farther = view("00000000-0000-4000-8000-000000000001", "2026-04-15", "2026-03-06");
    InvoiceView closer = view("00000000-0000-4000-8000-000000000002", "2026-05-15", "2026-04-06");

    assertThat(lookup.nearest(List.of(farther, closer), YearMonth.of(2026, 6))).isEqualTo(closer);
  }

  @Test
  void mesVazioSemHistoricoNaoTemVizinha() {
    InvoiceView withoutDueDate = view("00000000-0000-4000-8000-000000000001", null, "2026-04-06");

    assertThat(lookup.nearest(List.of(withoutDueDate), YearMonth.of(2026, 6))).isNull();
  }

  private static InvoiceView view(String id, String dueDate, String cycleStart) {
    return new InvoiceView(
        UUID.fromString(id),
        UUID.fromString("00000000-0000-4000-8000-0000000000aa"),
        cycleStart == null ? null : LocalDate.parse(cycleStart),
        LocalDate.parse("2026-12-05"),
        LocalDate.parse("2026-12-05"),
        dueDate == null ? null : LocalDate.parse(dueDate),
        "OPEN",
        "0.00",
        "LOCAL_ITEMS",
        "0.00",
        "0.00",
        "0.00",
        null,
        "LOCAL",
        false,
        0,
        null,
        false,
        false);
  }
}
