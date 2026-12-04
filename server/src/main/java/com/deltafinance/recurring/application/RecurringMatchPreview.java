package com.deltafinance.recurring.application;

import com.deltafinance.recurring.application.RecurringViews.Impact;
import com.deltafinance.recurring.application.RecurringViews.Preview;
import com.deltafinance.recurring.domain.MatchOrigin;
import com.deltafinance.recurring.domain.RecurringMatchingPolicy;
import com.deltafinance.recurring.domain.RecurringOccurrence;
import com.deltafinance.recurring.infrastructure.persistence.RecurringStore;
import com.deltafinance.security.OwnershipGuard;
import com.deltafinance.shared.crypto.IndexHmacService;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.application.TransactionFact;
import com.deltafinance.transactions.application.TransactionFactService;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Prévia consistente do par e do efeito no previsto do mês.
 *
 * <p>A revisão devolvida é um resumo autenticado de tudo o que foi mostrado, das versões e da
 * revisão material. Qualquer diferença exige nova revisão humana. Cancelar não grava nada.
 */
@Service
public class RecurringMatchPreview {

  private static final Duration TTL = Duration.ofMinutes(30);

  private final RecurringStore store;
  private final RecurringReferences references;
  private final RecurringFactClassifier classifier;
  private final RecurringProjection projection;
  private final RecurringAgendaQuery agendaQuery;
  private final RecurringTransactions transactions;
  private final TransactionFactService factService;
  private final OwnershipGuard ownershipGuard;
  private final IndexHmacService hmacService;
  private final Clock clock;

  RecurringMatchPreview(
      RecurringStore store,
      RecurringReferences references,
      RecurringFactClassifier classifier,
      RecurringProjection projection,
      RecurringAgendaQuery agendaQuery,
      RecurringTransactions transactions,
      TransactionFactService factService,
      OwnershipGuard ownershipGuard,
      IndexHmacService hmacService,
      Clock clock) {
    this.store = store;
    this.references = references;
    this.classifier = classifier;
    this.projection = projection;
    this.agendaQuery = agendaQuery;
    this.transactions = transactions;
    this.factService = factService;
    this.ownershipGuard = ownershipGuard;
    this.hmacService = hmacService;
    this.clock = clock;
  }

  /** Par validado para a modalidade, com o estado que a revisão assina. */
  record Review(
      RecurringOccurrence occurrence,
      TransactionFact fact,
      RecurringReferences.Snapshot snapshot,
      Impact impact,
      String state) {}

  public Preview preview(UUID userId, UUID occurrenceId, UUID transactionId, String mode) {
    MatchOrigin origin = RecurringCandidateQuery.mode(mode);
    if (transactionId == null) {
      throw new ValidationException("transactionId", "Escolha um lançamento.");
    }
    // Posse verificada antes da leitura consistente: a negativa é auditada, e ela é somente
    // leitura.
    agendaQuery.require(userId, occurrenceId);
    requireFact(userId, transactionId);
    agendaQuery.refresh(userId);
    return transactions.read(
        () -> {
          Review review = review(userId, occurrenceId, transactionId, origin);
          Instant issuedAt = clock.now();
          return new Preview(
              origin.name(),
              projection.view(review.snapshot(), review.occurrence()),
              RecurringAgendaQuery.summarize(review.snapshot(), review.fact()),
              review.impact(),
              token(issuedAt.getEpochSecond(), review.state()));
        });
  }

  /** Exige transação aberta: lê ocorrência, origem e composição do mesmo snapshot. */
  Review review(UUID userId, UUID occurrenceId, UUID transactionId, MatchOrigin origin) {
    RecurringOccurrence occurrence = agendaQuery.require(userId, occurrenceId);
    TransactionFact fact = requireFact(userId, transactionId);
    if (occurrence.activeMatch() != null
        || store.activeMatchByTransaction(userId, transactionId).isPresent()) {
      throw RecurringErrors.matchConflict();
    }
    RecurringReferences.Snapshot snapshot = references.load(userId);
    Set<UUID> compatible = classifier.compatible(userId, snapshot, List.of(fact));
    RecurringMatchingPolicy.Entry entry = RecurringFactClassifier.entry(fact, compatible);
    var expectation = RecurringCandidateQuery.expectation(occurrence);
    boolean eligible =
        origin == MatchOrigin.MANUAL
            ? RecurringMatchingPolicy.selectable(expectation, entry)
            : RecurringMatchingPolicy.suggestible(expectation, entry, false)
                && !store.ignoredTransactionIds(userId, occurrenceId).contains(transactionId);
    if (!eligible
        || !occurrence.state(clock.today()).isOpen()
        || !projection.returnsToAgenda(userId, occurrence)) {
      throw RecurringErrors.reviewChanged();
    }
    Impact impact = projection.impact(userId, occurrence, true, false, fact.amount().abs());
    String state =
        String.join(
            "|",
            userId.toString(),
            occurrenceId.toString(),
            transactionId.toString(),
            origin.name(),
            Long.toString(occurrence.version()),
            Long.toString(fact.materialRevision()),
            fact.postedOn().toString(),
            fact.amount().toPlainString(),
            fact.accountId().toString(),
            String.valueOf(fact.categoryId()),
            String.valueOf(fact.description()),
            impact.toString());
    return new Review(occurrence, fact, snapshot, impact, state);
  }

  /** 404 indistinguível para lançamento alheio ou inexistente. */
  TransactionFact requireFact(UUID userId, UUID transactionId) {
    return ownershipGuard.require(
        userId,
        "transaction",
        transactionId,
        () -> factService.byIds(userId, List.of(transactionId)).stream().findFirst());
  }

  boolean accepts(String reviewToken, String state) {
    if (reviewToken == null) {
      return false;
    }
    int separator = reviewToken.indexOf('.');
    if (separator <= 0) {
      return false;
    }
    long issuedAt;
    try {
      issuedAt = Long.parseLong(reviewToken.substring(0, separator));
    } catch (NumberFormatException exception) {
      return false;
    }
    return clock.now().isBefore(Instant.ofEpochSecond(issuedAt).plus(TTL))
        && MessageDigest.isEqual(
            reviewToken.getBytes(StandardCharsets.UTF_8),
            token(issuedAt, state).getBytes(StandardCharsets.UTF_8));
  }

  private String token(long issuedAt, String state) {
    return issuedAt + "." + hmacService.hmacHex("recurring-review", issuedAt + "|" + state);
  }
}
