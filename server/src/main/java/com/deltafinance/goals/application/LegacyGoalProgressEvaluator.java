package com.deltafinance.goals.application;

import com.deltafinance.accounts.application.AccountQueryService;
import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.goals.domain.AllocationMode;
import com.deltafinance.goals.domain.AllocationSourceType;
import com.deltafinance.goals.domain.FinancialGoal;
import com.deltafinance.goals.domain.FinancialGoalRepository;
import com.deltafinance.goals.domain.GoalAllocation;
import com.deltafinance.goals.domain.GoalAllocationRepository;
import com.deltafinance.goals.domain.GoalProgressRule;
import com.deltafinance.goals.domain.GoalProgressSnapshot;
import com.deltafinance.goals.domain.GoalProgressSnapshotRepository;
import com.deltafinance.investments.application.InvestmentHoldingView;
import com.deltafinance.investments.application.InvestmentQueryService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.money.Money;
import com.deltafinance.wealth.application.WealthService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Avaliação estrita da regra antiga, usada exclusivamente para converter metas existentes.
 *
 * <p>Preserva a ordem das reservas por fonte, o resíduo da última alocação percentual e o valor
 * fixo sem truncamento. Diferente da leitura antiga, ausência ou corrupção de um valor
 * indispensável interrompe a avaliação em vez de virar zero.
 */
@Service
public class LegacyGoalProgressEvaluator {

  private static final BigDecimal ZERO = Money.scaled(BigDecimal.ZERO);
  private static final String GOAL_TABLE = "financial_goal";
  private static final String ALLOCATION_TABLE = "goal_allocation";
  private static final String SNAPSHOT_TABLE = "goal_progress_snapshot";

  private final FinancialGoalRepository goalRepository;
  private final GoalAllocationRepository allocationRepository;
  private final GoalProgressSnapshotRepository snapshotRepository;
  private final AccountQueryService accountQueryService;
  private final InvestmentQueryService investmentQueryService;
  private final WealthService wealthService;
  private final EncryptedValueReader encryptedValueReader;

  public LegacyGoalProgressEvaluator(
      FinancialGoalRepository goalRepository,
      GoalAllocationRepository allocationRepository,
      GoalProgressSnapshotRepository snapshotRepository,
      AccountQueryService accountQueryService,
      InvestmentQueryService investmentQueryService,
      WealthService wealthService,
      EncryptedValueReader encryptedValueReader) {
    this.goalRepository = goalRepository;
    this.allocationRepository = allocationRepository;
    this.snapshotRepository = snapshotRepository;
    this.accountQueryService = accountQueryService;
    this.investmentQueryService = investmentQueryService;
    this.wealthService = wealthService;
    this.encryptedValueReader = encryptedValueReader;
  }

  /** Fotografia consistente dos dados do titular usada por todas as metas do mesmo lote. */
  public record Context(
      UUID userId,
      List<FinancialGoal> goals,
      Map<UUID, List<GoalAllocation>> allocationsByGoal,
      Map<UUID, BigDecimal> accountBalances,
      Map<UUID, BigDecimal> investmentBalances,
      Map<UUID, BigDecimal> manualAssetValues,
      BigDecimal netWorth) {}

  public Context load(UUID userId) {
    List<FinancialGoal> goals = goalRepository.findByUserIdOrderByCreatedAtAscIdAsc(userId);
    Map<UUID, List<GoalAllocation>> allocations = new LinkedHashMap<>();
    boolean needsNetWorth = false;
    for (FinancialGoal goal : goals) {
      List<GoalAllocation> goalAllocations =
          allocationRepository.findByUserIdAndGoalIdOrderByOrdinalAscIdAsc(userId, goal.getId());
      allocations.put(goal.getId(), goalAllocations);
      if (goal.getProgressRule() == GoalProgressRule.NET_WORTH) {
        needsNetWorth = true;
      }
    }

    java.util.Set<UUID> accountIds = new java.util.LinkedHashSet<>();
    java.util.Set<UUID> investmentIds = new java.util.LinkedHashSet<>();
    java.util.Set<UUID> manualAssetIds = new java.util.LinkedHashSet<>();
    for (List<GoalAllocation> goalAllocations : allocations.values()) {
      for (GoalAllocation allocation : goalAllocations) {
        if (allocation.getSourceId() == null) {
          continue;
        }
        switch (allocation.getSourceType()) {
          case ACCOUNT -> accountIds.add(allocation.getSourceId());
          case INVESTMENT -> investmentIds.add(allocation.getSourceId());
          case MANUAL_ASSET -> manualAssetIds.add(allocation.getSourceId());
          case MANUAL -> {
            // sem fonte externa
          }
          default -> {
            // nenhuma fonte a carregar
          }
        }
      }
    }

    Map<UUID, BigDecimal> accounts = new HashMap<>();
    for (UUID accountId : accountIds) {
      AccountView account = accountQueryService.get(userId, accountId);
      accounts.put(accountId, parseRequired(account.currentBalance()));
    }
    Map<UUID, BigDecimal> holdings = new HashMap<>();
    for (UUID investmentId : investmentIds) {
      InvestmentHoldingView holding = investmentQueryService.holding(userId, investmentId);
      holdings.put(investmentId, parseRequired(holding.balance()));
    }
    Map<UUID, BigDecimal> manualAssets = new HashMap<>();
    for (UUID manualAssetId : manualAssetIds) {
      var item = wealthService.getManual(userId, manualAssetId);
      if (!"ASSET".equals(item.kind())) {
        throw new LegacyEvaluationException("Tipo de item patrimonial incompatível.");
      }
      manualAssets.put(manualAssetId, parseRequired(item.referenceValue()));
    }
    BigDecimal netWorth =
        needsNetWorth ? parseRequired(wealthService.overview(userId).netWorth()) : ZERO;
    return new Context(userId, goals, allocations, accounts, holdings, manualAssets, netWorth);
  }

