package com.deltafinance.reporting.application;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.deltafinance.shared.errors.ValidationException;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

/** Validação do modo mensal explícito da série do Início. */
class ReportingServiceTimeseriesTest {

  private static ReportQuery query(String period, String from, String to) {
    return new ReportQuery(
        from == null ? null : LocalDate.parse(from),
        to == null ? null : LocalDate.parse(to),
        period,
        null,
        null,
        null,
        null,
        null,
        null,
        null);
  }

  @Test
  void aceitaSeisMesesCivisCompletos() {
    assertThatCode(
            () ->
                ReportingService.validateMonthlyBucket(
                    query("MONTH", "2026-05-01", "2026-10-31"), "MONTH"))
        .doesNotThrowAnyException();
  }

  @Test
  void rejeitaBucketPeriodoEDatasForaDoMesCivil() {
    for (ReportQuery invalid :
        new ReportQuery[] {
          query(null, "2026-05-01", "2026-10-31"),
          query("WEEK", "2026-05-01", "2026-10-31"),
          query("MONTH", "2026-05-02", "2026-10-31"),
          query("MONTH", "2026-05-01", "2026-10-30"),
          query("MONTH", null, "2026-10-31"),
          query("MONTH", "2026-05-01", null)
        }) {
      assertThatThrownBy(() -> ReportingService.validateMonthlyBucket(invalid, "MONTH"))
          .isInstanceOf(ValidationException.class);
    }
    assertThatThrownBy(
            () ->
                ReportingService.validateMonthlyBucket(
                    query("MONTH", "2026-05-01", "2026-10-31"), "YEAR"))
        .isInstanceOf(ValidationException.class);
  }
}
