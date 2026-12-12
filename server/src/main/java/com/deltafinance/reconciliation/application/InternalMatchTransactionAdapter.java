package com.deltafinance.reconciliation.application;

import com.deltafinance.reconciliation.domain.InternalMatch;
import com.deltafinance.reconciliation.domain.InternalMatchRepository;
import com.deltafinance.reconciliation.domain.InternalMatchStatus;
import com.deltafinance.transactions.application.TransactionMatchingPort;
import com.deltafinance.transactions.application.TransactionMatchingView;
import com.deltafinance.transactions.application.TransactionMatchingView.ReviewOption;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Leitura dos vínculos internos para a lista e o detalhe de Transações.
 *
 * <p>Sem escrita e sem decifrar valores: as ações vêm do estado e a comparação de contrapartes usa
 * o endpoint de candidatos. A unidade revisável é o débito de origem.
 */
@Component
public class InternalMatchTransactionAdapter implements TransactionMatchingPort {

  private static final List<InternalMatchStatus> VISIBLE =
      List.of(InternalMatchStatus.PENDING, InternalMatchStatus.CONFIRMED);

  private final InternalMatchRepository matchRepository;

  public InternalMatchTransactionAdapter(InternalMatchRepository matchRepository) {
    this.matchRepository = matchRepository;
  }

  @Override
  public Map<UUID, TransactionMatchingView> matchingFor(
      UUID userId, Collection<UUID> transactionIds) {
    Map<UUID, TransactionMatchingView> matching = new HashMap<>();
    if (transactionIds == null || transactionIds.isEmpty()) {
      return matching;
    }
    List<InternalMatch> matches =
        matchRepository.findByUserIdAndStatusesAndLegIn(
            userId, VISIBLE, new ArrayList<>(transactionIds));
    Map<UUID, List<InternalMatch>> pendingByDebit = pendingByDebit(userId);
    for (InternalMatch match : matches) {
      List<ReviewOption> options =
          match.getStatus() == InternalMatchStatus.PENDING
              ? options(pendingByDebit.get(match.getDebitTransactionId()))
              : List.of();
      TransactionMatchingView view =
          new TransactionMatchingView(
              match.getKind().name(),
              match.getOrigin() == null ? null : match.getOrigin().name(),
              match.getId(),
              match.getInvoiceId(),
              actions(match),
              options,
              match.getDebitTransactionId(),
              match.getCreditTransactionId());
      matching.put(match.getDebitTransactionId(), view);
      if (match.getCreditTransactionId() != null) {
        matching.putIfAbsent(match.getCreditTransactionId(), view);
      }
    }
    return matching;
  }

  @Override
  public Set<UUID> reviewableTransactionIds(UUID userId) {
    Set<UUID> ids = new HashSet<>();
    for (InternalMatch match :
        matchRepository.findByUserIdAndStatusOrderByScoreDescCreatedAtAsc(
            userId, InternalMatchStatus.PENDING)) {
      ids.add(match.getDebitTransactionId());
    }
    return ids;
  }

  private Map<UUID, List<InternalMatch>> pendingByDebit(UUID userId) {
    Map<UUID, List<InternalMatch>> byDebit = new HashMap<>();
    for (InternalMatch match :
        matchRepository.findByUserIdAndStatusOrderByScoreDescCreatedAtAsc(
            userId, InternalMatchStatus.PENDING)) {
      byDebit.computeIfAbsent(match.getDebitTransactionId(), key -> new ArrayList<>()).add(match);
    }
    return byDebit;
  }

  private static List<ReviewOption> options(List<InternalMatch> matches) {
    if (matches == null || matches.size() <= 1) {
      return List.of();
    }
    List<ReviewOption> options = new ArrayList<>();
    for (InternalMatch match : matches) {
      options.add(
          new ReviewOption(
              match.getKind().name(),
              null,
              match.getId(),
              null,
              match.getCreditTransactionId(),
              match.getInvoiceId(),
              null,
              null,
              null,
              null,
              null,
              null));
    }
    return options;
  }

  private static List<String> actions(InternalMatch match) {
    return switch (match.getStatus()) {
      case PENDING -> List.of("CONFIRM", "REJECT");
      case CONFIRMED -> match.isAutomatic() ? List.of("UNDO") : List.of();
      case REJECTED, INVALIDATED -> List.of();
    };
  }
}
