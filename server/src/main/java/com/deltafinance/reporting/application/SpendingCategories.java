package com.deltafinance.reporting.application;

import java.util.UUID;

/** Identidade pública do grupo sem categoria, compartilhada com o orçamento. */
public final class SpendingCategories {

  public static final UUID UNCATEGORIZED_ID =
      UUID.fromString("00000000-0000-0000-0000-000000000000");
  public static final String UNCATEGORIZED_NAME = "Sem categoria";

  private SpendingCategories() {}
}
