package com.deltafinance.reconciliation.application;

import com.deltafinance.categories.domain.Category;
import com.deltafinance.categories.domain.CategoryKind;
import com.deltafinance.categories.domain.CategoryRepository;
import com.deltafinance.reconciliation.application.InternalMatchService.ExactCandidate;
import com.deltafinance.reconciliation.domain.InternalMatch;
import com.deltafinance.reconciliation.domain.InternalMatchKind;
import com.deltafinance.reconciliation.domain.InternalMatchOrigin;
import com.deltafinance.reconciliation.domain.InternalMatchRepository;
import com.deltafinance.reconciliation.domain.InternalMatchStatus;
import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.shared.errors.ConflictException;
import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.api.TransactionCorrectionRequest;
import com.deltafinance.transactions.application.TransactionCorrectionService;
import com.deltafinance.transactions.application.TransactionFinancialChangedEvent;
import com.deltafinance.transactions.domain.ReconciliationState;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Decisão transacional compartilhada por reconhecimento automático e escolha do titular. */
@Service
public class InternalMatchDecisionService {

  private final InternalMatchRepository matchRepository;
  private final TransactionRepository transactionRepository;
  private final InternalMatchService matchService;
  private final InvoiceEvidencePort invoiceEvidencePort;
  private final CategoryRepository categoryRepository;
  private final TransactionCorrectionService correctionService;
  private final EncryptedValueReader encryptedValueReader;
  private final AuditService auditService;
  private final ApplicationEventPublisher eventPublisher;
  private final Clock clock;
  private final JdbcTemplate jdbcTemplate;

  public InternalMatchDecisionService(
      InternalMatchRepository matchRepository,
      TransactionRepository transactionRepository,
      InternalMatchService matchService,
      InvoiceEvidencePort invoiceEvidencePort,
      CategoryRepository categoryRepository,
      TransactionCorrectionService correctionService,
      EncryptedValueReader encryptedValueReader,
      AuditService auditService,
      ApplicationEventPublisher eventPublisher,
      Clock clock,
      JdbcTemplate jdbcTemplate) {
    this.matchRepository = matchRepository;
    this.transactionRepository = transactionRepository;
    this.matchService = matchService;
    this.invoiceEvidencePort = invoiceEvidencePort;
    this.categoryRepository = categoryRepository;
    this.correctionService = correctionService;
    this.encryptedValueReader = encryptedValueReader;
    this.auditService = auditService;
    this.eventPublisher = eventPublisher;
    this.clock = clock;
    this.jdbcTemplate = jdbcTemplate;
  }

  /** Confirmação explícita de uma sugestão, com releitura e bloqueio por titular. */
  @Transactional
  public InternalMatchView confirm(UUID userId, UUID matchId) {
    lockUser(userId);
    InternalMatch match = requirePending(userId, matchId);
    Transaction debit = requireLeg(userId, match.getDebitTransactionId());
    Transaction credit =
        match.getCreditTransactionId() == null
            ? null
            : requireLeg(userId, match.getCreditTransactionId());
    lockResources(userId, match);
    if (match.getInvoiceId() != null) {
      requireInvoiceCompatible(userId, match, debit);
    } else if (!matchService.isCompatible(userId, debit, credit)) {
      throw incompatible();
    }
    requireLegsAvailable(userId, match);
    match.confirm(InternalMatchOrigin.USER, clock.now());
    matchRepository.save(match);
    applyMatchedState(debit, credit);
    audit(match, InternalMatchOrigin.USER, "CONFIRMED");
    publishFinancialChange(userId, match);
    return matchService.views(userId, List.of(match)).getFirst();
  }

