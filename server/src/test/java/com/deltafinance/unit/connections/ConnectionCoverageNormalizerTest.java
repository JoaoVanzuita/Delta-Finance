package com.deltafinance.unit.connections;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.connections.application.ConnectionCoverageNormalizer;
import com.deltafinance.connections.application.ResourceCoverageSnapshot;
import com.deltafinance.connections.domain.ProductOriginAvailability;
import com.deltafinance.integrations.infrastructure.PluggyModels;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;

class ConnectionCoverageNormalizerTest {

  private final ConnectionCoverageNormalizer normalizer = new ConnectionCoverageNormalizer();
  private final Instant collectedAt = Instant.parse("2026-11-22T10:00:00Z");

  @Test
  void listaCompletaVaziaComResourcesCollectedAtEhNaoCompartilhado() {
    ResourceCoverageSnapshot snapshot =
        normalizer.normalize(new PluggyModels.PluggyItemResourcePage(List.of(), true), collectedAt);

    assertThat(snapshot.accounts().availability()).isEqualTo(ProductOriginAvailability.NOT_SHARED);
    assertThat(snapshot.creditCards().availability())
        .isEqualTo(ProductOriginAvailability.NOT_SHARED);
    assertThat(snapshot.transactions().availability())
        .isEqualTo(ProductOriginAvailability.NOT_APPLICABLE);
  }

  @Test
  void listaVaziaSemResourcesCollectedAtEhDesconhecida() {
    ResourceCoverageSnapshot snapshot =
        normalizer.normalize(new PluggyModels.PluggyItemResourcePage(List.of(), true), null);

    assertThat(snapshot.accounts().availability()).isEqualTo(ProductOriginAvailability.UNKNOWN);
    assertThat(snapshot.creditCards().availability()).isEqualTo(ProductOriginAvailability.UNKNOWN);
  }

  @Test
  void paginaTruncadaNaoEhConclusiva() {
    ResourceCoverageSnapshot snapshot =
        normalizer.normalize(
            new PluggyModels.PluggyItemResourcePage(List.of(), false), collectedAt);

    assertThat(snapshot.accounts().availability()).isEqualTo(ProductOriginAvailability.UNKNOWN);
    assertThat(snapshot.creditCards().availability()).isEqualTo(ProductOriginAvailability.UNKNOWN);
    assertThat(snapshot.complete()).isFalse();
  }

  @Test
  void estadosMistosProduzemCoberturaParcial() {
    ResourceCoverageSnapshot snapshot =
        normalizer.normalize(
            new PluggyModels.PluggyItemResourcePage(
                List.of(
                    resource("ACCOUNT", "AVAILABLE"),
                    resource("ACCOUNT", "PENDING_AUTHORISATION"),
                    resource("CREDIT_CARD_ACCOUNT", "UNAVAILABLE")),
                true),
            collectedAt);

    assertThat(snapshot.accounts().availability()).isEqualTo(ProductOriginAvailability.PARTIAL);
    assertThat(snapshot.accounts().total()).isEqualTo(2);
    assertThat(snapshot.accounts().available()).isEqualTo(1);
    assertThat(snapshot.accounts().pending()).isEqualTo(1);
    assertThat(snapshot.creditCards().availability())
        .isEqualTo(ProductOriginAvailability.UNAVAILABLE);
  }

  @Test
  void produtoPendenteTemPrecedenciaSobreDisponivelAusente() {
    ResourceCoverageSnapshot snapshot =
        normalizer.normalize(
            new PluggyModels.PluggyItemResourcePage(
                List.of(resource("CREDIT_CARD_ACCOUNT", "PENDING_AUTHORIZATION")), true),
            collectedAt);

    assertThat(snapshot.creditCards().availability())
        .isEqualTo(ProductOriginAvailability.PENDING_AUTHORIZATION);
    assertThat(snapshot.accounts().availability()).isEqualTo(ProductOriginAvailability.NOT_SHARED);
  }

  @Test
  void tipoDesconhecidoNaoViraProduto() {
    ResourceCoverageSnapshot snapshot =
        normalizer.normalize(
            new PluggyModels.PluggyItemResourcePage(
                List.of(resource("UNKNOWN_RESOURCE", "AVAILABLE")), true),
            collectedAt);

    assertThat(snapshot.accounts().total()).isZero();
    assertThat(snapshot.creditCards().total()).isZero();
  }

  private static PluggyModels.PluggyItemResource resource(String type, String status) {
    return new PluggyModels.PluggyItemResource("resource-1", type, status);
  }
}
