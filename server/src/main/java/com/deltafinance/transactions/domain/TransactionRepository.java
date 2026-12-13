package com.deltafinance.transactions.domain;

import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TransactionRepository extends JpaRepository<Transaction, UUID> {

  Optional<Transaction> findByUserIdAndDedupKey(UUID userId, byte[] dedupKey);

  Optional<Transaction> findByIdAndUserId(UUID id, UUID userId);

  /** Serializa a substituição de tags e outras mutações concorrentes do lançamento. */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select t from Transaction t where t.id = :id and t.userId = :userId")
  Optional<Transaction> findByIdAndUserIdForUpdate(
      @Param("id") UUID id, @Param("userId") UUID userId);

  Optional<Transaction> findFirstByUserIdAndAccountIdAndFingerprint(
      UUID userId, UUID accountId, byte[] fingerprint);

  boolean existsByUserIdAndRelatedTransactionId(UUID userId, UUID relatedTransactionId);

  List<Transaction> findByUserIdAndAccountIdOrderByPostedOnDescIdDesc(UUID userId, UUID accountId);

  @Query(
      """
      select t from Transaction t
      where t.userId = :userId and t.accountId = :accountId
        and t.source = IMPORTED and t.type in (REFUND, CHARGEBACK)
        and t.relatedTransactionId is null and t.reconciliationState <> SOURCE_REMOVED
        and t.status <> SOURCE_REMOVED
      order by t.postedOn desc, t.id desc
      """)
  List<Transaction> findUnlinkedImportedRefunds(UUID userId, UUID accountId);

  List<Transaction> findByUserIdAndAccountIdAndPostedOn(
      UUID userId, UUID accountId, LocalDate postedOn);

  Optional<Transaction>
      findFirstByUserIdAndAccountIdAndStatusAndReconciliationStateNotOrderByPostedOnAsc(
          UUID userId, UUID accountId, TransactionStatus status, ReconciliationState state);

  long countByUserIdAndAccountIdAndInvoiceIdIsNullAndStatusIn(
      UUID userId, UUID accountId, Collection<TransactionStatus> statuses);

  long countByUserIdAndAccountIdAndStatus(UUID userId, UUID accountId, TransactionStatus status);

  List<Transaction> findByUserIdOrderByCreatedAtDesc(UUID userId);

  long countByUserId(UUID userId);

  List<Transaction> findByUserIdAndIdIn(UUID userId, Collection<UUID> ids);

  /**
   * Data pela qual o período da lista é recortado, em SQL: o vencimento da fatura quando há fatura,
   * senão a data do lançamento. Espera a tabela {@code transaction} com o alias {@code t}.
   */
  String SQL_LIST_DATE =
      "coalesce((select i.due_date from invoice i"
          + " where i.user_id = t.user_id and i.id = t.invoice_id), t.posted_on)";

  /** Vencimento das faturas citadas, para exibição na lista. */
  @Query(
      "select i.id as id, i.dueDate as dueDate from Invoice i"
          + " where i.userId = :userId and i.id in :ids")
  List<InvoiceDueDate> findInvoiceDueDates(
      @Param("userId") UUID userId, @Param("ids") Collection<UUID> ids);

  /** Data de recorte na lista de cada lançamento pedido. */
  @Query(
      """
      select t.id as id,
             coalesce(
               (select i.dueDate from Invoice i
                where i.userId = t.userId and i.id = t.invoiceId),
               t.postedOn) as date
      from Transaction t
      where t.userId = :userId and t.id in :ids
      """)
  List<ListDate> findListDates(@Param("userId") UUID userId, @Param("ids") Collection<UUID> ids);

  interface InvoiceDueDate {
    UUID getId();

    LocalDate getDueDate();
  }

  interface ListDate {
    UUID getId();

    LocalDate getDate();
  }

  @Query("select t.id from Transaction t where t.userId = :userId and t.status = :status")
  List<UUID> findIdsByStatus(
      @Param("userId") UUID userId, @Param("status") TransactionStatus status);

  @Query(
      """
      select t from Transaction t
      where t.userId = :userId
        and (:accountId is null or t.accountId = :accountId)
        and (:categoryId is null or t.categoryId = :categoryId)
        and (:uncategorized = false or t.categoryId is null)
        and ((:status is null and (:includeRemoved = true
              or t.status <> com.deltafinance.transactions.domain.TransactionStatus.SOURCE_REMOVED))
          or t.status = :status)
        and (:type is null or t.type = :type)
        and (:source is null or t.source = :source)
        and coalesce(
              (select i.dueDate from Invoice i
               where i.userId = t.userId and i.id = t.invoiceId),
              t.postedOn) between :from and :to
        and (:currency is null or t.currency = :currency)
        and (:excludedFromAnalysis is null or t.excludedFromAnalysis = :excludedFromAnalysis)
        and (:tagId is null or exists (
              select 1 from TransactionTag tt
              where tt.userId = t.userId and tt.id.transactionId = t.id
                and tt.id.tagId = :tagId))
      order by t.postedOn desc, t.id desc
      """)
  List<Transaction> findPage(
      @Param("userId") UUID userId,
      @Param("accountId") UUID accountId,
      @Param("categoryId") UUID categoryId,
      @Param("uncategorized") boolean uncategorized,
      @Param("status") TransactionStatus status,
      @Param("includeRemoved") boolean includeRemoved,
      @Param("type") TransactionType type,
      @Param("source") TransactionSource source,
      @Param("from") LocalDate from,
      @Param("to") LocalDate to,
      @Param("currency") String currency,
      @Param("excludedFromAnalysis") Boolean excludedFromAnalysis,
      @Param("tagId") UUID tagId,
      Pageable pageable);

  @Query(
      """
      select t from Transaction t
      where t.userId = :userId
        and (:accountId is null or t.accountId = :accountId)
        and (:categoryId is null or t.categoryId = :categoryId)
        and (:uncategorized = false or t.categoryId is null)
        and ((:status is null and (:includeRemoved = true
              or t.status <> com.deltafinance.transactions.domain.TransactionStatus.SOURCE_REMOVED))
          or t.status = :status)
        and (:type is null or t.type = :type)
        and (:source is null or t.source = :source)
        and coalesce(
              (select i.dueDate from Invoice i
               where i.userId = t.userId and i.id = t.invoiceId),
              t.postedOn) between :from and :to
        and (:currency is null or t.currency = :currency)
        and (:excludedFromAnalysis is null or t.excludedFromAnalysis = :excludedFromAnalysis)
        and (:tagId is null or exists (
              select 1 from TransactionTag tt
              where tt.userId = t.userId and tt.id.transactionId = t.id
                and tt.id.tagId = :tagId))
        and (
          t.postedOn < :cursorPostedOn
          or (t.postedOn = :cursorPostedOn and t.id < :cursorId)
        )
      order by t.postedOn desc, t.id desc
      """)
  List<Transaction> findPageAfter(
      @Param("userId") UUID userId,
      @Param("accountId") UUID accountId,
      @Param("categoryId") UUID categoryId,
      @Param("uncategorized") boolean uncategorized,
      @Param("status") TransactionStatus status,
      @Param("includeRemoved") boolean includeRemoved,
      @Param("type") TransactionType type,
      @Param("source") TransactionSource source,
      @Param("from") LocalDate from,
      @Param("to") LocalDate to,
      @Param("currency") String currency,
      @Param("excludedFromAnalysis") Boolean excludedFromAnalysis,
      @Param("cursorPostedOn") LocalDate cursorPostedOn,
      @Param("cursorId") UUID cursorId,
      @Param("tagId") UUID tagId,
      Pageable pageable);

  @Query(
      """
      select count(t) from Transaction t
      where t.userId = :userId
        and (:accountId is null or t.accountId = :accountId)
        and (:categoryId is null or t.categoryId = :categoryId)
        and (:uncategorized = false or t.categoryId is null)
        and ((:status is null and (:includeRemoved = true
              or t.status <> com.deltafinance.transactions.domain.TransactionStatus.SOURCE_REMOVED))
          or t.status = :status)
        and (:type is null or t.type = :type)
        and (:source is null or t.source = :source)
        and coalesce(
              (select i.dueDate from Invoice i
               where i.userId = t.userId and i.id = t.invoiceId),
              t.postedOn) between :from and :to
        and (:currency is null or t.currency = :currency)
        and (:excludedFromAnalysis is null or t.excludedFromAnalysis = :excludedFromAnalysis)
        and (:tagId is null or exists (
              select 1 from TransactionTag tt
              where tt.userId = t.userId and tt.id.transactionId = t.id
                and tt.id.tagId = :tagId))
      """)
  long countFiltered(
      @Param("userId") UUID userId,
      @Param("accountId") UUID accountId,
      @Param("categoryId") UUID categoryId,
      @Param("uncategorized") boolean uncategorized,
      @Param("status") TransactionStatus status,
      @Param("includeRemoved") boolean includeRemoved,
      @Param("type") TransactionType type,
      @Param("source") TransactionSource source,
      @Param("from") LocalDate from,
      @Param("to") LocalDate to,
      @Param("currency") String currency,
      @Param("excludedFromAnalysis") Boolean excludedFromAnalysis,
      @Param("tagId") UUID tagId);

  /**
   * Candidatos para relatórios: apenas metadados claros são filtrados no banco; valor, descrição e
   * faixa monetária são aplicados após a decifragem no módulo de relatórios.
   */
  @Query(
      """
      select t from Transaction t
      where t.userId = :userId
        and t.postedOn >= :from
        and t.postedOn < :toExclusive
        and (:accountId is null or t.accountId = :accountId)
        and (:categoryId is null or t.categoryId = :categoryId)
        and (:type is null or t.type = :type)
        and (:source is null or t.source = :source)
        and t.status in :statuses
        and (:tagId is null or exists (
              select 1 from TransactionTag tt
              where tt.userId = t.userId and tt.id.transactionId = t.id
                and tt.id.tagId = :tagId))
      order by t.postedOn asc, t.id asc
      """)
  List<Transaction> findForReporting(
      @Param("userId") UUID userId,
      @Param("from") LocalDate from,
      @Param("toExclusive") LocalDate toExclusive,
      @Param("accountId") UUID accountId,
      @Param("categoryId") UUID categoryId,
      @Param("type") TransactionType type,
      @Param("source") TransactionSource source,
      @Param("statuses") Collection<TransactionStatus> statuses,
      @Param("tagId") UUID tagId);

  /**
   * Candidatos da apuração mensal em uma única leitura (ADR-0016).
   *
   * <p>Reúne os lançamentos do período, as compras das faturas que vencem no período (em qualquer
   * data de lançamento) e as compras de cartão ainda sem fatura desde {@code cardFrom}. O mês de
   * cada candidato é decidido em memória pela data de análise.
   */
  @Query(
      """
      select t from Transaction t
      where t.userId = :userId
        and (
          (t.postedOn >= :from and t.postedOn < :toExclusive)
          or t.invoiceId in :invoiceIds
          or (t.invoiceId is null
              and t.accountId in :cardAccountIds
              and t.postedOn >= :cardFrom
              and t.postedOn < :toExclusive))
        and (:accountId is null or t.accountId = :accountId)
        and (:categoryId is null or t.categoryId = :categoryId)
        and (:type is null or t.type = :type)
        and (:source is null or t.source = :source)
        and t.status in :statuses
        and (:tagId is null or exists (
              select 1 from TransactionTag tt
              where tt.userId = t.userId and tt.id.transactionId = t.id
                and tt.id.tagId = :tagId))
      order by t.postedOn asc, t.id asc
      """)
  List<Transaction> findForAnalysis(
      @Param("userId") UUID userId,
      @Param("from") LocalDate from,
      @Param("toExclusive") LocalDate toExclusive,
      @Param("invoiceIds") Collection<UUID> invoiceIds,
      @Param("cardAccountIds") Collection<UUID> cardAccountIds,
      @Param("cardFrom") LocalDate cardFrom,
      @Param("accountId") UUID accountId,
      @Param("categoryId") UUID categoryId,
      @Param("type") TransactionType type,
      @Param("source") TransactionSource source,
      @Param("statuses") Collection<TransactionStatus> statuses,
      @Param("tagId") UUID tagId);

  /**
   * Estornos/chargebacks vinculados a uma transação, anteriores a uma data.
   *
   * <p>Usado para limitar a redução acumulada de despesas ao valor efetivo do original (FR-057).
   * Valores são cifrados, então a soma é feita após a decifragem no serviço.
   */
  @Query(
      """
      select t from Transaction t
      where t.userId = :userId
        and t.relatedTransactionId = :relatedId
        and t.type in (com.deltafinance.transactions.domain.TransactionType.REFUND,
                       com.deltafinance.transactions.domain.TransactionType.CHARGEBACK)
        and t.status in :statuses
        and t.postedOn < :toExclusive
      order by t.postedOn asc, t.id asc
      """)
  List<Transaction> findLinkedReductionsBefore(
      @Param("userId") UUID userId,
      @Param("relatedId") UUID relatedId,
      @Param("toExclusive") LocalDate toExclusive,
      @Param("statuses") Collection<TransactionStatus> statuses);
}
