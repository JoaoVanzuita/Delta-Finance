package com.deltafinance.connections.application;

import java.time.Instant;

/** Qualidade de um produto: disponibilidade na origem separada da importação local. */
public record ConnectionProductQuality(
    String product,
    String originAvailability,
    String importStatus,
    int resourceCount,
    int availableResourceCount,
    int pendingResourceCount,
    int unavailableResourceCount,
    Instant observedAt,
    Instant checkedAt,
    String errorCode,
    String reasonCode,
    String action) {}
