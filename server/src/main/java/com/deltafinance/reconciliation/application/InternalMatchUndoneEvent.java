package com.deltafinance.reconciliation.application;

import java.util.UUID;

/**
 * Reconhecimento automático desfeito pelo titular.
 *
 * <p>Publicado para que os módulos dependentes desfaçam apenas a atribuição derivada daquele
 * vínculo (como a conta pagadora de uma fatura), sem tocar em compras, pagamentos ou valores.
 */
public record InternalMatchUndoneEvent(
    UUID userId, UUID matchId, UUID debitTransactionId, UUID creditTransactionId) {}
