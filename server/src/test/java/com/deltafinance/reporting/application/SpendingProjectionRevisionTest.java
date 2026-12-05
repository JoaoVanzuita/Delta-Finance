package com.deltafinance.reporting.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.reporting.application.ReportEntry.Direction;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class SpendingProjectionRevisionTest {

  private static final UUID CATEGORY = UUID.fromString("00000000-0000-4000-8000-00000000000a");
  private static final UUID PURCHASE = UUID.fromString("00000000-0000-4000-8000-0000000000b1");
  private static final LocalDate BOUGHT = LocalDate.of(2026, 10, 10);

  private final SpendingAllocator allocator = new SpendingAllocator();
  private final SpendingProjectionService service =
      new SpendingProjectionService(null, null, allocator);

  @Test
  void mudarApenasDataDeAnaliseMudaRevisao() {
    String november = revisionFor(LocalDate.of(2026, 11, 5));
    String december = revisionFor(LocalDate.of(2026, 12, 5));
    assertThat(november).isNotEqualTo(december);
    assertThat(revisionFor(LocalDate.of(2026, 11, 5))).isEqualTo(november);
  }

  private String revisionFor(LocalDate dueDate) {
    ReportEntry entry =
        new ReportEntry(
                PURCHASE,
                "TRANSACTION",
                PURCHASE,
                "IMPORTED",
                BOUGHT,
                new BigDecimal("-100.00"),
                "Mercado",
                CATEGORY,
                UUID.randomUUID(),
                null,
                PURCHASE,
                null,
                "DEBIT",
                Direction.EXPENSE)
            .withAnalysisDate(dueDate, AnalysisDateSource.INVOICE_DUE);
    SpendingProjection projection = allocator.allocate(dueDate, dueDate, List.of(entry), List.of());
    assertThat(projection.lines())
        .singleElement()
        .satisfies(
            line -> {
              assertThat(line.occurredOn()).isEqualTo(BOUGHT);
              assertThat(line.analysisDate()).isEqualTo(dueDate);
              assertThat(line.analysisDateSource()).isEqualTo(AnalysisDateSource.INVOICE_DUE);
            });
    return service.revision(projection);
  }
}
