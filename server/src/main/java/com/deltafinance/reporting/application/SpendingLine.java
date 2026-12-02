package com.deltafinance.reporting.application;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Linha materializada da projeção de gastos.
 *
 * <p>{@code contribution} é assinada na perspectiva do gasto: compra positiva e abatimento
 * negativo. {@code sourceCategoryId} é a categoria da compra/origem; {@code allocatedCategoryId} é
 * o destino depois do rateio.
 */
public record SpendingLine(
    String lineId,
    String sourceType,
    UUID sourceId,
    UUID transactionId,
    UUID invoiceId,
    UUID itemId,
    UUID paymentId,
    LocalDate occurredOn,
    String description,
    String origin,
    UUID sourceCategoryId,
    UUID allocatedCategoryId,
    BigDecimal originalAmount,
    String originalCurrency,
    BigDecimal contribution,
    UUID purchaseId,
    BigDecimal received,
    BigDecimal acceptedAgainstPurchase,
    BigDecimal appliedToMonth,
    BigDecimal unappliedAmount,
    String reasonCode) {}
