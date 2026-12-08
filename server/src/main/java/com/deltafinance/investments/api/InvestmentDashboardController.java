package com.deltafinance.investments.api;

import com.deltafinance.investments.application.InvestmentContributionService;
import com.deltafinance.investments.application.InvestmentHoldingView;
import com.deltafinance.investments.application.InvestmentPerimeterSuggestionService;
import com.deltafinance.investments.application.InvestmentQueryService;
import com.deltafinance.investments.application.InvestmentReturnService;
import com.deltafinance.investments.application.InvestmentReturnView;
import com.deltafinance.security.AuthenticatedUser;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Leitura de investimentos importados, cobertura, proventos, rendimento e perímetro. */
@RestController
@RequestMapping("/api/v1/investments")
public class InvestmentDashboardController {

  private final InvestmentQueryService queryService;
  private final InvestmentContributionService contributionService;
  private final InvestmentReturnService returnService;
  private final InvestmentPerimeterSuggestionService perimeterSuggestionService;
  private final AuthenticatedUser authenticatedUser;

  public InvestmentDashboardController(
      InvestmentQueryService queryService,
      InvestmentContributionService contributionService,
      InvestmentReturnService returnService,
      InvestmentPerimeterSuggestionService perimeterSuggestionService,
      AuthenticatedUser authenticatedUser) {
    this.queryService = queryService;
    this.contributionService = contributionService;
    this.returnService = returnService;
    this.perimeterSuggestionService = perimeterSuggestionService;
    this.authenticatedUser = authenticatedUser;
  }

  @GetMapping("/overview")
  public InvestmentOverviewResponse overview() {
    return InvestmentOverviewResponse.from(queryService.overview(authenticatedUser.requireId()));
  }

  @GetMapping("/holdings")
  public InvestmentHoldingListResponse holdings(
      @RequestParam(required = false) String status,
      @RequestParam(required = false) String assetClass) {
    return new InvestmentHoldingListResponse(
        queryService.holdings(authenticatedUser.requireId(), status, assetClass).stream().toList());
  }

  @GetMapping("/holdings/{id}")
  public InvestmentHoldingView holding(@PathVariable UUID id) {
    return queryService.holding(authenticatedUser.requireId(), id);
  }

  @GetMapping("/sources")
  public InvestmentSourceListResponse sources() {
    return new InvestmentSourceListResponse(
        queryService.sources(authenticatedUser.requireId()).stream().toList());
  }

  @GetMapping("/income")
  public InvestmentIncomeResponse income(
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
    return InvestmentIncomeResponse.from(
        queryService.income(authenticatedUser.requireId(), from, to));
  }

  /**
   * Aportes, resgates e aplicações do perímetro de investimento.
   *
   * @deprecated a partir da F21 o valor aplicado no mês é lido em {@code GET /investments/returns},
   *     no campo {@code netApplied}. A operação continua respondendo como antes e sai junto das
   *     colunas que perdem uso na limpeza da fase seguinte.
   */
  @Deprecated(since = "0.2.0")
  @GetMapping("/contributions")
  public InvestmentContributionResponse contributions(
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
      @RequestParam(required = false) UUID connectionId) {
    return InvestmentContributionResponse.from(
        contributionService.contributions(authenticatedUser.requireId(), from, to, connectionId));
  }

  @GetMapping("/returns")
  public InvestmentReturnView returns(
      @RequestParam(required = false) String from,
      @RequestParam(required = false) String to,
      @RequestParam(required = false) String assetClass) {
    return returnService.returns(authenticatedUser.requireId(), from, to, assetClass);
  }

  @GetMapping("/perimeter-suggestions")
  public InvestmentPerimeterSuggestionListResponse perimeterSuggestions() {
    return InvestmentPerimeterSuggestionListResponse.from(
        perimeterSuggestionService.suggestions(authenticatedUser.requireId()));
  }
}
