package com.deltafinance.transactions.application;

import java.util.Collection;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Contribuição de um módulo para os casos revisáveis de Transações.
 *
 * <p>A leitura é sempre em lote e não cria, confirma ou revalida nada. Implementações vivem nos
 * módulos proprietários (reconciliação e recorrência) e são combinadas pelo serviço de transações,
 * evitando dependência de retorno.
 */
public interface TransactionMatchingPort {

  /** Vínculos e ações dos lançamentos informados. */
  Map<UUID, TransactionMatchingView> matchingFor(UUID userId, Collection<UUID> transactionIds);

  /** IDs distintos de lançamentos que oferecem alguma decisão no recorte do titular. */
  Set<UUID> reviewableTransactionIds(UUID userId);
}
