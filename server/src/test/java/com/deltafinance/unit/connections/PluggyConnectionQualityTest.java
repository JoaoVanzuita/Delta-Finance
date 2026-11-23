package com.deltafinance.unit.connections;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.connections.domain.ConnectionStatus;
import com.deltafinance.connections.domain.PluggyConnection;
import com.deltafinance.connections.domain.SyncRunStatus;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class PluggyConnectionQualityTest {

  private static final Instant NOW = Instant.parse("2026-11-22T12:00:00Z");

  @Test
  void observacaoPersisteNulosEResourceCollectedAt() {
    PluggyConnection connection = connection();

    connection.observeItem(null, NOW, false, NOW);

    assertThat(connection.getProviderLastUpdatedAt()).isNull();
    assertThat(connection.getProviderResourcesCollectedAt()).isEqualTo(NOW);
    assertThat(connection.getHasResourcesPendingAuthorization()).isFalse();
    assertThat(connection.getMetadataCheckedAt()).isEqualTo(NOW);
  }

  @Test
  void respostaIncompletaPreservaMetadadosConhecidos() {
    PluggyConnection connection = connection();
    byte[] institution = new byte[] {1};
    connection.updateProviderMetadata(institution, NOW.plusSeconds(3600), NOW.plusSeconds(7200));

    connection.updateProviderMetadata(null, null, null);

    assertThat(connection.getInstitutionNameEnc()).isEqualTo(institution);
    assertThat(connection.getConsentExpiresAt()).isEqualTo(NOW.plusSeconds(3600));
    assertThat(connection.getNextAutoSyncAt()).isEqualTo(NOW.plusSeconds(7200));
  }

  @Test
  void nullExplicitoLimpaProximoAutoSync() {
    PluggyConnection connection = connection();
    connection.updateProviderMetadata(null, NOW.plusSeconds(3600), NOW.plusSeconds(7200));

    connection.updateProviderMetadata(null, NOW.plusSeconds(3600), true, null, true);

    assertThat(connection.getConsentExpiresAt()).isEqualTo(NOW.plusSeconds(3600));
    assertThat(connection.getNextAutoSyncAt()).isNull();
  }

  @Test
  void campoAusentePreservaProximoAutoSyncConhecido() {
    PluggyConnection connection = connection();
    connection.updateProviderMetadata(null, NOW.plusSeconds(3600), NOW.plusSeconds(7200));

    connection.updateProviderMetadata(null, null, false, null, false);

    assertThat(connection.getConsentExpiresAt()).isEqualTo(NOW.plusSeconds(3600));
    assertThat(connection.getNextAutoSyncAt()).isEqualTo(NOW.plusSeconds(7200));
  }

  @Test
  void falhaAvancaTentativaSemAvancarConclusao() {
    PluggyConnection connection = connection();
    connection.recordImportAttempt(NOW, SyncRunStatus.SUCCESS, null);

    connection.recordImportAttempt(NOW.plusSeconds(60), SyncRunStatus.TIMEOUT, "TIMEOUT");

    assertThat(connection.getLastImportAttemptStatus()).isEqualTo("TIMEOUT");
    assertThat(connection.getLastImportErrorCode()).isEqualTo("TIMEOUT");
    assertThat(connection.getLastImportCompletedAt()).isEqualTo(NOW);
    assertThat(connection.getLastImportCompletedStatus()).isEqualTo("SUCCESS");
  }

  @Test
  void trocaDeItemLimpaFatosDoConsentimentoAnterior() {
    PluggyConnection connection = connection();
    connection.observeItem(NOW, NOW, true, NOW);
    connection.recordCoverageCheck(NOW, null);
    connection.updateProviderMetadata(new byte[] {1}, NOW.plusSeconds(3600), NOW.plusSeconds(7200));

    connection.clearProviderFactsForItemChange();

    assertThat(connection.getProviderLastUpdatedAt()).isNull();
    assertThat(connection.getProviderResourcesCollectedAt()).isNull();
    assertThat(connection.getHasResourcesPendingAuthorization()).isNull();
    assertThat(connection.getResourcesCheckedAt()).isNull();
    assertThat(connection.getConsentExpiresAt()).isNull();
    assertThat(connection.getNextAutoSyncAt()).isNull();
    assertThat(connection.getInstitutionNameEnc()).isNull();
  }

  private static PluggyConnection connection() {
    PluggyConnection connection = new PluggyConnection(UUID.randomUUID(), UUID.randomUUID());
    connection.activate(new byte[] {1}, new byte[] {2}, null, null, null);
    connection.recordSync(NOW, ConnectionStatus.SYNCED);
    return connection;
  }
}
