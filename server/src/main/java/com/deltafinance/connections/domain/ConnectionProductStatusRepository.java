package com.deltafinance.connections.domain;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ConnectionProductStatusRepository
    extends JpaRepository<ConnectionProductStatus, UUID> {

  List<ConnectionProductStatus> findByUserIdAndConnectionIdIn(
      UUID userId, Collection<UUID> connectionIds);

  Optional<ConnectionProductStatus> findByUserIdAndConnectionIdAndProduct(
      UUID userId, UUID connectionId, ConnectionProduct product);

  void deleteByUserIdAndConnectionId(UUID userId, UUID connectionId);
}