  /**
   * Confirmação automática de um candidato exato.
   *
   * <p>Reaproveita a identidade já registrada — pendente ou invalidada — para que a reavaliação não
   * viole a unicidade. Um veto humano nunca é revertido pela automação.
   */
  @Transactional
  public InternalMatchView confirmAutomatic(UUID userId, ExactCandidate candidate) {
    lockUser(userId);
    Transaction debit = requireLeg(userId, candidate.debitId());
    Transaction credit =
        candidate.creditId() == null ? null : requireLeg(userId, candidate.creditId());
    lockResources(userId, candidate.debitId(), candidate.creditId(), candidate.invoiceId());
    if (candidate.creditId() == null) {
      requireInvoiceCompatible(userId, candidate.invoiceId(), debit);
    } else if (!sameCurrency(debit, credit) || !matchService.isCompatible(userId, debit, credit)) {
      return null;
    }
    InternalMatch existing = identity(userId, candidate);
    if (existing != null && existing.getStatus() == InternalMatchStatus.REJECTED) {
      return null;
    }
    if (existing != null && existing.getStatus() == InternalMatchStatus.CONFIRMED) {
      return matchService.views(userId, List.of(existing)).getFirst();
    }
    if (legsUsedByAnotherConfirmed(userId, candidate.debitId(), candidate.creditId())) {
      return null;
    }
    InternalMatch match =
        existing != null
            ? existing
            : candidate.invoiceId() == null
                ? new InternalMatch(
                    userId,
                    candidate.kind(),
                    candidate.debitId(),
                    candidate.creditId(),
                    candidate.score(),
                    candidate.criteriaVersion(),
                    candidate.reason())
                : InternalMatch.forInvoice(
                    userId,
                    candidate.debitId(),
                    candidate.invoiceId(),
                    candidate.score(),
                    candidate.criteriaVersion(),
                    candidate.reason());
    match.confirm(InternalMatchOrigin.AUTO, clock.now());
    matchRepository.save(match);
    applyMatchedState(debit, credit);
    releaseAlternatives(userId, match);
    audit(match, InternalMatchOrigin.AUTO, "CONFIRMED");
    publishFinancialChange(userId, match);
    return matchService.views(userId, List.of(match)).getFirst();
  }

  @Transactional
  public InternalMatchView reject(UUID userId, UUID matchId) {
    lockUser(userId);
    InternalMatch match = requirePending(userId, matchId);
    lockResources(userId, match);
    match.reject(clock.now());
    matchRepository.save(match);
    audit(match, InternalMatchOrigin.USER, "REJECTED");
    // Recalcula as propostas restantes do titular; o par rejeitado permanece vetado.
    matchService.suggest(userId);
    return matchService.views(userId, List.of(match)).getFirst();
  }

  /**
   * “Não é” de um reconhecimento automático.
   *
   * <p>Rejeita o par, veta a mesma identidade em importações futuras e desfaz somente os efeitos
   * derivados daquele vínculo. Repetir a mesma intenção devolve o resultado já obtido.
   */
  @Transactional
  public InternalMatchView undo(UUID userId, UUID matchId) {
    lockUser(userId);
    InternalMatch match =
        matchRepository.findByIdAndUserId(matchId, userId).orElseThrow(NotFoundException::new);
    lockResources(userId, match);
    if (match.getStatus() == InternalMatchStatus.REJECTED) {
      return matchService.views(userId, List.of(match)).getFirst();
    }
    if (match.getStatus() != InternalMatchStatus.CONFIRMED || !match.isAutomatic()) {
      throw new ConflictException(
          "MATCH_NOT_UNDOABLE",
          "Somente um reconhecimento automático confirmado pode ser desfeito.");
    }
    Transaction debit = requireLeg(userId, match.getDebitTransactionId());
    Transaction credit =
        match.getCreditTransactionId() == null
            ? null
            : transactionRepository
                .findByIdAndUserId(match.getCreditTransactionId(), userId)
                .orElse(null);
    match.reject(clock.now(), "Desfeito pelo usuário (reconhecimento automático).");
    matchRepository.save(match);
    clearMatchedState(debit, match.getDebitTransactionId());
    if (credit != null) {
      clearMatchedState(credit, match.getCreditTransactionId());
    }
    audit(match, InternalMatchOrigin.AUTO, "UNDONE");
    matchService.suggest(userId);
    eventPublisher.publishEvent(
        new InternalMatchUndoneEvent(
            userId, match.getId(), match.getDebitTransactionId(), match.getCreditTransactionId()));
    publishTransactionChanged(userId, match);
    return matchService.views(userId, List.of(match)).getFirst();
  }

