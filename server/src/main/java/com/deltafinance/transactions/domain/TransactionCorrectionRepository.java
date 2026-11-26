package com.deltafinance.transactions.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TransactionCorrectionRepository
    extends JpaRepository<TransactionCorrection, UUID> {

  List<TransactionCorrection> findByUserIdAndTransactionIdOrderByChangedAtAsc(
      UUID userId, UUID transactionId);

  @org.springframework.data.jpa.repository.Query(
      """
      select c from TransactionCorrection c
      where c.userId = :userId and c.transactionId = :transactionId and c.fieldName = 'category'
      order by c.changedAt desc, c.id desc
      """)
  List<TransactionCorrection> findCategoryHistory(
      @org.springframework.data.repository.query.Param("userId") UUID userId,
      @org.springframework.data.repository.query.Param("transactionId") UUID transactionId,
      org.springframework.data.domain.Pageable pageable);

  @org.springframework.data.jpa.repository.Query(
      """
      select c from TransactionCorrection c
      where c.userId = :userId and c.transactionId = :transactionId and c.fieldName = 'category'
        and (c.changedAt < :changedAt or (c.changedAt = :changedAt and c.id < :id))
      order by c.changedAt desc, c.id desc
      """)
  List<TransactionCorrection> findCategoryHistoryAfter(
      @org.springframework.data.repository.query.Param("userId") UUID userId,
      @org.springframework.data.repository.query.Param("transactionId") UUID transactionId,
      @org.springframework.data.repository.query.Param("changedAt") java.time.Instant changedAt,
      @org.springframework.data.repository.query.Param("id") UUID id,
      org.springframework.data.domain.Pageable pageable);
}
