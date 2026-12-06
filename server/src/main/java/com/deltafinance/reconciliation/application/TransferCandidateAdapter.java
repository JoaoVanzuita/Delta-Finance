package com.deltafinance.reconciliation.application;

import com.deltafinance.transactions.application.TransferCandidatePort;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Expõe as contrapartes calculadas pela reconciliação sem criar dependência de retorno. */
@Component
public class TransferCandidateAdapter implements TransferCandidatePort {

  private final InternalMatchService matchService;

  public TransferCandidateAdapter(InternalMatchService matchService) {
    this.matchService = matchService;
  }

  @Override
  public List<TransferCandidate> candidates(UUID userId, UUID transactionId) {
    return matchService.candidatesFor(userId, transactionId);
  }
}
