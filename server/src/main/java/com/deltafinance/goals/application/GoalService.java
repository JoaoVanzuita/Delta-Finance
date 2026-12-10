package com.deltafinance.goals.application;

import com.deltafinance.goals.api.GoalRequest;
import com.deltafinance.goals.domain.FinancialGoal;
import com.deltafinance.goals.domain.FinancialGoalRepository;
import com.deltafinance.goals.domain.GoalAllocationRepository;
import com.deltafinance.goals.domain.GoalProgressSnapshotRepository;
import com.deltafinance.goals.domain.GoalSourceType;
import com.deltafinance.goals.domain.GoalStatus;
import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.ConflictException;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.wealth.application.WealthSnapshotService;
import com.deltafinance.wealth.domain.WealthSourceType;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * CRUD de metas e composição da visão com progresso e série mensal.
 *
 * <p>Não há qualquer efeito financeiro: metas apenas leem saldos, posições e observações
 * patrimoniais. As únicas escritas são a própria meta e a confirmação do aviso de conversão. O GET
 * não grava snapshot.
 */
@Service
public class GoalService {

  private static final String GOAL_TABLE = "financial_goal";

  private final FinancialGoalRepository goalRepository;
  private final GoalAllocationRepository allocationRepository;
  private final GoalProgressSnapshotRepository snapshotRepository;
  private final GoalProgressService progressService;
  private final WealthSnapshotService wealthSnapshotService;
  private final CryptoService cryptoService;
  private final EncryptedValueReader encryptedValueReader;
  private final AuditService auditService;
  private final Clock clock;

  public GoalService(
      FinancialGoalRepository goalRepository,
      GoalAllocationRepository allocationRepository,
      GoalProgressSnapshotRepository snapshotRepository,
      GoalProgressService progressService,
      WealthSnapshotService wealthSnapshotService,
      CryptoService cryptoService,
      EncryptedValueReader encryptedValueReader,
      AuditService auditService,
      Clock clock) {
    this.goalRepository = goalRepository;
    this.allocationRepository = allocationRepository;
    this.snapshotRepository = snapshotRepository;
    this.progressService = progressService;
    this.wealthSnapshotService = wealthSnapshotService;
    this.cryptoService = cryptoService;
    this.encryptedValueReader = encryptedValueReader;
    this.auditService = auditService;
    this.clock = clock;
  }

  @Transactional
  public List<GoalView> list(UUID userId) {
    GoalProgressService.SourceContext context = progressService.sourceContext(userId);
    return goalRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
        .map(goal -> toView(userId, goal, context))
        .toList();
  }

  @Transactional
  public GoalView get(UUID userId, UUID goalId) {
    FinancialGoal goal = requireGoal(userId, goalId);
    return toView(userId, goal, progressService.sourceContext(userId));
  }

  @Transactional
  public GoalView create(UUID userId, GoalRequest request) {
    ParsedGoal parsed = parse(request);
    progressService.validateSource(userId, parsed.sourceType(), parsed.sourceId());
    if (parsed.sourceType() != GoalSourceType.MANUAL) {
      requireSourceAvailable(userId, parsed.sourceType(), parsed.sourceId(), null);
    }

    FinancialGoal goal = new FinancialGoal(userId);
    goal.apply(
        encrypt(goal, "name", parsed.name()),
        encrypt(goal, "target_amount", format(parsed.target())),
        parsed.targetDate());
    goal.assignSource(
        parsed.sourceType(),
        parsed.sourceId(),
        parsed.sourceType() == GoalSourceType.MANUAL
            ? encrypt(goal, GoalProgressService.MANUAL_AMOUNT_COLUMN, format(parsed.manualAmount()))
            : null,
        clock.today());
    saveAndFlush(goal);

    auditService.record(
        userId,
        AuditEventType.GOAL_CREATED,
        GOAL_TABLE,
        goal.getId(),
        Map.of("sourceType", parsed.sourceType().name()));
    return toView(userId, goal, progressService.sourceContext(userId));
  }

