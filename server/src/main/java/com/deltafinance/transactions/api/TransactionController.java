package com.deltafinance.transactions.api;

import com.deltafinance.security.AuthenticatedUser;
import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.shared.pagination.CursorPage;
import com.deltafinance.shared.pagination.PageRequest;
import com.deltafinance.transactions.application.CategoryHistoryService;
import com.deltafinance.transactions.application.CategoryHistoryView;
import com.deltafinance.transactions.application.SearchCriteria;
import com.deltafinance.transactions.application.SearchQueryParser;
import com.deltafinance.transactions.application.TransactionQueryService;
import com.deltafinance.transactions.application.TransactionSearchQueryService;
import com.deltafinance.transactions.application.TransactionView;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/transactions")
public class TransactionController {

  private final TransactionQueryService queryService;
  private final TransactionSearchQueryService searchQueryService;
  private final SearchQueryParser searchQueryParser;
  private final CategoryHistoryService categoryHistoryService;
  private final AuthenticatedUser authenticatedUser;

  public TransactionController(
      TransactionQueryService queryService,
      TransactionSearchQueryService searchQueryService,
      SearchQueryParser searchQueryParser,
      CategoryHistoryService categoryHistoryService,
      AuthenticatedUser authenticatedUser) {
    this.queryService = queryService;
    this.searchQueryService = searchQueryService;
    this.searchQueryParser = searchQueryParser;
    this.categoryHistoryService = categoryHistoryService;
    this.authenticatedUser = authenticatedUser;
  }

  @GetMapping
  public TransactionPageResponse list(
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") int limit,
      @RequestParam(required = false) UUID accountId,
      @RequestParam(required = false) UUID categoryId,
      @RequestParam(required = false) String status,
      @RequestParam(required = false) String type,
      @RequestParam(required = false) String origin,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
      @RequestParam(required = false) BigDecimal minAmount,
      @RequestParam(required = false) BigDecimal maxAmount,
      @RequestParam(required = false) String q,
      @RequestParam(required = false) Boolean prefix,
      @RequestParam(defaultValue = "false") boolean uncategorized,
      @RequestParam(required = false) String currency) {
    UUID userId = authenticatedUser.requireId();
    PageRequest pageRequest = PageRequest.of(limit, cursor);
    String validCurrency = searchQueryParser.validateFilters(uncategorized, categoryId, currency);
    boolean queryRequested = q != null && !q.isBlank();
    if (queryRequested && !searchQueryParser.isQueryEnabled()) {
      // Rollback por flag: não devolver a lista inteira como se fosse resultado de busca.
      throw new ApiException(
          HttpStatus.SERVICE_UNAVAILABLE,
          ErrorCode.SEARCH_INDEX_UNAVAILABLE,
          "A busca global está desabilitada nesta instalação. Tente novamente mais tarde.");
    }
    if (!queryRequested) {
      CursorPage<TransactionView> page =
          queryService.list(
              userId,
              pageRequest,
              accountId,
              categoryId,
              uncategorized,
              status,
              type,
              origin,
              from,
              to,
              validCurrency,
              minAmount,
              maxAmount);
      Long total =
          queryService.count(
              userId,
              accountId,
              categoryId,
              uncategorized,
              status,
              type,
              origin,
              from,
              to,
              validCurrency,
              minAmount,
              maxAmount);
      return new TransactionPageResponse(
          page.items().stream().toList(), page.nextCursor(), page.hasMore(), total, null);
    }

    searchQueryParser.validateAmountRange(minAmount, maxAmount);
    SearchQueryParser.ParsedQuery parsed = searchQueryParser.parse(q, prefix);
    TransactionSearchQueryService.SearchResult result =
        searchQueryService.search(
            userId,
            pageRequest,
            new SearchCriteria(
                parsed.terms(),
                parsed.prefix(),
                accountId,
                categoryId,
                uncategorized,
                status,
                type,
                origin,
                from,
                to,
                validCurrency,
                minAmount,
                maxAmount));
    return new TransactionPageResponse(
        result.items(), result.nextCursor(), result.hasMore(), result.total(), result.coverage());
  }

  @GetMapping("/{id}")
  public TransactionView detail(@PathVariable UUID id) {
    return queryService.detail(authenticatedUser.requireId(), id);
  }

  @GetMapping("/{id}/category-history")
  public CursorPage<CategoryHistoryView> categoryHistory(
      @PathVariable UUID id,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") int limit) {
    return categoryHistoryService.history(
        authenticatedUser.requireId(), id, PageRequest.of(limit, cursor));
  }
}
