package com.deltafinance.accounts.application;

import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Porta de leitura e registro da última importação de Bills por cartão.
 *
 * <p>Distingue leitura oficial bem-sucedida (inclusive vazia) de falha ao ler as Bills, mesmo com a
 * conexão saudável. Também separa dois cartões da mesma conexão: o sucesso de um não apaga a falha
 * do outro. O adaptador vive no módulo de conexões.
 */
public interface CardBillImportQualityPort {

  Map<UUID, CardBillImportQualityView> byAccount(UUID userId, Set<UUID> accountIds);

  /** Registra o resultado da leitura das Bills do cartão. */
  void record(UUID userId, UUID connectionId, UUID accountId, boolean failed);
}
