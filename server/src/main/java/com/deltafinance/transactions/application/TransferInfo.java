package com.deltafinance.transactions.application;

import java.util.UUID;

/**
 * Leitura de uma transferência interna (entre contas do titular, corretora ou cofrinho) para o
 * extrato. {@code direction} é {@code OUT} ou {@code IN}; {@code counterpartKind} é {@code ACCOUNT}
 * (conta conectada, com {@code counterpartAccountId}), {@code RESERVE} (cofrinho) ou {@code
 * UNCONNECTED} (conta do titular fora do app). Nada é persistido: sempre derivado.
 */
public record TransferInfo(String direction, String counterpartKind, UUID counterpartAccountId) {}
