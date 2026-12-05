package com.deltafinance.invoices.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProviderBillRepository extends JpaRepository<ProviderBill, UUID> {

  Optional<ProviderBill> findByIdAndUserId(UUID id, UUID userId);

  Optional<ProviderBill> findByUserIdAndCardAccountIdAndExternalBillIdHash(
      UUID userId, UUID cardAccountId, byte[] externalBillIdHash);

  List<ProviderBill> findByUserIdAndCardAccountIdOrderByDueDateDesc(
      UUID userId, UUID cardAccountId);

  /** Cartões com Bill oficial vencendo no intervalo {@code [from, toExclusive)} (ADR-0016). */
  @org.springframework.data.jpa.repository.Query(
      """
      select distinct b.cardAccountId from ProviderBill b
      where b.userId = :userId
        and b.dueDate >= :from
        and b.dueDate < :toExclusive
      """)
  List<UUID> findCardsWithBillDueBetween(
      @org.springframework.data.repository.query.Param("userId") UUID userId,
      @org.springframework.data.repository.query.Param("from") java.time.LocalDate from,
      @org.springframework.data.repository.query.Param("toExclusive")
          java.time.LocalDate toExclusive);
}
