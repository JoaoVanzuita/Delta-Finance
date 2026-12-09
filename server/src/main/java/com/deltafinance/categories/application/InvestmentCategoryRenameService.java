package com.deltafinance.categories.application;

import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Funde a categoria legada "Aportes" em "Investimentos".
 *
 * <p>Desde a F28 (R7) Aplicações e Resgates deixaram de existir como categorias; o débito de
 * corretagem e o resgate são "Investimentos" e a direção vem do sinal. A categoria antiga é
 * desativada e suas transações são movidas para a de destino. Não há nova tabela, ledger ou regra
 * de cálculo.
 */
@Service
public class InvestmentCategoryRenameService {

  private final CategoryService categoryService;

  public InvestmentCategoryRenameService(CategoryService categoryService) {
    this.categoryService = categoryService;
  }

  public record Report(boolean legacyDeactivated) {}

  @Transactional
  public Report renameUser(UUID userId) {
    // Garante que "Investimentos" exista antes de mover as transações legadas.
    categoryService.list(userId);
    UUID target = categoryService.canonicalCategoryId(userId, CategoryTaxonomy.INVESTIMENTOS);
    UUID legacy = categoryService.predefinedCategoryId(userId, CategoryTaxonomy.APORTES);
    if (legacy == null || legacy.equals(target)) {
      return new Report(false);
    }
    CategoryView legacyView =
        categoryService.listExisting(userId).stream()
            .filter(category -> category.id().equals(legacy))
            .findFirst()
            .orElse(null);
    if (legacyView == null
        || !legacyView.active()
        || !"Aportes".equalsIgnoreCase(legacyView.name())) {
      // Já migrada, inativa ou renomeada pelo usuário: não sobrescreve a escolha local.
      return new Report(false);
    }
    categoryService.deactivatePredefined(userId, legacy, target);
    return new Report(true);
  }
}
