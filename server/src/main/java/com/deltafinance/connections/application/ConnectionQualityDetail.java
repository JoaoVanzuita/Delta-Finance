package com.deltafinance.connections.application;

import java.util.List;

/** Resumo e cobertura detalhada de uma conexão. */
public record ConnectionQualityDetail(
    ConnectionQualitySummary summary, List<ConnectionProductQuality> products) {}
