package com.deltafinance.reporting.application;

import java.util.UUID;

/** Identidades públicas dos grupos virtuais de gasto, compartilhadas com o orçamento. */
public final class SpendingCategories {

  public static final UUID UNCATEGORIZED_ID =
      UUID.fromString("00000000-0000-0000-0000-000000000000");
  public static final String UNCATEGORIZED_NAME = "Sem categoria";

  /**
   * Grupo virtual da fatura oficial do banco sem compras locais (ADR-0016).
   *
   * <p>O total entra no mês do vencimento sem ser rateado por suposição entre categorias; não
   * aceita limite de orçamento.
   */
  public static final UUID CARD_UNDETAILED_ID =
      UUID.fromString("00000000-0000-0000-0000-00000000ca7d");

  public static final String CARD_UNDETAILED_NAME = "Cartão sem detalhamento";

  private SpendingCategories() {}
}
