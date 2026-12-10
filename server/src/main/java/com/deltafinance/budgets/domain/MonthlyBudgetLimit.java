package com.deltafinance.budgets.domain;

import com.deltafinance.shared.persistence.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;

/**
 * Limite mensal escolhido pelo titular.
 *
 * <p>Vale a partir de {@code effectiveFrom} até o próximo registro do mesmo alvo (ADR-0028). {@code
 * categoryId} nulo representa o limite geral do mês. O valor é cifrado pela aplicação com o UUID
 * estável no AAD; a entidade nunca guarda valor em claro.
 */
@Entity
@Table(name = "monthly_budget_limit")
public class MonthlyBudgetLimit extends BaseEntity {

  @Column(name = "user_id", nullable = false, updatable = false)
  private UUID userId;

  @Column(name = "month_start", nullable = false, updatable = false)
  private LocalDate monthStart;

  @Column(name = "effective_from", nullable = false, updatable = false)
  private LocalDate effectiveFrom;

  @Column(name = "category_id", updatable = false)
  private UUID categoryId;

  @Column(name = "currency", nullable = false, length = 3, updatable = false)
  private String currency;

  @Column(name = "limit_amount_enc", columnDefinition = "bytea")
  private byte[] limitAmountEnc;

  protected MonthlyBudgetLimit() {
    // Hibernate
  }

  public MonthlyBudgetLimit(
      UUID id,
      UUID userId,
      LocalDate monthStart,
      UUID categoryId,
      String currency,
      byte[] limitAmountEnc) {
    super(id);
    this.userId = Objects.requireNonNull(userId, "userId");
    this.monthStart = Objects.requireNonNull(monthStart, "monthStart");
    if (monthStart.getDayOfMonth() != 1) {
      throw new IllegalArgumentException("month_start deve ser o primeiro dia do mês");
    }
    this.effectiveFrom = monthStart;
    this.categoryId = categoryId;
    this.currency = Objects.requireNonNull(currency, "currency");
    this.limitAmountEnc = limitAmountEnc;
  }

  public UUID getUserId() {
    return userId;
  }

  public LocalDate getMonthStart() {
    return monthStart;
  }

  /** Primeiro mês em que o limite vale (vigência). */
  public LocalDate getEffectiveFrom() {
    return effectiveFrom;
  }

  /** Registro sem valor: remove o limite a partir de {@link #getEffectiveFrom()}. */
  public boolean isRemoval() {
    return limitAmountEnc == null;
  }

  public UUID getCategoryId() {
    return categoryId;
  }

  public String getCurrency() {
    return currency;
  }

  public byte[] getLimitAmountEnc() {
    return limitAmountEnc;
  }

  public void updateEncryptedAmount(byte[] limitAmountEnc) {
    this.limitAmountEnc = Objects.requireNonNull(limitAmountEnc, "limitAmountEnc");
  }

  /** Transforma o registro em remoção a partir da vigência. */
  public void markRemoval() {
    this.limitAmountEnc = null;
  }

  /** Versão lógica exposta na API: a criação nasce na versão 1. */
  public long logicalVersion() {
    return getVersion() + 1;
  }
}
