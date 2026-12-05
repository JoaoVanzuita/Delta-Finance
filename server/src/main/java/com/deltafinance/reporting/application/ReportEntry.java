package com.deltafinance.reporting.application;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Entrada interna do drill-down.
 *
 * <p>{@code amount} é assinado: receita positiva, despesa negativa e redução de despesa
 * (reembolso/chargeback/crédito de fatura) positiva. A soma das entradas equivale ao resultado do
 * período; para indicadores de despesa, a magnitude é obtida pela soma dos valores negativos menos
 * as reduções.
 */
public record ReportEntry(
    UUID id,
    String source,
    UUID sourceId,
    String origin,
    LocalDate occurredOn,
    BigDecimal amount,
    String description,
    UUID categoryId,
    UUID accountId,
    UUID invoiceId,
    UUID transactionId,
    UUID relatedTransactionId,
    String type,
    Direction direction,
    BigDecimal purchaseExcess,
    BigDecimal periodExcess,
    LocalDate analysisDate,
    AnalysisDateSource analysisDateSource) {

  /** Sem data de análise explícita, a entrada conta na própria data (ADR-0016). */
  public ReportEntry {
    if (analysisDate == null) {
      analysisDate = occurredOn;
      analysisDateSource = AnalysisDateSource.POSTED;
    } else if (analysisDateSource == null) {
      analysisDateSource = AnalysisDateSource.POSTED;
    }
  }

  /** Entrada com excedentes e data de análise igual à data do lançamento. */
  public ReportEntry(
      UUID id,
      String source,
      UUID sourceId,
      String origin,
      LocalDate occurredOn,
      BigDecimal amount,
      String description,
      UUID categoryId,
      UUID accountId,
      UUID invoiceId,
      UUID transactionId,
      UUID relatedTransactionId,
      String type,
      Direction direction,
      BigDecimal purchaseExcess,
      BigDecimal periodExcess) {
    this(
        id,
        source,
        sourceId,
        origin,
        occurredOn,
        amount,
        description,
        categoryId,
        accountId,
        invoiceId,
        transactionId,
        relatedTransactionId,
        type,
        direction,
        purchaseExcess,
        periodExcess,
        null,
        null);
  }

  /**
   * Compatibilidade para entradas que não carregam excedente de teto.
   *
   * <p>O excedente do teto da compra e o corte do teto do período precisam chegar à composição para
   * que a parcela truncada seja explicada, mas não podem circular para outras categorias nem
   * alterar o total do gasto.
   */
  public ReportEntry(
      UUID id,
      String source,
      UUID sourceId,
      String origin,
      LocalDate occurredOn,
      BigDecimal amount,
      String description,
      UUID categoryId,
      UUID accountId,
      UUID invoiceId,
      UUID transactionId,
      UUID relatedTransactionId,
      String type,
      Direction direction) {
    this(
        id,
        source,
        sourceId,
        origin,
        occurredOn,
        amount,
        description,
        categoryId,
        accountId,
        invoiceId,
        transactionId,
        relatedTransactionId,
        type,
        direction,
        null,
        null,
        null,
        null);
  }

  /** Mesma entrada contada na data de análise informada. */
  public ReportEntry withAnalysisDate(LocalDate date, AnalysisDateSource dateSource) {
    return new ReportEntry(
        id,
        source,
        sourceId,
        origin,
        occurredOn,
        amount,
        description,
        categoryId,
        accountId,
        invoiceId,
        transactionId,
        relatedTransactionId,
        type,
        direction,
        purchaseExcess,
        periodExcess,
        date,
        dateSource);
  }

  public BigDecimal purchaseExcessOrZero() {
    return purchaseExcess == null ? BigDecimal.ZERO : purchaseExcess;
  }

  public BigDecimal periodExcessOrZero() {
    return periodExcess == null ? BigDecimal.ZERO : periodExcess;
  }

  /** Direção contábil da entrada, independente do sinal bruto da transação. */
  public enum Direction {
    INCOME,
    EXPENSE,
    EXPENSE_REDUCTION
  }
}