  @Transactional
  public GoalView update(UUID userId, UUID goalId, GoalRequest request) {
    FinancialGoal goal = requireGoal(userId, goalId);
    ParsedGoal parsed = parse(request);

    boolean sourceChanged =
        goal.getSourceType() != parsed.sourceType()
            || (parsed.sourceType() != GoalSourceType.MANUAL
                && !Objects.equals(goal.getSourceId(), parsed.sourceId()));
    boolean manualAmountChanged =
        parsed.sourceType() == GoalSourceType.MANUAL
            && !sameManualAmount(goal, parsed.manualAmount());

    if (sourceChanged) {
      // Fonte já vinculada pode ter ficado indisponível; nesse caso a edição de nome/prazo
      // continua permitida e a leitura mostra a qualidade. Somente a troca exige validação.
      progressService.validateSource(userId, parsed.sourceType(), parsed.sourceId());
      if (parsed.sourceType() != GoalSourceType.MANUAL) {
        requireSourceAvailable(userId, parsed.sourceType(), parsed.sourceId(), goal.getId());
      }
    }

    BigDecimal oldTarget = progressService.targetAmount(goal);
    boolean materialChange =
        oldTarget.compareTo(parsed.target()) != 0
            || !Objects.equals(goal.getTargetDate(), parsed.targetDate())
            || sourceChanged
            || manualAmountChanged;

    goal.apply(
        encrypt(goal, "name", parsed.name()),
        encrypt(goal, "target_amount", format(parsed.target())),
        parsed.targetDate());
    byte[] manualAmountEnc =
        parsed.sourceType() == GoalSourceType.MANUAL
            ? encrypt(goal, GoalProgressService.MANUAL_AMOUNT_COLUMN, format(parsed.manualAmount()))
            : null;
    LocalDate sourceSince =
        sourceChanged || goal.getSourceSince() == null ? clock.today() : goal.getSourceSince();
    goal.assignSource(parsed.sourceType(), parsed.sourceId(), manualAmountEnc, sourceSince);
    if (materialChange) {
      goal.markChanged(clock.now());
    }
    saveAndFlush(goal);

    auditService.record(
        userId,
        AuditEventType.GOAL_UPDATED,
        GOAL_TABLE,
        goal.getId(),
        Map.of("changed", materialChange));
    return toView(userId, goal, progressService.sourceContext(userId));
  }

  @Transactional
  public GoalView updateStatus(UUID userId, UUID goalId, String statusValue) {
    FinancialGoal goal = requireGoal(userId, goalId);
    GoalStatus requested = parseActionStatus(statusValue);
    boolean wasFrozen = goal.isFrozen();

    if (requested == GoalStatus.ACTIVE) {
      goal.acknowledgeChange();
      if (wasFrozen) {
        // Retomar recalcula a partir da fonte e inicia uma nova vigência.
        goal.clearFreeze();
        goal.assignSource(
            goal.getSourceType(), goal.getSourceId(), goal.getManualAmountEnc(), clock.today());
      }
      goal.changeStatus(GoalStatus.ACTIVE);
    } else {
      if (!wasFrozen) {
        GoalProgressService.Evaluation evaluation = progressService.evaluate(userId, goal);
        byte[] frozen =
            evaluation.available()
                ? encrypt(
                    goal,
                    GoalProgressService.FROZEN_AMOUNT_COLUMN,
                    format(evaluation.currentValue()))
                : null;
        goal.freeze(frozen, clock.today());
      }
      // PAUSED é obsoleto: pausar equivale a arquivar com o valor congelado (R18).
      goal.changeStatus(requested == GoalStatus.PAUSED ? GoalStatus.ARCHIVED : requested);
    }
    goalRepository.saveAndFlush(goal);

    auditService.record(
        userId,
        AuditEventType.GOAL_STATUS_CHANGED,
        GOAL_TABLE,
        goal.getId(),
        Map.of("status", goal.getStatus().name()));
    return toView(userId, goal, progressService.sourceContext(userId));
  }

  /** Série mensal de meses fechados; nunca paginação diária nem snapshot por leitura. */
  @Transactional
  public GoalProgressResponse progress(UUID userId, UUID goalId) {
    FinancialGoal goal = requireGoal(userId, goalId);
    if (goal.getSourceType() == null) {
      return new GoalProgressResponse("WEALTH_SNAPSHOT", List.of());
    }
    if (goal.getSourceType() == GoalSourceType.MANUAL) {
      return new GoalProgressResponse("MANUAL", List.of());
    }
    LocalDate since = goal.getSourceSince() == null ? date(goal) : goal.getSourceSince();
    WealthSourceType wealthSourceType =
        goal.getSourceType() == GoalSourceType.ACCOUNT
            ? WealthSourceType.ACCOUNT
            : WealthSourceType.INVESTMENT;
    List<WealthSnapshotService.SourceObservation> observations =
        wealthSnapshotService.sourceObservations(
            userId,
            wealthSourceType,
            goal.getSourceId(),
            since,
            goal.isFrozen() ? goal.getFrozenAt() : null);
    List<GoalProgressResponse.Point> points =
        observations.stream()
            .map(
                observation ->
                    new GoalProgressResponse.Point(
                        observation.month().toString(),
                        observation.capturedOn(),
                        observation.referenceDate(),
                        observation.currentValue(),
                        observation.quality()))
            .toList();
    return new GoalProgressResponse("WEALTH_SNAPSHOT", points);
  }

