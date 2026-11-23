package com.deltafinance.connections.application;

import java.time.Instant;

/**
 * Resumo de qualidade/frescor de uma conexão.
 *
 * <p>{@code providerLastUpdatedAt} é sincronização no provedor; nunca atualização da instituição.
 */
public record ConnectionQualitySummary(
    String state,
    String reasonCode,
    String action,
    boolean actionRequired,
    Instant providerLastUpdatedAt,
    Instant metadataCheckedAt,
    Instant providerResourcesCollectedAt,
    Instant resourcesCheckedAt,
    String resourcesCheckErrorCode,
    Instant lastImportAttemptAt,
    String lastImportAttemptStatus,
    Instant lastImportCompletedAt,
    String lastImportCompletedStatus,
    String lastImportErrorCode,
    Instant nextAutoSyncAt,
    String coverageState,
    ConnectionCoverageSummary coverageSummary) {}
