package com.deltafinance.transactions.application;

import com.deltafinance.transactions.domain.CategorySource;
import java.util.UUID;

/**
 * Resultado da resolução de categoria de uma importação.
 *
 * <p>{@code source=null} representa legado sem origem demonstrável e não deve sobrescrever a
 * proveniência existente. {@code providerCategory} é o valor bruto do provedor, que o importador
 * cifra antes de persistir.
 */
public record CategoryResolution(
    UUID categoryId,
    CategorySource source,
    UUID ruleId,
    Integer ruleVersion,
    String providerCategory) {

  public static CategoryResolution legacy(UUID categoryId, String providerCategory) {
    return new CategoryResolution(categoryId, null, null, null, providerCategory);
  }
}
