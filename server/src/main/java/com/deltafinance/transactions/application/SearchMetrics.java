package com.deltafinance.transactions.application;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import java.time.Duration;
import org.springframework.stereotype.Component;

/**
 * Métricas operacionais do backfill de busca.
 *
 * <p>Apenas contagens, status e duração; nunca termo, descrição, valor, merchant ou HMAC.
 */
@Component
public class SearchMetrics {

  private static final String PREFIX = "delta.search.backfill.";

  private final MeterRegistry registry;
  private final Counter batches;
  private final Counter failures;
  private final Timer duration;

  public SearchMetrics(MeterRegistry registry) {
    this.registry = registry;
    this.batches = Counter.builder(PREFIX + "batches").register(registry);
    this.failures = Counter.builder(PREFIX + "failures").register(registry);
    this.duration = Timer.builder(PREFIX + "duration").register(registry);
  }

  public void batches(int count, Duration elapsed) {
    if (count <= 0) {
      return;
    }
    batches.increment(count);
    duration.record(elapsed);
  }

  public void failure() {
    failures.increment();
  }

  public void coverage(String status) {
    Counter.builder(PREFIX + "coverage")
        .description("Estado de cobertura observado pelo backfill")
        .tag("status", status)
        .register(registry)
        .increment();
  }
}
