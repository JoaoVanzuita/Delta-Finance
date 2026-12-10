package com.deltafinance.accounts.domain;

import com.deltafinance.shared.persistence.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.util.Objects;
import java.util.UUID;

/** Perfil de cartão: ciclo, limite e crédito acumulado. */
@Entity
@Table(name = "card_profile")
public class CardProfile extends BaseEntity {

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Column(name = "account_id", nullable = false)
  private UUID accountId;

  @Column(name = "closing_day")
  private Integer closingDay;

  @Column(name = "due_day")
  private Integer dueDay;

  @Enumerated(EnumType.STRING)
  @Column(name = "last4_source", nullable = false, length = 16)
  private CardProfileSource last4Source = CardProfileSource.PROVIDER;

  @Column(name = "closing_shifts_to_business_day", nullable = false)
  private boolean closingShiftsToBusinessDay;

  @Column(name = "credit_limit_enc", columnDefinition = "bytea")
  private byte[] creditLimitEnc;

  @Enumerated(EnumType.STRING)
  @Column(name = "credit_limit_source", length = 16)
  private CardProfileSource creditLimitSource;

  @Column(name = "credit_balance_enc", columnDefinition = "bytea")
  private byte[] creditBalanceEnc;

  @Column(name = "brand", length = 32)
  private String brand;

  @Column(name = "level", length = 32)
  private String level;

  @Column(name = "last4_enc", columnDefinition = "bytea")
  private byte[] last4Enc;

  @Column(name = "available_credit_limit_enc", columnDefinition = "bytea")
  private byte[] availableCreditLimitEnc;

  @Enumerated(EnumType.STRING)
  @Column(name = "source", nullable = false, length = 16)
  private CardProfileSource source;

  protected CardProfile() {
    // Hibernate
  }

  public CardProfile(
      UUID userId, UUID accountId, Integer closingDay, Integer dueDay, CardProfileSource source) {
    this.userId = Objects.requireNonNull(userId, "userId");
    this.accountId = Objects.requireNonNull(accountId, "accountId");
    this.closingDay = optionalDay(closingDay);
    this.dueDay = optionalDay(dueDay);
    this.source = Objects.requireNonNull(source, "source");
  }

  public UUID getUserId() {
    return userId;
  }

  public UUID getAccountId() {
    return accountId;
  }

  public Integer getClosingDay() {
    return closingDay;
  }

  public Integer getDueDay() {
    return dueDay;
  }

  /** Sem os dois dias, o cartão pode ter limites e bandeira, mas não possui ciclo nem faturas. */
  public boolean isClosingShiftsToBusinessDay() {
    return closingShiftsToBusinessDay;
  }

  public void enableBusinessDayClosing() {
    this.closingShiftsToBusinessDay = true;
  }

  public boolean hasCycle() {
    return closingDay != null && dueDay != null;
  }

  public byte[] getCreditLimitEnc() {
    return creditLimitEnc;
  }

  public CardProfileSource getCreditLimitSource() {
    return creditLimitSource;
  }

  public byte[] getCreditBalanceEnc() {
    return creditBalanceEnc;
  }

  public String getBrand() {
    return brand;
  }

  public String getLevel() {
    return level;
  }

  public byte[] getLast4Enc() {
    return last4Enc;
  }

  public byte[] getAvailableCreditLimitEnc() {
    return availableCreditLimitEnc;
  }

  public CardProfileSource getSource() {
    return source;
  }

  /** Aplica o ciclo sugerido pelo provedor sem marcar configuração manual. */
  public void applyProviderCycle(int closingDay, int dueDay) {
    this.closingDay = validDay(closingDay);
    this.dueDay = validDay(dueDay);
    this.source = CardProfileSource.PROVIDER;
  }

  public void updateCycle(int closingDay, int dueDay) {
    this.closingDay = validDay(closingDay);
    this.dueDay = validDay(dueDay);
    this.source = CardProfileSource.USER;
  }

  /** Atualiza o limite registrando a proveniência; nulo mantém a origem desconhecida. */
  public void updateCreditLimit(byte[] creditLimitEnc, CardProfileSource creditLimitSource) {
    this.creditLimitEnc = creditLimitEnc;
    this.creditLimitSource = creditLimitSource;
  }

  public void updateCreditBalance(byte[] creditBalanceEnc) {
    this.creditBalanceEnc = creditBalanceEnc;
  }

  /** Final informado pelo titular; a importação não o sobrescreve. */
  public void updateLast4(byte[] last4Enc) {
    this.last4Enc = last4Enc;
    this.last4Source = CardProfileSource.USER;
  }

  /** Atualiza apenas os metadados informados; valores nulos preservam o dado anterior. */
  public void updateProviderMetadata(
      String brand, String level, byte[] last4Enc, byte[] availableCreditLimitEnc) {
    if (brand != null) {
      this.brand = brand;
    }
    if (level != null) {
      this.level = level;
    }
    if (last4Enc != null && last4Source != CardProfileSource.USER) {
      this.last4Enc = last4Enc;
    }
    if (availableCreditLimitEnc != null) {
      this.availableCreditLimitEnc = availableCreditLimitEnc;
    }
  }

  private static int validDay(int day) {
    if (day < 1 || day > 31) {
      throw new IllegalArgumentException("Dia do cartão deve estar entre 1 e 31");
    }
    return day;
  }

  private static Integer optionalDay(Integer day) {
    return day == null ? null : validDay(day);
  }
}
