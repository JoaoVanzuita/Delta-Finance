package com.deltafinance.reporting.application;

/**
 * Qualidade/cobertura e frescor do saldo em contas incluído no filtro atual.
 *
 * <p>Cobertura e frescor são estados independentes: cobertura parcial/desconhecida não transforma o
 * saldo em zero nem em total completo; frescor vencido não transforma o total conhecido em parcial.
 * As contagens consideram apenas as conexões que contribuem para as contas elegíveis do saldo
 * (ACTIVE, BRL, BANK/CASH/WALLET).
 */
public record DashboardBalanceQualityView(
    String coverageState,
    String coverageReason,
    int connectionCount,
    int completeCount,
    int partialCount,
    int unknownCount,
    int errorCount,
    int actionRequiredCount,
    int temporaryErrorCount,
    int manualAccountCount,
    String freshnessState,
    String freshnessReason) {}
