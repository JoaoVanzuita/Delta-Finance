package com.deltafinance.connections.application;

/** Síntese de qualidade de todas as conexões do usuário para o painel de sync. */
public record ConnectionOverallQuality(
    String state,
    String reasonCode,
    int connectionCount,
    int updatedCount,
    int possiblyOutdatedCount,
    int unknownCount,
    int importPendingCount,
    int partialCount,
    int temporaryErrorCount,
    int actionRequiredCount,
    int noDataCount) {}