  /**
   * Comando manual do detalhe.
   *
   * <p>Com contraparte registra a escolha USER. Sem contraparte aplica a categoria canônica de
   * transferência ao lançamento conhecido, sem criar conta, par ou saldo.
   */
  @Transactional
  public ManualDecisionOutcome decideManually(
      UUID userId, UUID transactionId, UUID counterpartTransactionId) {
    Transaction first = requireLeg(userId, transactionId);
    if (counterpartTransactionId == null) {
      UUID transferCategory = transferCategoryId(userId);
      correctionService.correct(
          userId,
          transactionId,
          new TransactionCorrectionRequest(
              null,
              null,
              null,
              transferCategory,
              null,
              "Transferência para conta não conectada.",
              null,
              null,
              null,
              null));
      auditService.record(
          userId,
          AuditEventType.INTERNAL_MATCH_CONFIRMED,
          "transaction",
          transactionId,
          Map.of("origin", "USER", "outcome", "CATEGORIZED"));
      return new ManualDecisionOutcome("CATEGORIZED", transactionId, null);
    }
    Transaction second = requireLeg(userId, counterpartTransactionId);
    if (transactionId.equals(counterpartTransactionId)) {
      throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCode.MATCH_INCOMPATIBLE,
          "Escolha um lançamento diferente como contraparte.");
    }
    lockUser(userId);
    lockResources(userId, transactionId, counterpartTransactionId);
    BigDecimal firstAmount = amount(first);
    BigDecimal secondAmount = amount(second);
    Transaction debit = firstAmount.signum() < 0 ? first : second;
    Transaction credit = firstAmount.signum() < 0 ? second : first;
    if (amount(debit).signum() >= 0 || amount(credit).signum() <= 0) {
      throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCode.MATCH_INCOMPATIBLE,
          "A contraparte deve ter sentido oposto ao lançamento.");
    }
    if (!sameCurrency(debit, credit) || !matchService.isCompatible(userId, debit, credit)) {
      throw incompatible();
    }
    if (legsUsedByAnotherConfirmed(userId, debit.getId(), credit.getId())) {
      throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCode.MATCH_INCOMPATIBLE,
          "Uma das pernas já participa de outra correspondência confirmada.");
    }
    InternalMatch match = identity(userId, debit.getId(), credit.getId());
    if (match == null) {
      match =
          new InternalMatch(
              userId,
              InternalMatchKind.TRANSFER,
              debit.getId(),
              credit.getId(),
              BigDecimal.valueOf(100).setScale(2),
              InternalMatchService.CRITERIA_VERSION,
              "Transferência escolhida pelo titular.");
    } else if (match.getStatus() == InternalMatchStatus.CONFIRMED) {
      return new ManualDecisionOutcome("MATCHED", debit.getId(), match.getId());
    }
    match.confirm(InternalMatchOrigin.USER, clock.now());
    matchRepository.save(match);
    applyMatchedState(debit, credit);
    releaseAlternatives(userId, match);
    audit(match, InternalMatchOrigin.USER, "CONFIRMED");
    publishFinancialChange(userId, match);
    return new ManualDecisionOutcome("MATCHED", debit.getId(), match.getId());
  }

  public record ManualDecisionOutcome(String outcome, UUID transactionId, UUID matchId) {}

  private void requireInvoiceCompatible(UUID userId, InternalMatch match, Transaction debit) {
    requireInvoiceCompatible(userId, match.getInvoiceId(), debit);
  }

  private void requireInvoiceCompatible(UUID userId, UUID invoiceId, Transaction debit) {
    if (invoiceId == null
        || invoiceEvidencePort.target(userId, invoiceId).isEmpty()
        || debit.getCurrency() == null
        || debit.getCurrency().isBlank()) {
      throw incompatible();
    }
    InvoiceEvidencePort.InvoiceTarget target =
        invoiceEvidencePort.target(userId, invoiceId).orElseThrow();
    BigDecimal amount = amount(debit).abs();
    if (!target.currency().equalsIgnoreCase(debit.getCurrency())
        || target.total().compareTo(amount) != 0
        || target.cardAccountId().equals(debit.getAccountId())
        || Math.abs(
                java.time.temporal.ChronoUnit.DAYS.between(debit.getPostedOn(), target.dueDate()))
            > 7) {
      throw incompatible();
    }
  }

  private void requireLegsAvailable(UUID userId, InternalMatch match) {
    long confirmed =
        matchRepository.countByUserIdAndStatusAndLegIn(
            userId, InternalMatchStatus.CONFIRMED, legs(match));
    if (confirmed > 0) {
      throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCode.MATCH_INCOMPATIBLE,
          "Uma das pernas já participa de outra correspondência confirmada.");
    }
  }

  private boolean legsUsedByAnotherConfirmed(UUID userId, UUID debitId, UUID creditId) {
    List<UUID> ids = new ArrayList<>();
    ids.add(debitId);
    if (creditId != null) {
      ids.add(creditId);
    }
    return matchRepository.countByUserIdAndStatusAndLegIn(
            userId, InternalMatchStatus.CONFIRMED, ids)
        > 0;
  }

  private InternalMatch identity(UUID userId, ExactCandidate candidate) {
    for (InternalMatch match :
        matchRepository.findByUserIdAndDebitTransactionIdOrderByCreatedAtDesc(
            userId, candidate.debitId())) {
      if (Objects.equals(match.getCreditTransactionId(), candidate.creditId())
          && Objects.equals(match.getInvoiceId(), candidate.invoiceId())) {
        return match;
      }
    }
    return null;
  }

  private InternalMatch identity(UUID userId, UUID debitId, UUID creditId) {
    for (InternalMatch match :
        matchRepository.findByUserIdAndDebitTransactionIdOrderByCreatedAtDesc(userId, debitId)) {
      if (Objects.equals(match.getCreditTransactionId(), creditId)) {
        return match;
      }
    }
    return null;
  }

  /**
   * Remove sugestões alternativas que compartilham uma perna da decisão vencedora. São propostas
   * sem efeito financeiro; o veto do titular só é registrado pelos comandos de rejeição.
   */
  private void releaseAlternatives(UUID userId, InternalMatch winner) {
    for (InternalMatch other :
        matchRepository.findByUserIdAndDebitTransactionIdOrderByCreatedAtDesc(
            userId, winner.getDebitTransactionId())) {
      if (other.getId().equals(winner.getId())
          || other.getStatus() != InternalMatchStatus.PENDING) {
        continue;
      }
      matchRepository.delete(other);
    }
    if (winner.getCreditTransactionId() == null) {
      return;
    }
    for (InternalMatch other :
        matchRepository.findByUserIdAndCreditTransactionIdOrderByCreatedAtDesc(
            userId, winner.getCreditTransactionId())) {
      if (other.getId().equals(winner.getId())
          || other.getStatus() != InternalMatchStatus.PENDING) {
        continue;
      }
      matchRepository.delete(other);
    }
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

  private BigDecimal amount(Transaction transaction) {
    return encryptedValueReader.readMoney(
        transaction.getUserId(),
        "transaction",
        "amount_effective",
        transaction.getId(),
        transaction.getAmountEffectiveEnc());
  }

  private static boolean sameCurrency(Transaction debit, Transaction credit) {
    if (debit == null || credit == null) {
      return false;
    }
    String debitCurrency = debit.getCurrency();
    String creditCurrency = credit.getCurrency();
    return debitCurrency != null
        && !debitCurrency.isBlank()
        && creditCurrency != null
        && !creditCurrency.isBlank()
        && debitCurrency.equalsIgnoreCase(creditCurrency);
  }

  private UUID transferCategoryId(UUID userId) {
    for (Category category : categoryRepository.findByUserIdOrderByNameEncAsc(userId)) {
      if (category.getKind() == CategoryKind.TRANSFER) {
        return category.getId();
      }
    }
    throw new ValidationException(
        "categoryId", "Cadastre a categoria de transferências antes de usar esta ação.");
  }

  private void applyMatchedState(Transaction debit, Transaction credit) {
    markMatched(debit);
    if (credit != null) {
      markMatched(credit);
    }
  }

  private void markMatched(Transaction transaction) {
    if (transaction.getReconciliationState() == ReconciliationState.MATCHED) {
      return;
    }
    transaction.setReconciliationState(ReconciliationState.MATCHED);
    transactionRepository.save(transaction);
  }

  private void clearMatchedState(Transaction transaction, UUID transactionId) {
    if (transaction == null
        || transaction.getReconciliationState() != ReconciliationState.MATCHED
        || otherConfirmedLeg(userId(transaction), transactionId)) {
      return;
    }
    transaction.setReconciliationState(ReconciliationState.NONE);
    transactionRepository.save(transaction);
  }

  private boolean otherConfirmedLeg(UUID userId, UUID transactionId) {
    if (userId == null) {
      return false;
    }
    return matchRepository.countByUserIdAndStatusAndLegIn(
            userId, InternalMatchStatus.CONFIRMED, List.of(transactionId))
        > 0;
  }

  private static UUID userId(Transaction transaction) {
    return transaction == null ? null : transaction.getUserId();
  }

  private void audit(InternalMatch match, InternalMatchOrigin actor, String action) {
    auditService.record(
        match.getUserId(),
        "UNDONE".equals(action)
            ? AuditEventType.INTERNAL_MATCH_REJECTED
            : "CONFIRMED".equals(action)
                ? AuditEventType.INTERNAL_MATCH_CONFIRMED
                : AuditEventType.INTERNAL_MATCH_REJECTED,
        "internal_match",
        match.getId(),
        Map.of(
            "origin", actor.name(),
            "action", action,
            "kind", match.getKind().name(),
            "criteriaVersion", match.getCriteriaVersion()));
  }

  private void publishFinancialChange(UUID userId, InternalMatch match) {
    eventPublisher.publishEvent(
        new InternalMatchConfirmedEvent(
            userId, match.getDebitTransactionId(), match.getCreditTransactionId()));
    publishTransactionChanged(userId, match);
  }

  private void publishTransactionChanged(UUID userId, InternalMatch match) {
    eventPublisher.publishEvent(
        new TransactionFinancialChangedEvent(userId, match.getDebitTransactionId()));
    if (match.getCreditTransactionId() != null) {
      eventPublisher.publishEvent(
          new TransactionFinancialChangedEvent(userId, match.getCreditTransactionId()));
    }
  }

  private ApiException incompatible() {
    return new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCode.MATCH_INCOMPATIBLE,
        "As pernas deixaram de atender aos critérios desta correspondência.");
  }

  private static List<UUID> legs(InternalMatch match) {
    List<UUID> ids = new ArrayList<>();
    ids.add(match.getDebitTransactionId());
    if (match.getCreditTransactionId() != null) {
      ids.add(match.getCreditTransactionId());
    }
    return ids;
  }

  private void lockUser(UUID userId) {
    jdbcTemplate.query(
        "select pg_advisory_xact_lock(hashtextextended(?, 0))",
        rs -> null,
        "matching-user:" + userId);
  }

  private void lockResources(UUID userId, InternalMatch match) {
    lockResources(
        userId,
        match.getDebitTransactionId(),
        match.getCreditTransactionId(),
        match.getInvoiceId());
  }

  /** Bloqueia recursos em ordem estável para evitar deadlock entre decisões concorrentes. */
  private void lockResources(UUID userId, UUID... ids) {
    List<String> keys = new ArrayList<>();
    for (UUID id : ids) {
      if (id != null) {
        keys.add(id.toString());
      }
    }
    keys.sort(Comparator.naturalOrder());
    for (String key : keys) {
      jdbcTemplate.query("select pg_advisory_xact_lock(hashtextextended(?, 0))", rs -> null, key);
    }
  }
}
