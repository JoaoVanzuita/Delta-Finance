package com.deltafinance.categories.domain;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CategoryRepository extends JpaRepository<Category, UUID> {

  Optional<Category> findByUserIdAndNormalizedNameHash(UUID userId, byte[] normalizedNameHash);

  Optional<Category> findByIdAndUserId(UUID id, UUID userId);

  /**
   * Bloqueia a linha da categoria para validar elegibilidade e gravar o limite na mesma transação.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select c from Category c where c.id = :id and c.userId = :userId")
  Optional<Category> findByIdAndUserIdForUpdate(@Param("id") UUID id, @Param("userId") UUID userId);

  Optional<Category> findByUserIdAndPredefinedKey(UUID userId, String predefinedKey);

  List<Category> findByUserIdOrderByNameEncAsc(UUID userId);

  List<Category> findByUserIdAndIdIn(UUID userId, java.util.Collection<UUID> ids);
}
