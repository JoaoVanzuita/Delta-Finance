package com.deltafinance.shared.events;

import java.util.UUID;

/**
 * Conclusão do processamento bancário de um titular.
 *
 * <p>Publicado depois que a importação inteira foi aplicada e os fatos do extrato estão
 * disponíveis. Consumidores (como a recorrência) revalidam e reconhecem sem depender de navegação.
 */
public record BankProcessingCompletedEvent(UUID userId) {}
