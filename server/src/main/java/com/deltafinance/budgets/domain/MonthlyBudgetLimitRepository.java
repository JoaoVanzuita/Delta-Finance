package com.deltafinance.budgets.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Persistência de limites mensais, sempre escopada pelo titular. */
public interface MonthlyBudgetLimitRepository extends JpaRepository<MonthlyBudgetLimit, UUID> {

  List<MonthlyBudgetLimit> findByUserIdAndMonthStart(UUID userId, java.time.LocalDate monthStart);

  Optional<MonthlyBudgetLimit> findByIdAndUserId(UUID id, UUID userId);

  @Query(
      """
      select l from MonthlyBudgetLimit l
      where l.userId = :userId
        and l.monthStart = :monthStart
        and l.categoryId = :categoryId
      """)
  Optional<MonthlyBudgetLimit> findByUserMonthAndCategory(
      @Param("userId") UUID userId,
      @Param("monthStart") java.time.LocalDate monthStart,
      @Param("categoryId") UUID categoryId);

  @Query(
      """
      select l from MonthlyBudgetLimit l
      where l.userId = :userId
        and l.monthStart = :monthStart
        and l.categoryId is null
      """)
  Optional<MonthlyBudgetLimit> findByUserMonthGeneral(
      @Param("userId") UUID userId, @Param("monthStart") java.time.LocalDate monthStart);
}
