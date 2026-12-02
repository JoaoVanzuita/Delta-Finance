package com.deltafinance.reporting.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.reporting.application.ReportEntry.Direction;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class SpendingAllocationTest {

  private static final UUID A = UUID.fromString("00000000-0000-4000-8000-00000000000a");
  private static final UUID B = UUID.fromString("00000000-0000-4000-8000-00000000000b");
  private static final UUID C = UUID.fromString("00000000-0000-4000-8000-00000000000c");
  private static final UUID X = UUID.fromString("00000000-0000-4000-8000-0000000000f1");
  private static final UUID Y = UUID.fromString("00000000-0000-4000-8000-0000000000f2");
  private static final LocalDate OCTOBER = LocalDate.of(2026, 10, 10);
  private static final LocalDate NOVEMBER = LocalDate.of(2026, 11, 10);

  private final SpendingAllocator allocator = new SpendingAllocator();

  @Test
  void exemploDoAdrSeparaMesDaCompraEDoEstorno() {
    SpendingProjection october =
        allocator.allocate(
            OCTOBER, OCTOBER, List.of(expense(UUID.randomUUID(), A, "100.00", OCTOBER)), List.of());
    assertThat(october.total()).isEqualByComparingTo("100.00");
    assertThat(october.spent(A)).isEqualByComparingTo("100.00");

    UUID purchase = UUID.randomUUID();
    SpendingProjection november =
        allocator.allocate(
            NOVEMBER,
            NOVEMBER,
            List.of(
                expense(purchase, A, "50.00", NOVEMBER),
                expense(UUID.randomUUID(), B, "50.00", NOVEMBER),
                reduction(UUID.randomUUID(), A, "30.00", purchase, NOVEMBER)),
            List.of());
    assertThat(november.total()).isEqualByComparingTo("70.00");
    assertThat(november.spent(A)).isEqualByComparingTo("20.00");
    assertThat(november.spent(B)).isEqualByComparingTo("50.00");
    assertThat(november.lines())
        .filteredOn(line -> line.contribution().signum() < 0)
        .singleElement()
        .satisfies(
            line -> {
              assertThat(line.sourceCategoryId()).isEqualTo(A);
              assertThat(line.allocatedCategoryId()).isEqualTo(A);
              assertThat(line.contribution()).isEqualByComparingTo("-30.00");
              assertThat(line.purchaseId()).isEqualTo(purchase);
            });
  }

  @Test
  void multiplosDestinosUsamSaldoLiquidoEDesempateEstavel() {
    List<ReportEntry> entries =
        List.of(
            expense(UUID.randomUUID(), A, "100.00", NOVEMBER),
            expense(UUID.randomUUID(), B, "100.00", NOVEMBER),
            reduction(UUID.randomUUID(), X, "100.00", UUID.randomUUID(), NOVEMBER));

    SpendingProjection projection = allocator.allocate(NOVEMBER, NOVEMBER, entries, List.of());

    UUID firstDestiny = A.compareTo(B) <= 0 ? A : B;
    UUID secondDestiny = firstDestiny.equals(A) ? B : A;
    assertThat(projection.spent(firstDestiny)).isEqualByComparingTo("0.00");
    assertThat(projection.spent(secondDestiny)).isEqualByComparingTo("100.00");
    assertThat(projection.lines())
        .filteredOn(line -> line.contribution().signum() < 0)
        .singleElement()
        .satisfies(
            line -> {
              assertThat(line.sourceCategoryId()).isEqualTo(X);
              assertThat(line.allocatedCategoryId()).isEqualTo(firstDestiny);
            });
  }

  @Test
  void creditosVinculadosAplicamAteOConsumoEExcedente() {
    UUID purchase = UUID.randomUUID();
    UUID firstReduction = UUID.fromString("00000000-0000-4000-8000-000000000201");
    UUID secondReduction = UUID.fromString("00000000-0000-4000-8000-000000000202");
    List<ReportEntry> entries =
        List.of(
            expense(purchase, A, "100.00", NOVEMBER),
            reduction(firstReduction, A, "80.00", purchase, NOVEMBER),
            reduction(secondReduction, A, "50.00", UUID.randomUUID(), NOVEMBER));

    SpendingProjection projection = allocator.allocate(NOVEMBER, NOVEMBER, entries, List.of());

    assertThat(projection.total()).isEqualByComparingTo("0.00");
    assertThat(projection.spent(A)).isEqualByComparingTo("0.00");
    assertThat(projection.lines())
        .filteredOn(line -> line.contribution().signum() < 0)
        .extracting(line -> line.contribution().negate())
        .containsExactlyInAnyOrder(new BigDecimal("80.00"), new BigDecimal("20.00"));
    assertThat(projection.lines())
        .filteredOn(line -> line.unappliedAmount() != null && line.unappliedAmount().signum() > 0)
        .singleElement()
        .satisfies(
            line -> {
              assertThat(line.contribution()).isEqualByComparingTo("0.00");
              assertThat(line.unappliedAmount()).isEqualByComparingTo("30.00");
            });
  }

  @Test
  void creditoDeOutraCategoriaVaiParaMaiorSaldoLiquido() {
    UUID purchaseA = UUID.randomUUID();
    List<ReportEntry> entries =
        List.of(
            expense(purchaseA, A, "100.00", NOVEMBER),
            expense(UUID.randomUUID(), B, "50.00", NOVEMBER),
            reduction(UUID.randomUUID(), A, "80.00", purchaseA, NOVEMBER),
            reduction(UUID.randomUUID(), C, "30.00", UUID.randomUUID(), NOVEMBER));

    SpendingProjection projection = allocator.allocate(NOVEMBER, NOVEMBER, entries, List.of());

    assertThat(projection.total()).isEqualByComparingTo("40.00");
    assertThat(projection.spent(A)).isEqualByComparingTo("20.00");
    assertThat(projection.spent(B)).isEqualByComparingTo("20.00");
    assertThat(projection.spent(C)).isEqualByComparingTo("0.00");
    assertThat(projection.lines())
        .anySatisfy(
            line -> {
              assertThat(line.sourceCategoryId()).isEqualTo(C);
              assertThat(line.allocatedCategoryId()).isEqualTo(B);
              assertThat(line.contribution()).isEqualByComparingTo("-30.00");
            });
  }

  @Test
  void tetoDoPeriodoCortaAMaiorReducaoPrimeiro() {
    List<ReportEntry> entries =
        List.of(
            expense(UUID.randomUUID(), B, "50.00", NOVEMBER),
            reduction(UUID.randomUUID(), X, "100.00", UUID.randomUUID(), NOVEMBER),
            reduction(UUID.randomUUID(), Y, "50.00", UUID.randomUUID(), NOVEMBER));

    SpendingProjection projection = allocator.allocate(NOVEMBER, NOVEMBER, entries, List.of());

    assertThat(projection.total()).isEqualByComparingTo("0.00");
    assertThat(projection.spent(B)).isEqualByComparingTo("0.00");
    assertThat(projection.lines())
        .filteredOn(line -> line.contribution().signum() < 0)
        .singleElement()
        .satisfies(
            line -> {
              assertThat(line.sourceCategoryId()).isEqualTo(X);
              assertThat(line.contribution()).isEqualByComparingTo("-50.00");
            });
    assertThat(projection.lines())
        .filteredOn(line -> line.unappliedAmount() != null && line.unappliedAmount().signum() > 0)
        .extracting(line -> line.unappliedAmount())
        .containsExactlyInAnyOrder(new BigDecimal("50.00"), new BigDecimal("50.00"));
  }

  @Test
  void tetoDoPeriodoDesempataPorDataEId() {
    UUID first = UUID.fromString("00000000-0000-4000-8000-000000000101");
    UUID second = UUID.fromString("00000000-0000-4000-8000-000000000102");
    List<ReportEntry> entries =
        List.of(
            expense(UUID.randomUUID(), B, "50.00", NOVEMBER),
            reduction(second, X, "100.00", UUID.randomUUID(), NOVEMBER),
            reduction(first, Y, "100.00", UUID.randomUUID(), NOVEMBER));

    SpendingProjection projection = allocator.allocate(NOVEMBER, NOVEMBER, entries, List.of());

    assertThat(projection.total()).isEqualByComparingTo("0.00");
    assertThat(projection.lines())
        .filteredOn(line -> line.contribution().signum() < 0)
        .singleElement()
        .satisfies(
            line -> {
              assertThat(line.sourceId()).isEqualTo(first);
              assertThat(line.contribution()).isEqualByComparingTo("-50.00");
            });
    assertThat(projection.lines())
        .filteredOn(line -> line.unappliedAmount() != null && line.unappliedAmount().signum() > 0)
        .extracting(line -> line.sourceId())
        .containsExactlyInAnyOrder(first, second);
    assertThat(projection.lines())
        .filteredOn(line -> line.unappliedAmount() != null && line.unappliedAmount().signum() > 0)
        .extracting(line -> line.unappliedAmount())
        .containsExactlyInAnyOrder(new BigDecimal("50.00"), new BigDecimal("100.00"));
  }

  @Test
  void tetoDoPeriodoNaoDeixaTotalNegativo() {
    List<ReportEntry> entries =
        List.of(
            expense(UUID.randomUUID(), A, "50.00", NOVEMBER),
            reduction(UUID.randomUUID(), X, "100.00", UUID.randomUUID(), NOVEMBER));

    SpendingProjection projection = allocator.allocate(NOVEMBER, NOVEMBER, entries, List.of());

    assertThat(projection.total()).isEqualByComparingTo("0.00");
    assertThat(projection.spent(A)).isEqualByComparingTo("0.00");
    assertThat(projection.lines())
        .filteredOn(line -> line.contribution().signum() < 0)
        .singleElement()
        .satisfies(line -> assertThat(line.contribution()).isEqualByComparingTo("-50.00"));
    assertThat(projection.lines())
        .filteredOn(line -> line.unappliedAmount() != null && line.unappliedAmount().signum() > 0)
        .singleElement()
        .satisfies(line -> assertThat(line.unappliedAmount()).isEqualByComparingTo("50.00"));
  }

  @Test
  void creditoParcialMantemLinhaComOrigemEDestino() {
    UUID purchase = UUID.randomUUID();
    List<ReportEntry> entries =
        List.of(
            expense(purchase, A, "100.00", NOVEMBER),
            reduction(UUID.randomUUID(), A, "80.00", purchase, NOVEMBER));

    SpendingProjection projection = allocator.allocate(NOVEMBER, NOVEMBER, entries, List.of());

    assertThat(projection.spent(A)).isEqualByComparingTo("20.00");
    assertThat(projection.lines())
        .filteredOn(line -> line.contribution().signum() < 0)
        .singleElement()
        .satisfies(
            line -> {
              assertThat(line.purchaseId()).isEqualTo(purchase);
              assertThat(line.received()).isEqualByComparingTo("80.00");
              assertThat(line.appliedToMonth()).isEqualByComparingTo("80.00");
              assertThat(line.unappliedAmount()).isEqualByComparingTo("0.00");
            });
  }

  private static ReportEntry expense(UUID id, UUID category, String amount, LocalDate date) {
    return new ReportEntry(
        id,
        "TRANSACTION",
        id,
        "MANUAL",
        date,
        new BigDecimal(amount).negate(),
        "Compra",
        category,
        UUID.randomUUID(),
        null,
        id,
        null,
        "DEBIT",
        Direction.EXPENSE);
  }

  private static ReportEntry reduction(
      UUID id, UUID category, String amount, UUID purchase, LocalDate date) {
    return new ReportEntry(
        id,
        "TRANSACTION",
        id,
        "MANUAL",
        date,
        new BigDecimal(amount),
        "Estorno",
        category,
        UUID.randomUUID(),
        null,
        id,
        purchase,
        "REFUND",
        Direction.EXPENSE_REDUCTION);
  }
}
