package com.deltafinance.invoices.application;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Par de pagamentos manual/importado exibido no detalhe da fatura.
 *
 * <p>{@code status} é {@code POSSIBLE} para a coincidência ainda não decidida, {@code SAME_PAYMENT}
 * ou {@code DISTINCT_PAYMENTS} para a decisão persistida. Decisões invalidadas por reimportação
 * permanecem consultáveis com {@code invalidatedAt} preenchido.
 */
public record InvoicePaymentPairView(
    UUID id,
    UUID manualPaymentId,
    UUID importedPaymentId,
    String amount,
    LocalDate paidOn,
    String status,
    Instant decidedAt,
    Instant invalidatedAt) {}
