package com.deltafinance.reconciliation.application;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Perna de uma correspondência interna com valores já decifrados.
 *
 * <p>O valor é assinado conforme a transação (negativo na saída, positivo na entrada). Nenhum
 * cálculo monetário é feito no cliente.
 */
public record InternalMatchLeg(
    UUID id,
    String description,
    UUID accountId,
    String accountName,
    LocalDate postedOn,
    String amount,
    String currency,
    String status) {}