  /** Confirmação idempotente do aviso de conversão; não altera estado nem CHANGED. */
  @Transactional
  public void acknowledgeMigrationNotice(UUID userId, UUID goalId) {
    FinancialGoal goal = requireGoal(userId, goalId);
    if (goal.hasPendingMigrationNotice()) {
      goal.acknowledgeMigrationNotice(clock.now());
      goalRepository.save(goal);
      auditService.record(
          userId,
          AuditEventType.GOAL_UPDATED,
          GOAL_TABLE,
          goal.getId(),
          Map.of("migrationNotice", "ACKNOWLEDGED"));
    }
  }

  @Transactional
  public void delete(UUID userId, UUID goalId) {
    FinancialGoal goal = requireGoal(userId, goalId);
    allocationRepository.deleteByUserIdAndGoalId(userId, goalId);
    snapshotRepository.deleteByUserIdAndGoalId(userId, goalId);
    goalRepository.delete(goal);
    auditService.record(userId, AuditEventType.GOAL_DELETED, GOAL_TABLE, goalId);
  }

  private GoalView toView(
      UUID userId, FinancialGoal goal, GoalProgressService.SourceContext context) {
    BigDecimal target = progressService.targetAmount(goal);
    GoalProgressService.Evaluation evaluation = progressService.evaluate(userId, goal, context);
    GoalStatus status = progressService.effectiveStatus(goal, evaluation, target);
    BigDecimal monthly =
        progressService.monthlyAmount(evaluation, target, goal.getTargetDate(), status);
    String manualAmount = null;
    if (goal.getSourceType() == GoalSourceType.MANUAL && goal.getManualAmountEnc() != null) {
      Optional<BigDecimal> amount =
          encryptedValueReader.tryReadMoney(
              userId,
              GOAL_TABLE,
              GoalProgressService.MANUAL_AMOUNT_COLUMN,
              goal.getId(),
              goal.getManualAmountEnc());
      manualAmount = amount.map(GoalProgressService::format).orElse(null);
    }

    return new GoalView(
        goal.getId(),
        decryptText(goal, "name", goal.getNameEnc()),
        format(target),
        goal.getTargetDate(),
        goal.getSourceType() == null ? null : goal.getSourceType().name(),
        goal.getSourceId(),
        progressService.sourceLabel(goal, context),
        manualAmount,
        simpleStatus(status),
        goal.getCreatedAt(),
        goal.getChangedAt(),
        GoalProgressService.format(evaluation.currentValue()),
        GoalProgressService.format(evaluation.percentage()),
        GoalProgressService.format(evaluation.remaining()),
        GoalProgressService.format(monthly),
        evaluation.quality().name(),
        evaluation.referenceDate(),
        evaluation.negativeBalance(),
        goal.hasPendingMigrationNotice()
            ? new GoalView.MigrationNotice(goal.getMigrationNoticeReason().name())
            : null,
        status == GoalStatus.OVERDUE,
        status.name());
  }

  /** Estado visível (R18): em andamento, concluída ou arquivada; atraso e aviso são derivados. */
  static String simpleStatus(GoalStatus effective) {
    return switch (effective) {
      case ACHIEVED -> "DONE";
      case PAUSED, ARCHIVED -> "ARCHIVED";
      case ACTIVE, OVERDUE, CHANGED -> "ACTIVE";
    };
  }

  private ParsedGoal parse(GoalRequest request) {
    if (!request.getUnknownFields().isEmpty()) {
      throw new ValidationException("request", "Campos não suportados no formato atual de metas.");
    }
    String name = requireText(request.getName(), "name", 120);
    BigDecimal target = parsePositiveMoney(request.getTargetAmount(), "targetAmount");
    GoalSourceType sourceType =
        parseEnum(GoalSourceType.class, request.getSourceType(), "sourceType");
    BigDecimal manualAmount = null;
    if (sourceType == GoalSourceType.MANUAL) {
      if (request.getSourceId() != null) {
        throw new ValidationException(
            "sourceId", "Valor manual não aceita identificador de fonte.");
      }
      manualAmount = parseNonNegativeMoney(request.getManualAmount(), "manualAmount");
    } else {
      if (request.getSourceId() == null) {
        throw new ValidationException("sourceId", "Informe a fonte da meta.");
      }
      if (request.getManualAmount() != null && !request.getManualAmount().isBlank()) {
        throw new ValidationException("manualAmount", "Fonte externa dispensa a quantia manual.");
      }
    }
    return new ParsedGoal(
        name, target, request.getTargetDate(), sourceType, request.getSourceId(), manualAmount);
  }

