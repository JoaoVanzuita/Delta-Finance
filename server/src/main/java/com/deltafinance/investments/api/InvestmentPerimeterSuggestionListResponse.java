package com.deltafinance.investments.api;

import com.deltafinance.investments.application.InvestmentPerimeterSuggestionService.ConnectionSuggestion;
import java.util.List;
import java.util.UUID;

/** Contas candidatas por conexão para confirmação explícita do perímetro. */
public record InvestmentPerimeterSuggestionListResponse(List<Connection> items) {

  public record Connection(UUID connectionId, List<Account> accounts) {

    public Connection {
      accounts = List.copyOf(accounts);
    }
  }

  public record Account(UUID accountId, String displayName) {}

  public static InvestmentPerimeterSuggestionListResponse from(List<ConnectionSuggestion> items) {
    return new InvestmentPerimeterSuggestionListResponse(
        items.stream()
            .map(
                item ->
                    new Connection(
                        item.connectionId(),
                        item.accounts().stream()
                            .map(account -> new Account(account.accountId(), account.displayName()))
                            .toList()))
            .toList());
  }
}