  /**
   * Avalia todas as metas na ordem de criação, devolvendo o progresso apurado pela regra antiga.
   *
   * <p>Metas pausadas/arquivadas usam o último valor diário congelado quando ele existe; na
   * ausência, a mesma avaliação das metas vivas é usada.
   */
  public Map<UUID, BigDecimal> evaluateAll(Context context) {
    Map<UUID, BigDecimal> result = new LinkedHashMap<>();
    List<FinancialGoal> ordered =
        context.goals().stream()
            .sorted(
                Comparator.comparing(
                        FinancialGoal::getCreatedAt,
                        Comparator.nullsFirst(Comparator.naturalOrder()))
                    .thenComparing(FinancialGoal::getId))
            .toList();
    Map<SourceKey, BigDecimal> plannedByEarlierGoals = new HashMap<>();

    for (FinancialGoal goal : ordered) {
      BigDecimal frozen = frozenValue(goal);
      BigDecimal value;
      if (frozen != null) {
        value = normalize(frozen);
      } else {
        value = evaluateLive(goal, context, plannedByEarlierGoals);
      }
      result.put(goal.getId(), value);

      for (AllocationContribution contribution :
          plannedContributions(
              targetAmount(goal),
              context.allocationsByGoal().getOrDefault(goal.getId(), List.of()))) {
        GoalAllocation allocation = contribution.allocation();
        if (allocation.getSourceType() == AllocationSourceType.MANUAL
            || allocation.getSourceId() == null) {
          continue;
        }
        plannedByEarlierGoals.merge(
            new SourceKey(allocation.getSourceType(), allocation.getSourceId()),
            contribution.contribution(),
            BigDecimal::add);
      }
    }
    return result;
  }

  private BigDecimal frozenValue(FinancialGoal goal) {
    if (goal.getStatus() != com.deltafinance.goals.domain.GoalStatus.PAUSED
        && goal.getStatus() != com.deltafinance.goals.domain.GoalStatus.ARCHIVED) {
      return null;
    }
    return snapshotRepository
        .findFirstByUserIdAndGoalIdOrderByReferenceDateDescIdDesc(goal.getUserId(), goal.getId())
        .map(this::snapshotValue)
        .orElse(null);
  }

  private BigDecimal snapshotValue(GoalProgressSnapshot snapshot) {
    String value =
        encryptedValueReader.readRequired(
            snapshot.getUserId(),
            SNAPSHOT_TABLE,
            "current_value",
            snapshot.getId(),
            snapshot.getCurrentValueEnc());
    return Money.scaled(new BigDecimal(value));
  }

