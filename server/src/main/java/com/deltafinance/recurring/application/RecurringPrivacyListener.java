package com.deltafinance.recurring.application;

import com.deltafinance.accounts.application.ImportedDataDiscardedEvent;
import com.deltafinance.recurring.domain.RecurringMatch;
import com.deltafinance.recurring.infrastructure.persistence.RecurringStore;
import com.deltafinance.security.IdempotencyReceiptRevocation;
import com.deltafinance.transactions.application.TransactionFactService;
import java.util.List;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Expurga as cópias do extrato descartado, no mesmo commit do descarte.
 *
 * <p>A previsão, o ID da decisão, o instante, o estado e o motivo permanecem.
 */
@Component
class RecurringPrivacyListener {

  static final String SOURCE_DISCARDED = "SOURCE_DISCARDED";

  private final RecurringStore store;
  private final RecurringMatchRevalidation revalidation;
  private final OccurrenceGenerationService generation;
  private final TransactionFactService factService;
  private final IdempotencyReceiptRevocation receipts;

  RecurringPrivacyListener(
      RecurringStore store,
      RecurringMatchRevalidation revalidation,
      OccurrenceGenerationService generation,
      TransactionFactService factService,
      IdempotencyReceiptRevocation receipts) {
    this.store = store;
    this.revalidation = revalidation;
    this.generation = generation;
    this.factService = factService;
    this.receipts = receipts;
  }

  /** Executado antes da remoção das contas, enquanto os lançamentos ainda são identificáveis. */
  @EventListener
  @Transactional(propagation = Propagation.MANDATORY)
  public void onDiscard(ImportedDataDiscardedEvent event) {
    UUID userId = event.userId();
    // Respostas agregadas podem abranger mais de uma conexão: revoga todas as do titular.
    receipts.revoke(userId);
    List<UUID> transactionIds = factService.idsByAccounts(userId, event.accountIds());
    if (transactionIds.isEmpty() || store.findPreference(userId).isEmpty()) {
      return;
    }
    generation.lock(userId);
    for (RecurringMatch match : store.matchesByTransactions(userId, transactionIds)) {
      if (match.state() == com.deltafinance.recurring.domain.MatchState.ACTIVE) {
        revalidation.invalidate(
            userId,
            store.findOccurrence(userId, match.occurrenceId()).orElseThrow(),
            match,
            SOURCE_DISCARDED);
      }
    }
    store.purgeSource(userId, transactionIds);
  }
}
