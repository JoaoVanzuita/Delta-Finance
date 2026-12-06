package com.deltafinance.transactions.application;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Contrapartes possíveis de um lançamento, calculadas pelo módulo proprietário.
 *
 * <p>A leitura é pura e limitada ao titular. {@code matchId} existe quando a alternativa também é
 * uma sugestão decidível; a fatura aparece com {@code invoiceId} e sem lançamento de crédito.
 */
public interface TransferCandidatePort {

  List<TransferCandidate> candidates(UUID userId, UUID transactionId);

  record TransferCandidate(
      String kind,
      UUID transactionId,
      UUID invoiceId,
      UUID accountId,
      String accountName,
      LocalDate date,
      String amount,
      String currency,
      UUID matchId,
      String label) {}
}
