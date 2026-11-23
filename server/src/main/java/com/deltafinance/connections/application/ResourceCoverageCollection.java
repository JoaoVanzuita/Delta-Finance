package com.deltafinance.connections.application;

import com.deltafinance.integrations.infrastructure.PluggyModels;

/**
 * Resultado da consulta de recursos: snapshot normalizado e página bruta apenas em memória.
 *
 * <p>A página não é persistida; é repassada à importação de investimentos para evitar uma segunda
 * chamada a {@code /items/{id}/resources} no mesmo sync.
 */
public record ResourceCoverageCollection(
    ResourceCoverageSnapshot snapshot,
    PluggyModels.PluggyItemResourcePage page,
    String errorCode) {}
