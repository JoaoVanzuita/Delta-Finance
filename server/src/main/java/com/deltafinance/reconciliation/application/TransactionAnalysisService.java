package com.deltafinance.reconciliation.application;

import com.deltafinance.reconciliation.domain.InternalMatch;
import com.deltafinance.reconciliation.domain.InternalMatchRepository;
import com.deltafinance.reconciliation.domain.InternalMatchStatus;
import com.deltafinance.shared.errors.ConflictException;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.transactions.api.TransactionCorrectionRequest;
import com.deltafinance.transactions.application.TransactionCorrectionService;
import com.deltafinance.transactions.application.TransactionQueryService;
import com.deltafinance.transactions.application.TransactionView;
import com.deltafinance.transactions.domain.TransactionRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Uma ação para "conta nos gastos" (F27, ADR-0025).
 *
 * <p>Orquestra mecanismos que já existem, sem regra nova de apuração: a marca {@code
 * excludedFromAnalysis} (F15, ADR-0020) e a escolha manual de transferência própria (F13). O módulo
 * mora em {@code reconciliation} para manter a direção {@code reconciliation → transactions}.
 */
@Service
public class TransactionAnalysisService {

  private final TransactionRepository transactionRepository;
  private final InternalMatchRepository matchRepository;
  private final InternalMatchDecisionService decisionService;
  private final TransactionCorrectionService correctionService;
  private final TransactionQueryService queryService;

  public TransactionAnalysisService(
      TransactionRepository transactionRepository,
      InternalMatchRepository matchRepository,
      InternalMatchDecisionService decisionService,
      TransactionCorrectionService correctionService,
      TransactionQueryService queryService) {
    this.transactionRepository = transactionRepository;
    this.matchRepository = matchRepository;
    this.decisionService = decisionService;
    this.correctionService = correctionService;
    this.queryService = queryService;
  }

  /** Contraparte opcional de "é entre minhas contas"; o objeto vazio não escolhe contraparte. */
  public record OwnTransfer(UUID counterpartId) {}

  @Transactional
  public TransactionView apply(UUID userId, UUID transactionId, boolean counts, OwnTransfer own) {
    if (counts && own != null) {
      throw new ValidationException(
          "ownTransfer", "Uma transferência entre suas contas não conta nos gastos.");
    }
    transactionRepository
        .findByIdAndUserId(transactionId, userId)
        .orElseThrow(NotFoundException::new);
    if (counts) {
      releaseConfirmedMatch(userId, transactionId);
      setIgnored(userId, transactionId, false);
    } else if (own == null) {
      setIgnored(userId, transactionId, true);
    } else {
      decisionService.decideManually(userId, transactionId, own.counterpartId());
    }
    return queryService.get(userId, transactionId);
  }

  private void setIgnored(UUID userId, UUID transactionId, boolean ignored) {
    correctionService.correct(
        userId,
        transactionId,
        new TransactionCorrectionRequest(
            null, null, null, null, null, null, null, null, null, ignored));
  }

  /**
   * Voltar a contar desfaz o reconhecimento automático; a escolha do titular não tem desfazer no
   * produto e não é revertida em silêncio.
   */
  private void releaseConfirmedMatch(UUID userId, UUID transactionId) {
    List<InternalMatch> matches = new ArrayList<>();
    matches.addAll(
        matchRepository.findByUserIdAndDebitTransactionIdOrderByCreatedAtDesc(
            userId, transactionId));
    matches.addAll(
        matchRepository.findByUserIdAndCreditTransactionIdOrderByCreatedAtDesc(
            userId, transactionId));
    for (InternalMatch match : matches) {
      if (match.getStatus() != InternalMatchStatus.CONFIRMED) {
        continue;
      }
      if (!match.isAutomatic()) {
        throw new ConflictException(
            "TRANSFER_CHOICE_CONFIRMED",
            "Este lançamento foi marcado por você como transferência entre suas contas e não pode"
                + " voltar a contar por aqui.");
      }
      decisionService.undo(userId, match.getId());
    }
  }
}
