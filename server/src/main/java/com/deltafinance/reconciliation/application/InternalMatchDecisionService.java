package com.deltafinance.reconciliation.application;

import com.deltafinance.reconciliation.domain.InternalMatch;
import com.deltafinance.reconciliation.domain.InternalMatchRepository;
import com.deltafinance.reconciliation.domain.InternalMatchStatus;
import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.shared.errors.ConflictException;
import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.domain.ReconciliationState;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Confirmação/rejeição explícita de uma sugestão de movimento interno. */
@Service
public class InternalMatchDecisionService {

  private final InternalMatchRepository matchRepository;
  private final TransactionRepository transactionRepository;
  private final InternalMatchService matchService;
  private final AuditService auditService;
  private final ApplicationEventPublisher eventPublisher;
  private final Clock clock;
  private final JdbcTemplate jdbcTemplate;

  public InternalMatchDecisionService(
      InternalMatchRepository matchRepository,
      TransactionRepository transactionRepository,
      InternalMatchService matchService,
      AuditService auditService,
      ApplicationEventPublisher eventPublisher,
      Clock clock,
      JdbcTemplate jdbcTemplate) {
    this.matchRepository = matchRepository;
    this.transactionRepository = transactionRepository;
    this.matchService = matchService;
    this.auditService = auditService;
    this.eventPublisher = eventPublisher;
    this.clock = clock;
    this.jdbcTemplate = jdbcTemplate;
  }

  @Transactional
  public InternalMatchView confirm(UUID userId, UUID matchId) {
    InternalMatch match = requirePending(userId, matchId);
    // Recarrega as duas pernas do usuário antes de mudar qualquer estado. A sugestão pode ter sido
    // criada antes de uma remoção/sincronização, e confirmação exige ambas disponíveis e na mesma
    // moeda; caso contrário responde 422 sem alterar match, transações ou totais.
    Transaction debit = requireLeg(userId, match.getDebitTransactionId());
    Transaction credit = requireLeg(userId, match.getCreditTransactionId());
    // Serializa confirmações concorrentes que compartilham uma perna; a checagem de contagem
    // sozinha tem corrida entre duas abas/instâncias.
    jdbcTemplate.query(
        "select pg_advisory_xact_lock(hashtextextended(?, 0))",
        rs -> null,
        match.getDebitTransactionId().toString());
    jdbcTemplate.query(
        "select pg_advisory_xact_lock(hashtextextended(?, 0))",
        rs -> null,
        match.getCreditTransactionId().toString());
    if (!sameCurrency(debit, credit)) {
      throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCode.MATCH_INCOMPATIBLE,
          "As pernas da correspondência estão em moedas diferentes.");
    }
    if (!matchService.isCompatible(userId, debit, credit)) {
      throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCode.MATCH_INCOMPATIBLE,
          "As pernas deixaram de atender aos critérios desta sugestão. Gere uma nova sugestão.");
    }
    long confirmedWithLegs =
        matchRepository.countByUserIdAndStatusAndLegIn(
            userId,
            InternalMatchStatus.CONFIRMED,
            List.of(match.getDebitTransactionId(), match.getCreditTransactionId()));
    if (confirmedWithLegs > 0) {
      // Uma transação não pode participar de dois pares confirmados; a checagem é feita no
      // momento da decisão para cobrir sugestões criadas concorrentemente ou por dados antigos.
      throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCode.MATCH_INCOMPATIBLE,
          "Uma das pernas já participa de outra correspondência confirmada.");
    }
    match.confirm(clock.now());
    matchRepository.save(match);
    markMatched(debit);
    markMatched(credit);
    auditService.record(
        userId, AuditEventType.INTERNAL_MATCH_CONFIRMED, "internal_match", match.getId());
    eventPublisher.publishEvent(
        new InternalMatchConfirmedEvent(
            userId, match.getDebitTransactionId(), match.getCreditTransactionId()));
    return matchService.views(userId, List.of(match)).getFirst();
  }

  @Transactional
  public InternalMatchView reject(UUID userId, UUID matchId) {
    InternalMatch match = requirePending(userId, matchId);
    match.reject(clock.now());
    matchRepository.save(match);
    auditService.record(
        userId, AuditEventType.INTERNAL_MATCH_REJECTED, "internal_match", match.getId());
    return matchService.views(userId, List.of(match)).getFirst();
  }

  private InternalMatch requirePending(UUID userId, UUID matchId) {
    InternalMatch match =
        matchRepository.findByIdAndUserId(matchId, userId).orElseThrow(NotFoundException::new);
    if (match.getStatus() != InternalMatchStatus.PENDING) {
      throw new ConflictException(
          "MATCH_ALREADY_DECIDED", "Esta sugestão já foi confirmada ou rejeitada.");
    }
    return match;
  }

  private Transaction requireLeg(UUID userId, UUID transactionId) {
    return transactionRepository
        .findByIdAndUserId(transactionId, userId)
        .orElseThrow(
            () ->
                new ApiException(
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    ErrorCode.MATCH_INCOMPATIBLE,
                    "Uma das pernas da correspondência não está mais disponível."));
  }

  private static boolean sameCurrency(Transaction debit, Transaction credit) {
    String debitCurrency = debit.getCurrency();
    String creditCurrency = credit.getCurrency();
    return debitCurrency == null
        || creditCurrency == null
        || debitCurrency.equalsIgnoreCase(creditCurrency);
  }

  private void markMatched(Transaction transaction) {
    if (transaction.getReconciliationState() == ReconciliationState.MATCHED) {
      return;
    }
    transaction.setReconciliationState(ReconciliationState.MATCHED);
    transactionRepository.save(transaction);
  }
}
