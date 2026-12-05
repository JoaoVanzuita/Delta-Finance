package com.deltafinance.reporting.application;

import java.time.LocalDate;
import java.util.Objects;

/**
 * Regra única da data de análise (ADR-0016).
 *
 * <p>Compras de cartão contam no mês de vencimento da fatura; demais lançamentos, na própria data.
 * A data da compra continua disponível em {@code occurredOn}; aqui se decide apenas o mês.
 */
public final class AnalysisDateResolver {

  /** Data de análise e sua origem. */
  public record AnalysisDate(LocalDate date, AnalysisDateSource source) {
    public AnalysisDate {
      Objects.requireNonNull(date, "date");
      Objects.requireNonNull(source, "source");
    }
  }

  private AnalysisDateResolver() {}

  /**
   * Resolve a data de análise.
   *
   * @param creditCard se o lançamento pertence a um cartão de crédito
   * @param invoiceDueDate vencimento da fatura local a que o lançamento pertence, se houver
   * @param predictedDueDate vencimento previsto pelo ciclo do cartão, se o cartão tiver ciclo
   * @param postedOn data do lançamento ou da compra
   */
  public static AnalysisDate resolve(
      boolean creditCard,
      LocalDate invoiceDueDate,
      LocalDate predictedDueDate,
      LocalDate postedOn) {
    Objects.requireNonNull(postedOn, "postedOn");
    if (!creditCard) {
      return new AnalysisDate(postedOn, AnalysisDateSource.POSTED);
    }
    if (invoiceDueDate != null) {
      return new AnalysisDate(invoiceDueDate, AnalysisDateSource.INVOICE_DUE);
    }
    if (predictedDueDate != null) {
      return new AnalysisDate(predictedDueDate, AnalysisDateSource.PREDICTED_DUE);
    }
    return new AnalysisDate(postedOn, AnalysisDateSource.ESTIMATED_PURCHASE);
  }
}
