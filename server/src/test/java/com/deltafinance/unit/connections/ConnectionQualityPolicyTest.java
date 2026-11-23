package com.deltafinance.unit.connections;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.connections.application.ConnectionQualityPolicy;
import com.deltafinance.connections.application.ConnectionQualitySummary;
import com.deltafinance.connections.config.ConnectionQualityProperties;
import com.deltafinance.connections.domain.ConnectionProduct;
import com.deltafinance.connections.domain.ConnectionProductStatus;
import com.deltafinance.connections.domain.ConnectionStatus;
import com.deltafinance.connections.domain.PluggyConnection;
import com.deltafinance.connections.domain.ProductImportStatus;
import com.deltafinance.connections.domain.ProductOriginAvailability;
import com.deltafinance.connections.domain.SyncRunStatus;
import com.deltafinance.investments.application.InvestmentCoverageService.InvestmentCoverageView;
import com.deltafinance.investments.domain.ProviderInvestmentScope;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ConnectionQualityPolicyTest {

  private static final Instant NOW = Instant.parse("2026-11-22T12:00:00Z");
  private final ConnectionQualityPolicy policy =
      new ConnectionQualityPolicy(new ConnectionQualityProperties());

  @Test
  void conexaoNuncaVerificadaFicaDesconhecida() {
    PluggyConnection connection = activeConnection();
    ConnectionQualitySummary summary = policy.evaluate(connection, List.of(), null, false, NOW);

    assertThat(summary.state()).isEqualTo("UNKNOWN");
    assertThat(summary.reasonCode()).isEqualTo("NOT_YET_VERIFIED");
  }

  @Test
  void provedorRecenteComCoberturaCompletaFicaAtualizado() {
    PluggyConnection connection = syncedConnection(NOW.minusSeconds(3600));
    ConnectionQualitySummary summary =
        policy.evaluate(connection, completeRows(), investmentAvailable(), false, NOW);

    assertThat(summary.state()).isEqualTo("UPDATED");
    assertThat(summary.reasonCode()).isEqualTo("PROVIDER_SYNC_RECENT");
    assertThat(summary.coverageState()).isEqualTo("COMPLETE");
  }

  @Test
  void provedorForaDaCadenciaFicaPossivelmenteDesatualizado() {
    PluggyConnection connection = syncedConnection(NOW.minusSeconds(48 * 3600));
    ConnectionQualitySummary summary =
        policy.evaluate(connection, completeRows(), investmentAvailable(), false, NOW);

    assertThat(summary.state()).isEqualTo("POSSIBLY_OUTDATED");
  }

  @Test
  void timestampNoFuturoAlemDaToleranciaFicaDesconhecido() {
    PluggyConnection connection =
        syncedConnection(
            NOW.plus(ConnectionQualityPropertiesDefaults.FUTURE_TOLERANCE.plusSeconds(1)));
    ConnectionQualitySummary summary =
        policy.evaluate(connection, completeRows(), investmentAvailable(), false, NOW);

    assertThat(summary.state()).isEqualTo("UNKNOWN");
    assertThat(summary.reasonCode()).isEqualTo("PROVIDER_TIMESTAMP_IN_FUTURE");
  }

  @Test
  void timestampAusenteFicaDesconhecido() {
    PluggyConnection connection = syncedConnection(null);
    ConnectionQualitySummary summary =
        policy.evaluate(connection, completeRows(), investmentAvailable(), false, NOW);

    assertThat(summary.state()).isEqualTo("UNKNOWN");
    assertThat(summary.reasonCode()).isEqualTo("PROVIDER_TIMESTAMP_MISSING");
  }

  @Test
  void jobAtivoProduzImportacaoPendente() {
    PluggyConnection connection = syncedConnection(NOW);
    ConnectionQualitySummary summary =
        policy.evaluate(connection, completeRows(), investmentAvailable(), true, NOW);

    assertThat(summary.state()).isEqualTo("IMPORT_PENDING");
    assertThat(summary.action()).isEqualTo("WAIT_IMPORT");
  }

  @Test
  void produtoPendenteDeAutorizacaoExigeAcaoMesmoComConexaoSaudavel() {
    PluggyConnection connection = syncedConnection(NOW);
    List<ConnectionProductStatus> rows = completeRows();
    rows.get(1).applyOrigin(ProductOriginAvailability.PENDING_AUTHORIZATION, 1, 0, 1, 0, NOW, NOW);

    ConnectionQualitySummary summary =
        policy.evaluate(connection, rows, investmentAvailable(), false, NOW);

    assertThat(summary.state()).isEqualTo("ACTION_REQUIRED");
    assertThat(summary.reasonCode()).isEqualTo("COVERAGE_PENDING_AUTHORIZATION");
    assertThat(summary.action()).isEqualTo("AUTHORIZE_AT_BANK");
    assertThat(summary.actionRequired()).isTrue();
  }

  @Test
  void consentimentoExpiradoTemAcaoPropria() {
    PluggyConnection connection = syncedConnectionWithConsent(NOW, NOW.minusSeconds(1));
    ConnectionQualitySummary summary =
        policy.evaluate(connection, completeRows(), investmentAvailable(), false, NOW);

    assertThat(summary.state()).isEqualTo("ACTION_REQUIRED");
    assertThat(summary.reasonCode()).isEqualTo("CONSENT_EXPIRED");
    assertThat(summary.action()).isEqualTo("REAUTHORIZE_MEU_PLUGGY");
  }

  @Test
  void codigoConsentExpiredTemPrecedenciaSobreAutorizacaoGenerica() {
    PluggyConnection connection = syncedConnectionWithConsent(NOW, null);
    connection.recordError("CONSENT_EXPIRED", ConnectionStatus.AUTHORIZATION_EXPIRED);

    ConnectionQualitySummary summary =
        policy.evaluate(connection, completeRows(), investmentAvailable(), false, NOW);

    assertThat(summary.state()).isEqualTo("ACTION_REQUIRED");
    assertThat(summary.reasonCode()).isEqualTo("CONSENT_EXPIRED");
    assertThat(summary.action()).isEqualTo("REAUTHORIZE_MEU_PLUGGY");
  }

  @Test
  void erroTemporarioNaoPedeTrocaDeCredencial() {
    PluggyConnection connection = syncedConnection(NOW);
    connection.recordTransientError("RATE_LIMITED", NOW);

    ConnectionQualitySummary summary =
        policy.evaluate(connection, completeRows(), investmentAvailable(), false, NOW);

    assertThat(summary.state()).isEqualTo("TEMPORARY_ERROR");
    assertThat(summary.action()).isEqualTo("WAIT_AUTOMATIC_RETRY");
    assertThat(summary.actionRequired()).isFalse();
  }

  @Test
  void importacaoParcialFicaParcial() {
    PluggyConnection connection = syncedConnection(NOW);
    List<ConnectionProductStatus> rows = completeRows();
    rows.get(0).applyImport(ProductImportStatus.PARTIAL, "IMPORT_MISSING_FIELDS", NOW);

    ConnectionQualitySummary summary =
        policy.evaluate(connection, rows, investmentAvailable(), false, NOW);

    assertThat(summary.state()).isEqualTo("PARTIAL");
  }

  @Test
  void conclusaoVaziaProduzSemDados() {
    PluggyConnection connection = syncedConnection(NOW);
    connection.recordImportAttempt(NOW, SyncRunStatus.EMPTY, null);

    ConnectionQualitySummary summary =
        policy.evaluate(connection, completeRows(), investmentAvailable(), false, NOW);

    assertThat(summary.state()).isEqualTo("NO_DATA");
  }

  @Test
  void nextAutoSyncNuloNaoAlteraEstado() {
    PluggyConnection connection = connectionWithoutNextAutoSync();
    connection.recordSync(NOW, ConnectionStatus.SYNCED);
    connection.observeItem(NOW, NOW, false, NOW);

    ConnectionQualitySummary summary =
        policy.evaluate(connection, completeRows(), investmentAvailable(), false, NOW);

    assertThat(summary.nextAutoSyncAt()).isNull();
    assertThat(summary.state()).isEqualTo("UPDATED");
  }

  private static PluggyConnection activeConnection() {
    PluggyConnection connection = new PluggyConnection(UUID.randomUUID(), UUID.randomUUID());
    connection.activate(
        new byte[] {1}, new byte[] {2}, null, NOW.plusSeconds(3600), NOW.plusSeconds(3600));
    return connection;
  }

  private static PluggyConnection connectionWithoutNextAutoSync() {
    PluggyConnection connection = new PluggyConnection(UUID.randomUUID(), UUID.randomUUID());
    connection.activate(new byte[] {1}, new byte[] {2}, null, NOW.plusSeconds(3600), null);
    return connection;
  }

  private static PluggyConnection syncedConnection(Instant providerLastUpdatedAt) {
    PluggyConnection connection = activeConnection();
    connection.recordSync(NOW, ConnectionStatus.SYNCED);
    connection.observeItem(providerLastUpdatedAt, NOW, false, NOW);
    return connection;
  }

  private static PluggyConnection syncedConnectionWithConsent(
      Instant providerLastUpdatedAt, Instant consentExpiresAt) {
    PluggyConnection connection = activeConnection();
    connection.updateProviderMetadata(null, consentExpiresAt, NOW.plusSeconds(3600));
    connection.recordSync(NOW, ConnectionStatus.SYNCED);
    connection.observeItem(providerLastUpdatedAt, NOW, false, NOW);
    return connection;
  }

  private static List<ConnectionProductStatus> completeRows() {
    UUID userId = UUID.randomUUID();
    UUID connectionId = UUID.randomUUID();
    ConnectionProductStatus accounts = row(userId, connectionId, ConnectionProduct.ACCOUNTS);
    accounts.applyOrigin(ProductOriginAvailability.AVAILABLE, 2, 2, 0, 0, NOW, NOW);
    accounts.applyImport(ProductImportStatus.IMPORTED, null, NOW);
    ConnectionProductStatus cards = row(userId, connectionId, ConnectionProduct.CREDIT_CARDS);
    cards.applyOrigin(ProductOriginAvailability.AVAILABLE, 1, 1, 0, 0, NOW, NOW);
    cards.applyImport(ProductImportStatus.IMPORTED, null, NOW);
    ConnectionProductStatus transactions =
        row(userId, connectionId, ConnectionProduct.TRANSACTIONS);
    transactions.applyOrigin(ProductOriginAvailability.NOT_APPLICABLE, 0, 0, 0, 0, null, NOW);
    transactions.applyImport(ProductImportStatus.IMPORTED, null, NOW);
    return new java.util.ArrayList<>(List.of(accounts, cards, transactions));
  }

  private static ConnectionProductStatus row(
      UUID userId, UUID connectionId, ConnectionProduct product) {
    return new ConnectionProductStatus(userId, connectionId, product);
  }

  private static InvestmentCoverageView investmentAvailable() {
    return new InvestmentCoverageView(
        UUID.randomUUID(), ProviderInvestmentScope.AVAILABLE, 1, 1, 0, 0, NOW, NOW, null);
  }

  private static final class ConnectionQualityPropertiesDefaults {
    static final java.time.Duration FUTURE_TOLERANCE = java.time.Duration.ofHours(2);
  }
}
