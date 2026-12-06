package com.deltafinance.reconciliation.application;

import com.deltafinance.reconciliation.application.InternalMatchService.ExactCandidate;
import com.deltafinance.shared.events.BankProcessingCompletedEvent;
import com.deltafinance.transactions.application.ReconciliationAutomationPort;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Processamento posterior a uma importação ou mudança financeira.
 *
 * <p>Revalida os vínculos existentes, confirma somente os pares exatos e mantém as demais
 * alternativas como sugestões para o titular. A flag {@code delta.matching.auto-confirm} governa
 * apenas novas decisões automáticas; desfazer, veto e revalidação continuam operantes quando ela
 * está desligada. A operação é idempotente e pode ser repetida após falha.
 */
@Service
public class InternalMatchAutomationService implements ReconciliationAutomationPort {

  private final InternalMatchService matchService;
  private final InternalMatchDecisionService decisionService;
  private final ApplicationEventPublisher eventPublisher;
  private final boolean autoConfirm;

  public InternalMatchAutomationService(
      InternalMatchService matchService,
      InternalMatchDecisionService decisionService,
      ApplicationEventPublisher eventPublisher,
      @Value("${delta.matching.auto-confirm:true}") boolean autoConfirm) {
    this.matchService = matchService;
    this.decisionService = decisionService;
    this.eventPublisher = eventPublisher;
    this.autoConfirm = autoConfirm;
  }

  @Override
  @Transactional
  public void afterFinancialChange(java.util.UUID userId) {
    matchService.revalidateAfterImport(userId);
    if (autoConfirm) {
      for (ExactCandidate candidate : matchService.exactCandidates(userId)) {
        decisionService.confirmAutomatic(userId, candidate);
      }
    }
    // Sugestões continuam disponíveis para divergências e empates; os exatos já decididos não são
    // repropostos porque suas pernas estão confirmadas.
    matchService.suggest(userId);
    eventPublisher.publishEvent(new BankProcessingCompletedEvent(userId));
  }
}
