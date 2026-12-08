package com.deltafinance.investments.domain;

import com.deltafinance.shared.persistence.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.Objects;
import java.util.UUID;

/**
 * Referência pessoal de comparação do rendimento: um rótulo livre e uma taxa mensal em pontos
 * percentuais. Ambos são cifrados em repouso com o ID da linha no AAD. Há no máximo uma linha por
 * titular.
 */
@Entity
@Table(name = "investment_preference")
public class InvestmentPreference extends BaseEntity {

  @Column(name = "user_id", nullable = false, updatable = false)
  private UUID userId;

  @Column(name = "reference_label_enc", nullable = false, columnDefinition = "bytea")
  private byte[] referenceLabelEnc;

  @Column(name = "reference_monthly_rate_enc", nullable = false, columnDefinition = "bytea")
  private byte[] referenceMonthlyRateEnc;

  protected InvestmentPreference() {
    // Hibernate
  }

  public InvestmentPreference(UUID id, UUID userId) {
    super(id);
    this.userId = Objects.requireNonNull(userId, "userId");
  }

  public void apply(byte[] referenceLabelEnc, byte[] referenceMonthlyRateEnc) {
    this.referenceLabelEnc = Objects.requireNonNull(referenceLabelEnc, "referenceLabelEnc");
    this.referenceMonthlyRateEnc =
        Objects.requireNonNull(referenceMonthlyRateEnc, "referenceMonthlyRateEnc");
  }

  public UUID getUserId() {
    return userId;
  }

  public byte[] getReferenceLabelEnc() {
    return referenceLabelEnc;
  }

  public byte[] getReferenceMonthlyRateEnc() {
    return referenceMonthlyRateEnc;
  }
}
