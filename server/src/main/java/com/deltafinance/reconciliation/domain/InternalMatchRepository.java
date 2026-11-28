package com.deltafinance.reconciliation.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InternalMatchRepository extends JpaRepository<InternalMatch, UUID> {

  Optional<InternalMatch> findByIdAndUserId(UUID id, UUID userId);

  List<InternalMatch> findByUserIdOrderByCreatedAtDesc(UUID userId);

  List<InternalMatch> findByUserIdAndStatusOrderByScoreDescCreatedAtAsc(
      UUID userId, InternalMatchStatus status);

  long countByUserIdAndStatus(UUID userId, InternalMatchStatus status);

  boolean existsByUserIdAndKindAndDebitTransactionIdAndCreditTransactionId(
      UUID userId, InternalMatchKind kind, UUID debitTransactionId, UUID creditTransactionId);

  /** Pares confirmados que usam qualquer uma das pernas informadas. */
  @Query(
      """
      select count(m) from InternalMatch m
       where m.userId = :userId and m.status = :status
         and (m.debitTransactionId in :transactionIds or m.creditTransactionId in :transactionIds)
      """)
  long countByUserIdAndStatusAndLegIn(
      @Param("userId") UUID userId,
      @Param("status") InternalMatchStatus status,
      @Param("transactionIds") List<UUID> transactionIds);

  /** Pares confirmados que usam qualquer uma das pernas informadas, para leitura em lote. */
  @Query(
      """
      select m from InternalMatch m
       where m.userId = :userId and m.status = :status
         and (m.debitTransactionId in :transactionIds or m.creditTransactionId in :transactionIds)
      """)
  List<InternalMatch> findByUserIdAndStatusAndLegIn(
      @Param("userId") UUID userId,
      @Param("status") InternalMatchStatus status,
      @Param("transactionIds") List<UUID> transactionIds);
}
