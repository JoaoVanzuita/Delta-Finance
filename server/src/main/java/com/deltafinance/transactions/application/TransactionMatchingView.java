package com.deltafinance.transactions.application;

import com.fasterxml.jackson.annotation.JsonIgnore;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Vínculo revisável de um lançamento, montado pelo servidor.
 *
 * <p>Não expõe pontuação nem critérios técnicos. {@code actions} informa o que o titular pode fazer
 * naquele caso e {@code reviewOptions} reúne as alternativas do mesmo lançamento.
 */
public record TransactionMatchingView(
    String kind,
    String origin,
    UUID matchId,
    UUID invoiceId,
    List<String> actions,
    List<ReviewOption> reviewOptions,
    @JsonIgnore UUID debitTransactionId,
    @JsonIgnore UUID creditTransactionId) {

  public static TransactionMatchingView simple(
      String kind, String origin, UUID matchId, UUID invoiceId, List<String> actions) {
    return new TransactionMatchingView(
        kind, origin, matchId, invoiceId, actions, List.of(), null, null);
  }

  /** Uma contraparte possível: lançamento real ou fatura fechada. */
  public record ReviewOption(
      String kind,
      String origin,
      UUID matchId,
      UUID occurrenceId,
      UUID transactionId,
      UUID invoiceId,
      UUID accountId,
      String accountName,
      LocalDate date,
      String amount,
      String currency,
      String label) {}
}
