package com.deltafinance.transactions.domain;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CategorizationBatchRepository extends JpaRepository<CategorizationBatch, UUID> {

  Optional<CategorizationBatch> findByIdAndUserId(UUID id, UUID userId);
}
