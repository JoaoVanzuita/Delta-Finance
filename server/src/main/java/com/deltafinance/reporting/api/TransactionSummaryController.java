package com.deltafinance.reporting.api;

import com.deltafinance.categories.tags.application.TagService;
import com.deltafinance.reporting.application.TransactionSummaryService;
import com.deltafinance.reporting.application.TransactionSummaryView;
import com.deltafinance.security.AuthenticatedUser;
import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.transactions.application.SearchCriteria;
import com.deltafinance.transactions.application.SearchQueryParser;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Totais do filtro de Transações.
 *
 * <p>A rota fica sob {@code /transactions}, mas o cálculo é do módulo de relatórios (ADR-0017). Os
 * filtros e as validações são os mesmos da lista.
 */
@RestController
public class TransactionSummaryController {

  private final TransactionSummaryService summaryService;
  private final SearchQueryParser searchQueryParser;
  private final TagService tagService;
  private final AuthenticatedUser authenticatedUser;

  public TransactionSummaryController(
      TransactionSummaryService summaryService,
      SearchQueryParser searchQueryParser,
      TagService tagService,
      AuthenticatedUser authenticatedUser) {
    this.summaryService = summaryService;
    this.searchQueryParser = searchQueryParser;
    this.tagService = tagService;
    this.authenticatedUser = authenticatedUser;
  }

  @GetMapping("/api/v1/transactions/summary")
  public ResponseEntity<TransactionSummaryView> summary(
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
      @RequestParam(required = false) String currency,
      @RequestParam(defaultValue = "false") boolean toConfirm,
      @RequestParam(required = false) Boolean excludedFromAnalysis,
      @RequestParam(required = false) UUID tagId) {
    UUID userId = authenticatedUser.requireId();
    if (tagId != null) {
      tagService.requireOwned(userId, tagId);
    }
    String validCurrency = searchQueryParser.validateFilters(uncategorized, categoryId, currency);
    searchQueryParser.validateAmountRange(minAmount, maxAmount);
    boolean queryRequested = q != null && !q.isBlank();
    if (queryRequested && !searchQueryParser.isQueryEnabled()) {
      throw new ApiException(
          HttpStatus.SERVICE_UNAVAILABLE,
          ErrorCode.SEARCH_INDEX_UNAVAILABLE,
          "A busca global está desabilitada nesta instalação. Tente novamente mais tarde.");
    }
    SearchQueryParser.ParsedQuery parsed =
        queryRequested ? searchQueryParser.parse(q, prefix) : null;
    TransactionSummaryService.SummaryResult result =
        summaryService.summary(
            userId,
            new SearchCriteria(
                parsed == null ? List.of() : parsed.terms(),
                parsed == null || parsed.prefix(),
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
                maxAmount,
                excludedFromAnalysis,
                tagId),
            toConfirm);
    return ResponseEntity.ok()
        .header("Spending-Revision", result.revision())
        .body(result.summary());
  }
}
