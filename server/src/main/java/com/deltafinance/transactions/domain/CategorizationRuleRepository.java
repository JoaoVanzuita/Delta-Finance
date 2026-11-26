package com.deltafinance.transactions.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CategorizationRuleRepository extends JpaRepository<CategorizationRule, UUID> {

  Optional<CategorizationRule> findByIdAndUserId(UUID id, UUID userId);

  List<CategorizationRule> findByUserIdOrderByPriorityDescCreatedAtAscIdAsc(UUID userId);

  List<CategorizationRule> findByUserIdAndIdIn(UUID userId, java.util.Collection<UUID> ids);

  long countByUserIdAndActiveTrueAndDeletedAtIsNull(UUID userId);

  long countByUserIdAndUpdatedAtAfterAndDeletedAtIsNull(UUID userId, java.time.Instant updatedAt);
}
