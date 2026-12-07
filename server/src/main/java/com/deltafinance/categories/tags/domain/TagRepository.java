package com.deltafinance.categories.tags.domain;

import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TagRepository extends JpaRepository<Tag, UUID> {

  Optional<Tag> findByIdAndUserId(UUID id, UUID userId);

  Optional<Tag> findByUserIdAndNameHmac(UUID userId, byte[] nameHmac);

  List<Tag> findByUserIdOrderByNameEncAsc(UUID userId);

  List<Tag> findByUserIdAndIdIn(UUID userId, Collection<UUID> ids);

  /** Bloqueia a tag para coordenar renomeação, arquivamento e exclusão com a atribuição. */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select t from Tag t where t.id = :id and t.userId = :userId")
  Optional<Tag> findByIdAndUserIdForUpdate(@Param("id") UUID id, @Param("userId") UUID userId);
}
