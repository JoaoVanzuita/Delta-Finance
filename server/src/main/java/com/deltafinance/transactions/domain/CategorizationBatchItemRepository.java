package com.deltafinance.transactions.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CategorizationBatchItemRepository
    extends JpaRepository<CategorizationBatchItem, UUID> {

  List<CategorizationBatchItem> findByUserIdAndBatchIdOrderByTransactionIdAsc(
      UUID userId, UUID batchId);

  Optional<CategorizationBatchItem> findByIdAndUserId(UUID id, UUID userId);
}
