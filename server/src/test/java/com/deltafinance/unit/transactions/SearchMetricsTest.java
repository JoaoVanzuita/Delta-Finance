package com.deltafinance.unit.transactions;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.transactions.application.SearchMetrics;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Duration;
import org.junit.jupiter.api.Test;

class SearchMetricsTest {

  @Test
  void registraApenasContagensStatusEDuracao() {
    SimpleMeterRegistry registry = new SimpleMeterRegistry();
    SearchMetrics metrics = new SearchMetrics(registry);

    metrics.batches(3, Duration.ofMillis(10));
    metrics.failure();
    metrics.coverage("COMPLETED");

    assertThat(registry.get("delta.search.backfill.batches").counter().count()).isEqualTo(3);
    assertThat(registry.get("delta.search.backfill.failures").counter().count()).isEqualTo(1);
    assertThat(registry.get("delta.search.backfill.duration").timer().count()).isEqualTo(1);
    assertThat(
            registry
                .get("delta.search.backfill.coverage")
                .tag("status", "COMPLETED")
                .counter()
                .count())
        .isEqualTo(1);
  }
}