  private BigDecimal evaluateLive(
      FinancialGoal goal, Context context, Map<SourceKey, BigDecimal> plannedByEarlierGoals) {
    BigDecimal target = targetAmount(goal);
    if (goal.getProgressRule() == GoalProgressRule.NET_WORTH) {
      return normalize(context.netWorth());
    }
    List<AllocationContribution> planned =
        plannedContributions(
            target, context.allocationsByGoal().getOrDefault(goal.getId(), List.of()));
    Map<SourceKey, BigDecimal> remainingWithinGoal = new LinkedHashMap<>();
    BigDecimal total = ZERO;
    for (AllocationContribution contribution : planned) {
      GoalAllocation allocation = contribution.allocation();
      BigDecimal value = contribution.contribution();
      if (allocation.getSourceType() != AllocationSourceType.MANUAL
          && allocation.getSourceId() != null) {
        SourceKey key = new SourceKey(allocation.getSourceType(), allocation.getSourceId());
        BigDecimal available =
            remainingWithinGoal.computeIfAbsent(
                key,
                ignored ->
                    normalize(
                        sourceBalance(key, context)
                            .subtract(plannedByEarlierGoals.getOrDefault(key, ZERO))));
        if (allocation.getAllocationMode() != AllocationMode.FIXED_AMOUNT) {
          value = value.min(available).max(ZERO);
        }
        remainingWithinGoal.put(key, available.subtract(value));
      }
      total = total.add(value);
    }
    return normalize(total);
  }

  private List<AllocationContribution> plannedContributions(
      BigDecimal target, List<GoalAllocation> allocations) {
    List<GoalAllocation> ordered =
        allocations.stream()
            .sorted(
                Comparator.comparingInt(GoalAllocation::getOrdinal)
                    .thenComparing(GoalAllocation::getId))
            .toList();
    List<GoalAllocation> percentages =
        ordered.stream()
            .filter(allocation -> allocation.getAllocationMode() == AllocationMode.PERCENTAGE)
            .toList();
    BigDecimal totalRatio =
        percentages.stream()
            .map(GoalAllocation::getAllocationRatio)
            .map(ratio -> Objects.requireNonNull(ratio, "Razão de alocação ausente"))
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    BigDecimal totalPercentageValue = target.multiply(totalRatio).setScale(2, RoundingMode.FLOOR);

    List<AllocationContribution> result = new ArrayList<>();
    BigDecimal accumulated = ZERO;
    int percentageIndex = 0;
    for (GoalAllocation allocation : ordered) {
      BigDecimal contribution;
      if (allocation.getAllocationMode() == AllocationMode.FIXED_AMOUNT) {
        contribution = allocationAmount(allocation);
      } else {
        percentageIndex++;
        if (percentageIndex == percentages.size()) {
          contribution = totalPercentageValue.subtract(accumulated);
        } else {
          contribution =
              target.multiply(allocation.getAllocationRatio()).setScale(2, RoundingMode.FLOOR);
        }
        accumulated = accumulated.add(contribution);
      }
      result.add(new AllocationContribution(allocation, Money.scaled(contribution)));
    }
    return result;
  }

  private BigDecimal sourceBalance(SourceKey key, Context context) {
    BigDecimal value =
        switch (key.sourceType()) {
          case ACCOUNT -> context.accountBalances().get(key.sourceId());
          case INVESTMENT -> context.investmentBalances().get(key.sourceId());
          case MANUAL_ASSET -> context.manualAssetValues().get(key.sourceId());
          case MANUAL -> null;
        };
    if (value == null) {
      throw new LegacyEvaluationException("Fonte indispensável sem valor conhecido.");
    }
    return value;
  }

  private BigDecimal targetAmount(FinancialGoal goal) {
    String value =
        encryptedValueReader.readRequired(
            goal.getUserId(), GOAL_TABLE, "target_amount", goal.getId(), goal.getTargetAmountEnc());
    return Money.scaled(new BigDecimal(value));
  }

  private BigDecimal allocationAmount(GoalAllocation allocation) {
    String value =
        encryptedValueReader.readRequired(
            allocation.getUserId(),
            ALLOCATION_TABLE,
            "allocated_amount",
            allocation.getId(),
            allocation.getAllocatedAmountEnc());
    return Money.scaled(new BigDecimal(value));
  }

  private static BigDecimal parseRequired(String value) {
    if (value == null || value.isBlank()) {
      throw new LegacyEvaluationException("Valor indispensável não informado.");
    }
    try {
      return Money.scaled(new BigDecimal(value.trim()));
    } catch (NumberFormatException invalid) {
      throw new LegacyEvaluationException("Valor indispensável inválido.");
    }
  }

  private static BigDecimal normalize(BigDecimal value) {
    return value.signum() < 0 ? ZERO : Money.scaled(value);
  }

  private record AllocationContribution(GoalAllocation allocation, BigDecimal contribution) {}

  private record SourceKey(AllocationSourceType sourceType, UUID sourceId) {}

  /** Falha estrita que impede o commit do titular e registra a pendência sem conversão parcial. */
  public static class LegacyEvaluationException extends RuntimeException {
    public LegacyEvaluationException(String message) {
      super(message);
    }
  }
}
