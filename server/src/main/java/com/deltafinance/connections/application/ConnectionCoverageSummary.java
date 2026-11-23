package com.deltafinance.connections.application;

/** Contagens de produtos conhecidos na cobertura da conexão. */
public record ConnectionCoverageSummary(
    int knownProducts,
    int availableProducts,
    int pendingProducts,
    int unavailableProducts,
    int unknownProducts) {}
