package com.deltafinance.goals.application;

import com.deltafinance.accounts.application.AccountQueryService;
import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.goals.domain.AllocationMode;
import com.deltafinance.goals.domain.AllocationSourceType;
import com.deltafinance.goals.domain.FinancialGoal;
import com.deltafinance.goals.domain.FinancialGoalRepository;
import com.deltafinance.goals.domain.GoalAllocation;
import com.deltafinance.goals.domain.GoalMigrationNoticeReason;
import com.deltafinance.goals.domain.GoalProgressRule;
import com.deltafinance.goals.domain.GoalProgressSnapshot;
import com.deltafinance.goals.domain.GoalProgressSnapshotRepository;
import com.deltafinance.goals.domain.GoalSourceType;
import com.deltafinance.investments.application.InvestmentHoldingView;
import com.deltafinance.investments.application.InvestmentQueryService;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.time.Clock;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Conversor de manutenção das metas legadas para o modelo de fonte exclusiva.
 *
 * <p>Executa por titular, sem chamadas ao provedor. Avalia todos os valores antes da primeira
 * gravação, congela metas pausadas/arquivadas, recifra os montantes no contexto de destino e só
 * confirma o lote inteiro do titular. Reexecuções ignoram linhas já convertidas e preservam
 * valores, avisos e confirmações.
 */
@Service
public class GoalMigrationService {

  private static final Logger LOG = LoggerFactory.getLogger(GoalMigrationService.class);
  private static final String GOAL_TABLE = "financial_goal";
  private static final String MANUAL_AMOUNT_COLUMN = "manual_amount";
  private static final String FROZEN_AMOUNT_COLUMN = "frozen_amount";

  private final FinancialGoalRepository goalRepository;
  private final GoalProgressSnapshotRepository snapshotRepository;
  private final LegacyGoalProgressEvaluator evaluator;
  private final AccountQueryService accountQueryService;
  private final InvestmentQueryService investmentQueryService;
  private final CryptoService cryptoService;
  private final JdbcTemplate jdbcTemplate;
  private final Clock clock;
  private final TransactionTemplate transactions;

  public GoalMigrationService(
      FinancialGoalRepository goalRepository,
      GoalProgressSnapshotRepository snapshotRepository,
      LegacyGoalProgressEvaluator evaluator,
      AccountQueryService accountQueryService,
      InvestmentQueryService investmentQueryService,
      CryptoService cryptoService,
      JdbcTemplate jdbcTemplate,
      Clock clock,
      PlatformTransactionManager transactionManager) {
    this.goalRepository = goalRepository;
    this.snapshotRepository = snapshotRepository;
    this.evaluator = evaluator;
    this.accountQueryService = accountQueryService;
    this.investmentQueryService = investmentQueryService;
    this.cryptoService = cryptoService;
    this.jdbcTemplate = jdbcTemplate;
    this.clock = clock;
    this.transactions = new TransactionTemplate(transactionManager);
  }

  /**
   * Converte todos os titulares com metas pendentes.
   *
   * <p>Falhas são isoladas por titular: nenhum lote parcial é confirmado. A restrição final só é
   * validada quando não existe pendência.
   */
  public MigrationReport migrateAll(boolean dryRun) {
    Map<UUID, List<FinancialGoal>> pendingByUser = new LinkedHashMap<>();
    for (FinancialGoal goal : goalRepository.legacyPending()) {
      pendingByUser.computeIfAbsent(goal.getUserId(), ignored -> new ArrayList<>()).add(goal);
    }
    int converted = 0;
    int linked = 0;
    int failedUsers = 0;
    for (UUID userId : pendingByUser.keySet()) {
      try {
        UserConversion result =
            Objects.requireNonNull(transactions.execute(status -> migrateUser(userId, dryRun)));
        converted += result.converted();
        linked += result.linked();
      } catch (RuntimeException failure) {
        failedUsers++;
        LOG.error(
            "Conversão de metas interrompida para o titular: user={} error={}",
            userId,
            failure.getClass().getSimpleName());
      }
    }
    boolean constraintsValidated = false;
    if (!dryRun && failedUsers == 0) {
      constraintsValidated = validateFinalState();
    }
    return new MigrationReport(
        dryRun,
        pendingByUser.size(),
        converted,
        linked,
        converted - linked,
        failedUsers,
        goalRepository.legacyPendingCount(),
        constraintsValidated);
  }

