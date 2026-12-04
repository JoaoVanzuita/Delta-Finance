package com.deltafinance.recurring.application;

import com.deltafinance.accounts.application.AccountQueryService;
import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.categories.application.CategoryService;
import com.deltafinance.categories.application.CategoryView;
import com.deltafinance.recurring.application.RecurringViews.Reference;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Contas e categorias do titular, projetadas pelos módulos proprietários. */
@Component
class RecurringReferences {

  private final AccountQueryService accountQueryService;
  private final CategoryService categoryService;

  RecurringReferences(AccountQueryService accountQueryService, CategoryService categoryService) {
    this.accountQueryService = accountQueryService;
    this.categoryService = categoryService;
  }

  /** Origem inacessível fica sem referência: nenhum metadado antigo é devolvido. */
  record Snapshot(Map<UUID, AccountView> accounts, Map<UUID, CategoryView> categories) {

    Reference account(UUID id) {
      AccountView account = id == null ? null : accounts.get(id);
      if (account == null) {
        return null;
      }
      String name = account.alias() != null ? account.alias() : account.institutionName();
      return new Reference(id, name == null || name.isBlank() ? "Conta bancária" : name);
    }

    Reference category(UUID id) {
      CategoryView category = id == null ? null : categories.get(id);
      return category == null ? null : new Reference(id, category.name());
    }
  }

  Snapshot load(UUID userId) {
    Map<UUID, AccountView> accounts = new LinkedHashMap<>();
    for (AccountView account : accountQueryService.list(userId)) {
      accounts.put(account.id(), account);
    }
    Map<UUID, CategoryView> categories = new LinkedHashMap<>();
    for (CategoryView category : categoryService.listExisting(userId)) {
      categories.put(category.id(), category);
    }
    return new Snapshot(accounts, categories);
  }
}
