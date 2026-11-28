package com.deltafinance.connections.domain;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CardBillReadStatusRepository extends JpaRepository<CardBillReadStatus, UUID> {

  Optional<CardBillReadStatus> findByUserIdAndAccountId(UUID userId, UUID accountId);

  List<CardBillReadStatus> findByUserIdAndAccountIdIn(UUID userId, Collection<UUID> accountIds);
}
