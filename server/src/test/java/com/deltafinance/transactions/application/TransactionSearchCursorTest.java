package com.deltafinance.transactions.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class TransactionSearchCursorTest {

  private static final LocalDate DAY = LocalDate.parse("2026-10-20");

  @Test
  void cursorComDataIgualUsaOrdemUnsignedDoPostgres() {
    TransactionSearchQueryService.Cursor cursor =
        new TransactionSearchQueryService.Cursor(
            DAY, UUID.fromString("80000000-0000-0000-0000-000000000000"));
    TransactionSearchQueryService.IdRow nextPage =
        new TransactionSearchQueryService.IdRow(
            UUID.fromString("00000000-0000-0000-0000-000000000001"), DAY);

    // No PostgreSQL, 0x00... é menor que 0x80..., então esta linha vem depois do cursor.
    assertThat(TransactionSearchQueryService.isAtOrBefore(nextPage, cursor)).isFalse();

    TransactionSearchQueryService.IdRow beforePage =
        new TransactionSearchQueryService.IdRow(
            UUID.fromString("f0000000-0000-0000-0000-000000000001"), DAY);
    assertThat(TransactionSearchQueryService.isAtOrBefore(beforePage, cursor)).isTrue();
  }

  @Test
  void cursorComDataDiferenteSegueAData() {
    TransactionSearchQueryService.Cursor cursor =
        new TransactionSearchQueryService.Cursor(
            DAY, UUID.fromString("00000000-0000-0000-0000-000000000001"));
    assertThat(
            TransactionSearchQueryService.isAtOrBefore(
                new TransactionSearchQueryService.IdRow(UUID.randomUUID(), DAY.plusDays(1)),
                cursor))
        .isTrue();
    assertThat(
            TransactionSearchQueryService.isAtOrBefore(
                new TransactionSearchQueryService.IdRow(UUID.randomUUID(), DAY.minusDays(1)),
                cursor))
        .isFalse();
  }
}
