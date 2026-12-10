package com.deltafinance.connections.domain;

import com.deltafinance.accounts.domain.ReservedBalanceTreatment;
import com.deltafinance.shared.persistence.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * Conexão (item) de uma integração.
 *
 * <p>O {@code id} local é estável: mudanças de itemId atualizam apenas os campos externos, mantendo
 * contas, transações e histórico vinculados a este registro.
 */
@Entity
@Table(name = "pluggy_connection")
public class PluggyConnection extends BaseEntity {

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Column(name = "integration_id", nullable = false)
  private UUID integrationId;

  @Column(name = "external_item_id_enc", columnDefinition = "bytea")
  private byte[] externalItemIdEnc;

  @Column(name = "external_item_id_hash", columnDefinition = "bytea")
  private byte[] externalItemIdHash;

  @Column(name = "institution_name_enc", columnDefinition = "bytea")
  private byte[] institutionNameEnc;

  @Column(name = "display_name_enc", columnDefinition = "bytea")
  private byte[] displayNameEnc;

  @Enumerated(EnumType.STRING)
  @Column(name = "reserved_balance_treatment", nullable = false, length = 32)
  private ReservedBalanceTreatment reservedBalanceTreatment =
      ReservedBalanceTreatment.SEPARATE_ASSET;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false, length = 32)
  private ConnectionStatus status;

  @Column(name = "consent_expires_at")
  private Instant consentExpiresAt;

  @Column(name = "next_auto_sync_at")
  private Instant nextAutoSyncAt;

  @Column(name = "last_sync_at")
  private Instant lastSyncAt;

  @Column(name = "provider_last_updated_at")
  private Instant providerLastUpdatedAt;

  @Column(name = "metadata_checked_at")
  private Instant metadataCheckedAt;

  @Column(name = "provider_resources_collected_at")
  private Instant providerResourcesCollectedAt;

  @Column(name = "resources_checked_at")
  private Instant resourcesCheckedAt;

  @Column(name = "resources_check_error_code", length = 64)
  private String resourcesCheckErrorCode;

  @Column(name = "has_resources_pending_authorization")
  private Boolean hasResourcesPendingAuthorization;

  @Column(name = "last_import_attempt_at")
  private Instant lastImportAttemptAt;

  @Column(name = "last_import_attempt_status", length = 16)
  private String lastImportAttemptStatus;

  @Column(name = "last_import_error_code", length = 64)
  private String lastImportErrorCode;

  @Column(name = "last_import_completed_at")
  private Instant lastImportCompletedAt;

  @Column(name = "last_import_completed_status", length = 16)
  private String lastImportCompletedStatus;

  @Column(name = "last_error_code", length = 64)
  private String lastErrorCode;

  @Column(name = "consecutive_failures", nullable = false)
  private int consecutiveFailures;

  protected PluggyConnection() {
    // Hibernate
  }

  public PluggyConnection(UUID userId, UUID integrationId) {
    this.userId = Objects.requireNonNull(userId, "userId");
    this.integrationId = Objects.requireNonNull(integrationId, "integrationId");
    this.status = ConnectionStatus.INCOMPLETE;
  }

  public UUID getUserId() {
    return userId;
  }

  public UUID getIntegrationId() {
    return integrationId;
  }

  public byte[] getExternalItemIdEnc() {
    return externalItemIdEnc;
  }

  public byte[] getExternalItemIdHash() {
    return externalItemIdHash;
  }

  public byte[] getInstitutionNameEnc() {
    return institutionNameEnc;
  }

  public byte[] getDisplayNameEnc() {
    return displayNameEnc;
  }

  public boolean hasCustomDisplayName() {
    return displayNameEnc != null;
  }

  public ReservedBalanceTreatment getReservedBalanceTreatment() {
    return reservedBalanceTreatment;
  }

  public void updateReservedBalanceTreatment(ReservedBalanceTreatment treatment) {
    this.reservedBalanceTreatment = Objects.requireNonNull(treatment, "treatment");
  }

  /** Define o nome de exibição local sem alterar o nome original do item. */
  public void renameDisplayName(byte[] displayNameEnc) {
    this.displayNameEnc = Objects.requireNonNull(displayNameEnc, "displayNameEnc");
  }

  /** Remove o nome personalizado e volta a exibir o nome original do item. */
  public void clearDisplayName() {
    this.displayNameEnc = null;
  }

  public ConnectionStatus getStatus() {
    return status;
  }

  public Instant getConsentExpiresAt() {
    return consentExpiresAt;
  }

  public Instant getNextAutoSyncAt() {
    return nextAutoSyncAt;
  }

  public Instant getLastSyncAt() {
    return lastSyncAt;
  }

  public Instant getProviderLastUpdatedAt() {
    return providerLastUpdatedAt;
  }

  public Instant getMetadataCheckedAt() {
    return metadataCheckedAt;
  }

  public Instant getProviderResourcesCollectedAt() {
    return providerResourcesCollectedAt;
  }

  public Instant getResourcesCheckedAt() {
    return resourcesCheckedAt;
  }

  public String getResourcesCheckErrorCode() {
    return resourcesCheckErrorCode;
  }

  public Boolean getHasResourcesPendingAuthorization() {
    return hasResourcesPendingAuthorization;
  }

  public Instant getLastImportAttemptAt() {
    return lastImportAttemptAt;
  }

  public String getLastImportAttemptStatus() {
    return lastImportAttemptStatus;
  }

  public String getLastImportErrorCode() {
    return lastImportErrorCode;
  }

  public Instant getLastImportCompletedAt() {
    return lastImportCompletedAt;
  }

  public String getLastImportCompletedStatus() {
    return lastImportCompletedStatus;
  }

  public String getLastErrorCode() {
    return lastErrorCode;
  }

  public int getConsecutiveFailures() {
    return consecutiveFailures;
  }

  public boolean hasExternalItemId() {
    return externalItemIdEnc != null && externalItemIdHash != null;
  }

  public void activate(
      byte[] itemIdEnc,
      byte[] itemIdHash,
      byte[] institutionNameEnc,
      Instant consentExpiresAt,
      Instant nextAutoSyncAt) {
    this.externalItemIdEnc = Objects.requireNonNull(itemIdEnc, "itemIdEnc");
    this.externalItemIdHash = Objects.requireNonNull(itemIdHash, "itemIdHash");
    this.institutionNameEnc = institutionNameEnc;
    this.consentExpiresAt = consentExpiresAt;
    this.nextAutoSyncAt = nextAutoSyncAt;
    this.lastErrorCode = null;
    this.consecutiveFailures = 0;
    this.status = ConnectionStatus.ACTIVE;
  }

  public void updateItemId(byte[] itemIdEnc, byte[] itemIdHash, byte[] institutionNameEnc) {
    this.externalItemIdEnc = Objects.requireNonNull(itemIdEnc, "itemIdEnc");
    this.externalItemIdHash = Objects.requireNonNull(itemIdHash, "itemIdHash");
    this.institutionNameEnc = institutionNameEnc;
    this.lastErrorCode = null;
    this.status = ConnectionStatus.ACTIVE;
  }

  public void recordSync(Instant at, ConnectionStatus newStatus) {
    this.lastSyncAt = Objects.requireNonNull(at, "at");
    this.status = Objects.requireNonNull(newStatus, "newStatus");
    if (newStatus == ConnectionStatus.SYNCED || newStatus == ConnectionStatus.ACTIVE) {
      this.consecutiveFailures = 0;
      this.lastErrorCode = null;
    }
  }

  /** Sinaliza início de leitura sem alterar a data da última sincronização bem-sucedida. */
  public void markSyncing() {
    if (this.status != ConnectionStatus.AUTHORIZATION_EXPIRED
        && this.status != ConnectionStatus.ACTION_REQUIRED
        && this.status != ConnectionStatus.CREDENTIAL_FAILURE) {
      this.status = ConnectionStatus.SYNCING;
    }
  }

  /** Libera um estado {@code SYNCING} interrompido, preservando o último estado conhecido. */
  public void releaseSync() {
    if (this.status == ConnectionStatus.SYNCING) {
      this.status = this.lastSyncAt == null ? ConnectionStatus.ACTIVE : ConnectionStatus.SYNCED;
    }
  }

  /** Atualiza metadados fornecidos pelo item durante uma leitura bem-sucedida. */
  public void updateProviderMetadata(
      byte[] institutionNameEnc, Instant consentExpiresAt, Instant nextAutoSyncAt) {
    updateProviderMetadata(
        institutionNameEnc,
        consentExpiresAt,
        consentExpiresAt != null,
        nextAutoSyncAt,
        nextAutoSyncAt != null);
  }

  /**
   * Atualiza metadados distinguindo campo ausente de campo presente com valor nulo.
   *
   * <p>{@code null} explícito limpa o valor anterior; campo ausente preserva o valor conhecido.
   */
  public void updateProviderMetadata(
      byte[] institutionNameEnc,
      Instant consentExpiresAt,
      boolean consentExpiresAtPresent,
      Instant nextAutoSyncAt,
      boolean nextAutoSyncAtPresent) {
    if (institutionNameEnc != null) {
      this.institutionNameEnc = institutionNameEnc;
    }
    if (consentExpiresAtPresent) {
      this.consentExpiresAt = consentExpiresAt;
    }
    if (nextAutoSyncAtPresent) {
      this.nextAutoSyncAt = nextAutoSyncAt;
    }
  }

  /** Registra uma leitura bem-sucedida dos metadados do Item, inclusive com timestamp nulo. */
  public void observeItem(
      Instant providerLastUpdatedAt,
      Instant providerResourcesCollectedAt,
      Boolean hasResourcesPendingAuthorization,
      Instant metadataCheckedAt) {
    this.providerLastUpdatedAt = providerLastUpdatedAt;
    this.providerResourcesCollectedAt = providerResourcesCollectedAt;
    this.hasResourcesPendingAuthorization = hasResourcesPendingAuthorization;
    this.metadataCheckedAt = Objects.requireNonNull(metadataCheckedAt, "metadataCheckedAt");
  }

  /** Registra a tentativa de leitura da lista de recursos; erro nulo indica sucesso. */
  public void recordCoverageCheck(Instant checkedAt, String errorCode) {
    this.resourcesCheckedAt = Objects.requireNonNull(checkedAt, "checkedAt");
    this.resourcesCheckErrorCode = errorCode;
  }

  /**
   * Registra a tentativa/conclusão da importação.
   *
   * <p>Falhas avançam apenas a tentativa. {@code lastImportCompletedAt} só avança em sucesso, vazio
   * ou parcial.
   */
  public void recordImportAttempt(Instant finishedAt, SyncRunStatus status, String errorCode) {
    Objects.requireNonNull(finishedAt, "finishedAt");
    Objects.requireNonNull(status, "status");
    this.lastImportAttemptAt = finishedAt;
    this.lastImportAttemptStatus = status.name();
    this.lastImportErrorCode = errorCode;
    if (status == SyncRunStatus.SUCCESS
        || status == SyncRunStatus.EMPTY
        || status == SyncRunStatus.PARTIAL) {
      this.lastImportCompletedAt = finishedAt;
      this.lastImportCompletedStatus = status.name();
    }
  }

  /**
   * Limpa fatos do consentimento anterior na troca de itemId, preservando o histórico financeiro.
   */
  public void clearProviderFactsForItemChange() {
    this.providerLastUpdatedAt = null;
    this.metadataCheckedAt = null;
    this.providerResourcesCollectedAt = null;
    this.resourcesCheckedAt = null;
    this.resourcesCheckErrorCode = null;
    this.hasResourcesPendingAuthorization = null;
    this.consentExpiresAt = null;
    this.nextAutoSyncAt = null;
    this.institutionNameEnc = null;
  }

  public void recordError(String errorCode, ConnectionStatus newStatus) {
    this.lastErrorCode = errorCode;
    this.status = newStatus;
    this.consecutiveFailures++;
  }

  /** Registra falha temporária sem rebaixar o último estado conhecido. */
  public void recordTransientError(String errorCode, Instant at) {
    this.lastErrorCode = errorCode;
    this.consecutiveFailures++;
  }

  /** Restaura o último estado conhecido após falha temporária. */
  public void restoreStatus(ConnectionStatus previousStatus) {
    if (previousStatus != null) {
      this.status = previousStatus;
    }
  }

  /** Reativa a conexão depois que credenciais válidas foram salvas. */
  public void reactivateAfterCredentials() {
    this.status = ConnectionStatus.ACTIVE;
    this.lastErrorCode = null;
    this.consecutiveFailures = 0;
  }

  /** Remove a credencial de acesso (itemId) sem apagar o histórico local. */
  public void markUnavailable() {
    this.status = ConnectionStatus.ITEM_UNAVAILABLE;
    this.externalItemIdEnc = null;
    this.externalItemIdHash = null;
    this.lastErrorCode = null;
  }
}
