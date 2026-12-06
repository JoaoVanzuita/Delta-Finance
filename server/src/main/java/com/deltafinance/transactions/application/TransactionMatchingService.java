package com.deltafinance.transactions.application;

import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** Combina as contribuições de leitura dos módulos para a lista, detalhe e contagem. */
@Service
public class TransactionMatchingService {

  private final List<TransactionMatchingPort> ports;

  public TransactionMatchingService(List<TransactionMatchingPort> ports) {
    this.ports = ports;
  }

  public Map<UUID, TransactionMatchingView> matchingFor(
      UUID userId, Collection<UUID> transactionIds) {
    Map<UUID, TransactionMatchingView> matching = new HashMap<>();
    if (transactionIds == null || transactionIds.isEmpty()) {
      return matching;
    }
    for (TransactionMatchingPort port : ports) {
      for (Map.Entry<UUID, TransactionMatchingView> entry :
          port.matchingFor(userId, transactionIds).entrySet()) {
        matching.merge(
            entry.getKey(),
            entry.getValue(),
            (first, second) ->
                first.reviewOptions().size() >= second.reviewOptions().size() ? first : second);
      }
    }
    return matching;
  }

  public Set<UUID> reviewableTransactionIds(UUID userId) {
    Set<UUID> ids = new HashSet<>();
    for (TransactionMatchingPort port : ports) {
      ids.addAll(port.reviewableTransactionIds(userId));
    }
    return ids;
  }

  public long countReviewable(UUID userId) {
    return reviewableTransactionIds(userId).size();
  }
}
