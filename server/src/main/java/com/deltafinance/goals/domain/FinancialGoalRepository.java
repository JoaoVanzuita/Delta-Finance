package com.deltafinance.goals.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** Metas financeiras, sempre escopadas pelo usuário da sessão. */
public interface FinancialGoalRepository extends JpaRepository<FinancialGoal, UUID> {

  Optional<FinancialGoal> findByIdAndUserId(UUID id, UUID userId);

  List<FinancialGoal> findByUserIdOrderByCreatedAtDesc(UUID userId);

  List<FinancialGoal> findByUserIdOrderByCreatedAtAscIdAsc(UUID userId);

  Optional<FinancialGoal> findFirstByUserIdAndSourceTypeAndSourceId(
      UUID userId, GoalSourceType sourceType, UUID sourceId);

  Optional<FinancialGoal> findFirstByUserIdAndSourceTypeAndSourceIdAndIdNot(
      UUID userId, GoalSourceType sourceType, UUID sourceId, UUID id);

  @Query(
      "select g from FinancialGoal g where g.sourceType is null order by g.userId, g.createdAt, g.id")
  List<FinancialGoal> legacyPending();

  @Query("select count(g) from FinancialGoal g where g.sourceType is null")
  long legacyPendingCount();
}