  private UserConversion migrateUser(UUID userId, boolean dryRun) {
    LegacyGoalProgressEvaluator.Context context = evaluator.load(userId);
    Map<UUID, BigDecimal> values = evaluator.evaluateAll(context);
    List<FinancialGoal> pending =
        context.goals().stream().filter(FinancialGoal::isLegacyPending).toList();
    if (pending.isEmpty()) {
      return new UserConversion(0, 0);
    }

    List<Candidate> candidates = new ArrayList<>();
    for (FinancialGoal goal : pending) {
      List<GoalAllocation> allocations =
          context.allocationsByGoal().getOrDefault(goal.getId(), List.of());
      if (allocations.size() != 1) {
        continue;
      }
      GoalAllocation allocation = allocations.get(0);
      if (allocation.getAllocationMode() != AllocationMode.PERCENTAGE
          || allocation.getAllocationRatio() == null
          || allocation.getAllocationRatio().compareTo(BigDecimal.ONE) != 0
          || allocation.getSourceId() == null
          || (allocation.getSourceType() != AllocationSourceType.ACCOUNT
              && allocation.getSourceType() != AllocationSourceType.INVESTMENT)) {
        continue;
      }
      if (eligible(allocation.getSourceType(), allocation.getSourceId(), context)) {
        candidates.add(new Candidate(goal, allocation));
      }
    }
    candidates.sort(
        Comparator.comparing(
                (Candidate candidate) -> candidate.goal().getCreatedAt(),
                Comparator.nullsFirst(Comparator.naturalOrder()))
            .thenComparing(candidate -> candidate.goal().getId()));

    Map<SourceKey, UUID> selected = new HashMap<>();
    for (Candidate candidate : candidates) {
      selected.putIfAbsent(
          new SourceKey(
              candidate.allocation().getSourceType(), candidate.allocation().getSourceId()),
          candidate.goal().getId());
    }

    int linked = 0;
    for (FinancialGoal goal : pending) {
      List<GoalAllocation> allocations =
          context.allocationsByGoal().getOrDefault(goal.getId(), List.of());
      GoalAllocation single = allocations.size() == 1 ? allocations.get(0) : null;
      SourceKey key =
          single == null || single.getSourceId() == null
              ? null
              : new SourceKey(single.getSourceType(), single.getSourceId());
      UUID winner = key == null ? null : selected.get(key);
      boolean linkedAutomatically = winner != null && winner.equals(goal.getId());
      if (linkedAutomatically) {
        linked++;
      }

      if (dryRun) {
        continue;
      }

      BigDecimal value = values.getOrDefault(goal.getId(), BigDecimal.ZERO);
      LocalDate sourceSince = sourceSince(goal, single);
      byte[] manualAmount =
          encrypt(userId, goal.getId(), MANUAL_AMOUNT_COLUMN, GoalProgressService.format(value));
      byte[] frozenAmount = null;
      LocalDate frozenAt = null;
      if (goal.isFrozen()) {
        frozenAt = frozenDate(userId, goal);
        frozenAmount =
            encrypt(userId, goal.getId(), FROZEN_AMOUNT_COLUMN, GoalProgressService.format(value));
      }

      if (linkedAutomatically) {
        goal.assignSource(
            single.getSourceType() == AllocationSourceType.ACCOUNT
                ? GoalSourceType.ACCOUNT
                : GoalSourceType.INVESTMENT,
            single.getSourceId(),
            null,
            sourceSince);
        if (frozenAt != null) {
          goal.freeze(frozenAmount, frozenAt);
        }
      } else {
        goal.markMigratedManual(
            manualAmount,
            noticeReason(goal, single, key, selected, context),
            frozenAmount,
            frozenAt,
            sourceSince);
      }
      goalRepository.save(goal);
    }
    goalRepository.flush();
    return new UserConversion(pending.size(), linked);
  }