  private void requireSourceAvailable(
      UUID userId, GoalSourceType sourceType, UUID sourceId, UUID excludingGoalId) {
    Optional<FinancialGoal> existing =
        excludingGoalId == null
            ? goalRepository.findFirstByUserIdAndSourceTypeAndSourceId(userId, sourceType, sourceId)
            : goalRepository.findFirstByUserIdAndSourceTypeAndSourceIdAndIdNot(
                userId, sourceType, sourceId, excludingGoalId);
    if (existing.isPresent()) {
      throw new ConflictException(
          "GOAL_SOURCE_IN_USE", "Esta fonte já está vinculada a outra meta.");
    }
  }

  private boolean sameManualAmount(FinancialGoal goal, BigDecimal amount) {
    if (goal.getManualAmountEnc() == null) {
      return false;
    }
    Optional<BigDecimal> current =
        encryptedValueReader.tryReadMoney(
            goal.getUserId(),
            GOAL_TABLE,
            GoalProgressService.MANUAL_AMOUNT_COLUMN,
            goal.getId(),
            goal.getManualAmountEnc());
    return current.isPresent() && current.get().compareTo(amount) == 0;
  }

  private void saveAndFlush(FinancialGoal goal) {
    try {
      goalRepository.saveAndFlush(goal);
    } catch (DataIntegrityViolationException conflict) {
      throw new ConflictException(
          "GOAL_SOURCE_IN_USE", "Esta fonte já está vinculada a outra meta.");
    }
  }

  private FinancialGoal requireGoal(UUID userId, UUID goalId) {
    return goalRepository.findByIdAndUserId(goalId, userId).orElseThrow(NotFoundException::new);
  }

  private byte[] encrypt(FinancialGoal goal, String column, String value) {
    return cryptoService.encrypt(
        value, new CryptoContext(goal.getUserId(), GOAL_TABLE, column, goal.getId()));
  }

  private String decryptText(FinancialGoal goal, String column, byte[] ciphertext) {
    return encryptedValueReader
        .tryRead(goal.getUserId(), GOAL_TABLE, column, goal.getId(), ciphertext)
        .orElse(null);
  }

  private LocalDate date(FinancialGoal goal) {
    return goal.getCreatedAt() == null
        ? clock.today()
        : LocalDate.ofInstant(goal.getCreatedAt(), clock.zone());
  }

  private static BigDecimal parsePositiveMoney(String value, String field) {
    BigDecimal parsed = parseNonNegativeMoney(value, field);
    if (parsed.signum() <= 0) {
      throw new ValidationException(field, "Informe um valor maior que zero.");
    }
    return parsed;
  }

  private static BigDecimal parseNonNegativeMoney(String value, String field) {
    if (value == null || value.isBlank()) {
      throw new ValidationException(field, "Informe um valor.");
    }
    BigDecimal parsed;
    try {
      parsed = new BigDecimal(value.trim());
    } catch (NumberFormatException exception) {
      throw new ValidationException(field, "Valor inválido.");
    }
    if (parsed.signum() < 0) {
      throw new ValidationException(field, "O valor não pode ser negativo.");
    }
    return Money.scaled(parsed);
  }

  private static String requireText(String value, String field, int maxLength) {
    if (value == null || value.isBlank()) {
      throw new ValidationException(field, "Informe o nome da meta.");
    }
    String trimmed = value.strip();
    if (trimmed.length() > maxLength) {
      throw new ValidationException(
          field, "O valor deve ter no máximo " + maxLength + " caracteres.");
    }
    return trimmed;
  }

  private static GoalStatus parseActionStatus(String value) {
    GoalStatus status = parseEnum(GoalStatus.class, value, "status");
    if (status != GoalStatus.ACTIVE
        && status != GoalStatus.PAUSED
        && status != GoalStatus.ARCHIVED) {
      throw new ValidationException("status", "Use ACTIVE, PAUSED ou ARCHIVED.");
    }
    return status;
  }

  private static <E extends Enum<E>> E parseEnum(Class<E> type, String value, String field) {
    if (value == null || value.isBlank()) {
      throw new ValidationException(field, "Valor inválido.");
    }
    try {
      return Enum.valueOf(type, value.trim().toUpperCase(Locale.ROOT));
    } catch (IllegalArgumentException exception) {
      throw new ValidationException(field, "Valor inválido.");
    }
  }

  private static String format(BigDecimal value) {
    return Money.plain(value);
  }

  private record ParsedGoal(
      String name,
      BigDecimal target,
      LocalDate targetDate,
      GoalSourceType sourceType,
      UUID sourceId,
      BigDecimal manualAmount) {}
}
