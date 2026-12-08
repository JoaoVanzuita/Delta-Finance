package com.deltafinance.investments.application;

import com.deltafinance.accounts.application.AccountQueryService;
import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.investments.domain.ProviderInvestmentScope;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Conta bancária candidata ao perímetro de investimento.
 *
 * <p>A regra cruza a cobertura verificada do provedor com as contas importadas do titular. Só
 * conexões com {@code ProviderInvestmentScope.AVAILABLE} e recursos coletados geram sugestão;
 * {@code products} declarado não é prova. Uma conexão que já tem conta marcada não é sugerida.
 */
@Service
public class InvestmentPerimeterSuggestionService {

  private final InvestmentCoverageService coverageService;
  private final AccountQueryService accountQueryService;

  public InvestmentPerimeterSuggestionService(
      InvestmentCoverageService coverageService, AccountQueryService accountQueryService) {
    this.coverageService = coverageService;
    this.accountQueryService = accountQueryService;
  }

  public List<ConnectionSuggestion> suggestions(UUID userId) {
    List<AccountView> accounts = accountQueryService.list(userId);
    Map<UUID, UUID> connectionByAccount = accountQueryService.connectionIdsByAccount(userId);
    Map<UUID, Boolean> configured = new LinkedHashMap<>();
    Map<UUID, List<AccountSuggestion>> candidates = new LinkedHashMap<>();
    for (AccountView account : accounts) {
      UUID connectionId = connectionByAccount.get(account.id());
      if (connectionId == null) {
        continue;
      }
      if (account.investmentAccount()) {
        configured.put(connectionId, true);
      }
      if (!eligibleAccount(account)) {
        continue;
      }
      candidates
          .computeIfAbsent(connectionId, ignored -> new ArrayList<>())
          .add(
              new AccountSuggestion(
                  account.id(),
                  account.alias() == null || account.alias().isBlank()
                      ? firstNonBlank(account.institutionName(), account.providerName(), "Conta")
                      : account.alias()));
    }

    Map<UUID, InvestmentCoverageService.InvestmentCoverageView> coverage =
        coverageService.findByUserId(userId);
    List<ConnectionSuggestion> result = new ArrayList<>();
    for (Map.Entry<UUID, List<AccountSuggestion>> entry : candidates.entrySet()) {
      UUID connectionId = entry.getKey();
      if (Boolean.TRUE.equals(configured.get(connectionId))) {
        continue;
      }
      InvestmentCoverageService.InvestmentCoverageView view = coverage.get(connectionId);
      if (view == null
          || view.scope() != ProviderInvestmentScope.AVAILABLE
          || view.resourceCount() <= 0) {
        continue;
      }
      result.add(new ConnectionSuggestion(connectionId, List.copyOf(entry.getValue())));
    }
    return result;
  }

  private static boolean eligibleAccount(AccountView account) {
    return "BANK".equalsIgnoreCase(account.type())
        && "IMPORTED".equalsIgnoreCase(account.origin())
        && "ACTIVE".equalsIgnoreCase(account.status())
        && !"CREDIT".equalsIgnoreCase(account.type());
  }

  private static String firstNonBlank(String... values) {
    for (String value : values) {
      if (value != null && !value.isBlank()) {
        return value;
      }
    }
    return "Conta";
  }

  /** Grupo de contas candidatas da mesma conexão. */
  public record ConnectionSuggestion(UUID connectionId, List<AccountSuggestion> accounts) {

    public ConnectionSuggestion {
      accounts = List.copyOf(accounts);
    }
  }

  /** Identificador local e nome de exibição; nunca o número integral da conta. */
  public record AccountSuggestion(UUID accountId, String displayName) {}
}
