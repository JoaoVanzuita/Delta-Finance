package com.deltafinance.accounts.application;

import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Porta de leitura da qualidade do saldo por conexão.
 *
 * <p>A lista de contas resolve todas as conexões em uma única chamada; não há consulta por linha. O
 * adaptador vive no módulo de conexões para preservar a fronteira modular.
 */
public interface AccountBalanceQualityPort {

  Map<UUID, AccountBalanceQualityView> byConnection(UUID userId, Set<UUID> connectionIds);
}
