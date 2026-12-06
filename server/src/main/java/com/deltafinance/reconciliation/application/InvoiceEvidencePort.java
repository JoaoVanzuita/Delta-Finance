package com.deltafinance.reconciliation.application;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Evidências de fatura usadas pelo reconhecimento interno.
 *
 * <p>A porta mantém a direção {@code reconciliation → invoices} por meio da inversão de controle:
 * quem conhece ciclos, pagamentos e classificador é o módulo de faturas; a reconciliação só consome
 * fatos já decididos. Nenhum valor é criado, movido ou baixado por este contrato.
 */
public interface InvoiceEvidencePort {

  /** Créditos de cartão identificados como pagamento de fatura entre os lançamentos informados. */
  Set<UUID> cardPaymentTransactionIds(UUID userId, Collection<UUID> transactionIds);

  /**
   * Faturas fechadas (ou já pagas) cujo total exato pode comprovar o pagamento do débito.
   *
   * <p>A janela usa o vencimento como referência, inclusiva nos dois limites, e exige moeda
   * conhecida e idêntica.
   */
  List<InvoiceTarget> closedTargets(
      UUID userId, String currency, BigDecimal amount, LocalDate from, LocalDate to);

  /** Alvo ainda válido para revalidar uma decisão existente. */
  Optional<InvoiceTarget> target(UUID userId, UUID invoiceId);

  record InvoiceTarget(
      UUID invoiceId,
      UUID cardAccountId,
      LocalDate dueDate,
      String currency,
      BigDecimal total,
      boolean settled) {}
}
