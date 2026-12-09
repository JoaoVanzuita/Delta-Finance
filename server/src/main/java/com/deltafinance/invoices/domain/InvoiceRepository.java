package com.deltafinance.invoices.domain;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InvoiceRepository extends JpaRepository<Invoice, UUID> {

  Optional<Invoice> findByIdAndUserId(UUID id, UUID userId);

  Optional<Invoice> findByUserIdAndCardAccountIdAndCycleStart(
      UUID userId, UUID cardAccountId, LocalDate cycleStart);

  List<Invoice> findByUserIdAndCardAccountIdOrderByCycleStartDesc(UUID userId, UUID cardAccountId);

  List<Invoice> findByUserIdOrderByDueDateAsc(UUID userId);

  List<Invoice> findByUserIdAndCardAccountIdInOrderByDueDateAsc(
      UUID userId, Collection<UUID> cardAccountIds);

  List<Invoice> findByUserIdAndCardAccountIdOrderByDueDateAsc(UUID userId, UUID cardAccountId);

  /**
   * Faturas do cartão com exatamente este vencimento (uma só por vencimento no cartão importado).
   */
  List<Invoice> findByUserIdAndCardAccountIdAndDueDateOrderByCycleStartAscIdAsc(
      UUID userId, UUID cardAccountId, LocalDate dueDate);

  /** Faturas que vencem no intervalo {@code [from, toExclusive)} (ADR-0016). */
  List<Invoice> findByUserIdAndDueDateGreaterThanEqualAndDueDateLessThanOrderByDueDateAsc(
      UUID userId, LocalDate from, LocalDate toExclusive);

  /** Candidatas do cartão que vencem no intervalo, com ordenação estável do contrato mensal. */
  List<Invoice>
      findByUserIdAndCardAccountIdAndDueDateGreaterThanEqualAndDueDateLessThanOrderByDueDateAscCycleStartAscIdAsc(
          UUID userId, UUID cardAccountId, LocalDate from, LocalDate toExclusive);
}