  private GoalMigrationNoticeReason noticeReason(
      FinancialGoal goal,
      GoalAllocation single,
      SourceKey key,
      Map<SourceKey, UUID> selected,
      LegacyGoalProgressEvaluator.Context context) {
    if (goal.getProgressRule() == GoalProgressRule.NET_WORTH) {
      return GoalMigrationNoticeReason.NET_WORTH;
    }
    if (single != null
        && single.getSourceId() != null
        && single.getAllocationMode() == AllocationMode.PERCENTAGE
        && single.getAllocationRatio() != null
        && single.getAllocationRatio().compareTo(BigDecimal.ONE) == 0
        && (single.getSourceType() == AllocationSourceType.ACCOUNT
            || single.getSourceType() == AllocationSourceType.INVESTMENT)) {
      if (key != null && selected.containsKey(key)) {
        return GoalMigrationNoticeReason.SOURCE_IN_USE;
      }
      if (!eligible(single.getSourceType(), single.getSourceId(), context)) {
        return GoalMigrationNoticeReason.SOURCE_INELIGIBLE;
      }
    }
    return GoalMigrationNoticeReason.ALLOCATION_PATTERN;
  }

  private boolean eligible(
      AllocationSourceType sourceType, UUID sourceId, LegacyGoalProgressEvaluator.Context context) {
    if (sourceType == AllocationSourceType.ACCOUNT) {
      if (!context.accountBalances().containsKey(sourceId)) {
        return false;
      }
      try {
        AccountView account = accountQueryService.get(context.userId(), sourceId);
        return "ACTIVE".equals(account.status())
            && ("BANK".equals(account.type())
                || "CASH".equals(account.type())
                || "WALLET".equals(account.type()))
            && "BRL".equalsIgnoreCase(account.currency())
            && account.currentBalance() != null
            && !account.currentBalance().isBlank();
      } catch (RuntimeException unavailable) {
        return false;
      }
    }
    if (sourceType == AllocationSourceType.INVESTMENT) {
      if (!context.investmentBalances().containsKey(sourceId)) {
        return false;
      }
      try {
        InvestmentHoldingView holding = investmentQueryService.holding(context.userId(), sourceId);
        return "ACTIVE".equals(holding.status())
            && holding.unavailableAt() == null
            && "BRL".equalsIgnoreCase(holding.currency())
            && holding.balance() != null
            && !holding.balance().isBlank();
      } catch (RuntimeException unavailable) {
        return false;
      }
    }
    return false;
  }

  private LocalDate sourceSince(FinancialGoal goal, GoalAllocation allocation) {
    LocalDate created =
        goal.getCreatedAt() == null
            ? clock.today()
            : LocalDate.ofInstant(goal.getCreatedAt(), clock.zone());
    LocalDate effective = allocation == null ? null : allocation.getEffectiveFrom();
    LocalDate since =
        effective == null ? created : created.isAfter(effective) ? created : effective;
    return since.isAfter(clock.today()) ? clock.today() : since;
  }

  private LocalDate frozenDate(UUID userId, FinancialGoal goal) {
    return snapshotRepository
        .findFirstByUserIdAndGoalIdOrderByReferenceDateDescIdDesc(userId, goal.getId())
        .map(GoalProgressSnapshot::getReferenceDate)
        .orElse(clock.today());
  }

  private byte[] encrypt(UUID userId, UUID goalId, String column, String value) {
    return cryptoService.encrypt(value, new CryptoContext(userId, GOAL_TABLE, column, goalId));
  }

  private boolean validateFinalState() {
    if (goalRepository.legacyPendingCount() != 0) {
      LOG.warn("Conversão de metas incompleta: ainda existem linhas pendentes.");
      return false;
    }
    try {
      jdbcTemplate.execute(
          "alter table financial_goal validate constraint financial_goal_source_ck");
      jdbcTemplate.execute(
          "alter table financial_goal validate constraint financial_goal_source_required_ck");
      jdbcTemplate.execute(
          "alter table financial_goal validate constraint financial_goal_migration_notice_ck");
      return true;
    } catch (RuntimeException invalid) {
      LOG.error(
          "Restrição final de metas não pôde ser validada: {}", invalid.getClass().getSimpleName());
      return false;
    }
  }

  /** Relatório sanitizado: apenas contagens e estado, sem nomes, valores ou IDs. */
  public record MigrationReport(
      boolean dryRun,
      int usersProcessed,
      int goalsConverted,
      int goalsLinked,
      int goalsManual,
      int usersFailed,
      long pendingGoals,
      boolean constraintsValidated) {}

  private record UserConversion(int converted, int linked) {}

  private record Candidate(FinancialGoal goal, GoalAllocation allocation) {}

  private record SourceKey(AllocationSourceType sourceType, UUID sourceId) {}
}
