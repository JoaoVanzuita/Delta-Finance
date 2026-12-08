package com.deltafinance.accounts.api;

import com.deltafinance.accounts.application.AccountBalanceService;
import com.deltafinance.accounts.application.AccountCashSummaryView;
import com.deltafinance.accounts.application.AccountDisplayNameService;
import com.deltafinance.accounts.application.AccountInvestmentService;
import com.deltafinance.accounts.application.AccountQueryService;
import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.accounts.application.ReservedBalanceTreatmentService;
import com.deltafinance.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/accounts")
public class AccountController {

  private final AccountQueryService accountQueryService;
  private final AccountBalanceService accountBalanceService;
  private final AccountDisplayNameService accountDisplayNameService;
  private final AccountInvestmentService accountInvestmentService;
  private final ReservedBalanceTreatmentService reservedBalanceTreatmentService;
  private final AuthenticatedUser authenticatedUser;

  public AccountController(
      AccountQueryService accountQueryService,
      AccountBalanceService accountBalanceService,
      AccountDisplayNameService accountDisplayNameService,
      AccountInvestmentService accountInvestmentService,
      ReservedBalanceTreatmentService reservedBalanceTreatmentService,
      AuthenticatedUser authenticatedUser) {
    this.accountQueryService = accountQueryService;
    this.accountBalanceService = accountBalanceService;
    this.accountDisplayNameService = accountDisplayNameService;
    this.accountInvestmentService = accountInvestmentService;
    this.reservedBalanceTreatmentService = reservedBalanceTreatmentService;
    this.authenticatedUser = authenticatedUser;
  }

  @GetMapping
  public AccountListResponse list() {
    return new AccountListResponse(
        accountQueryService.list(authenticatedUser.requireId()).stream().toList());
  }

  @GetMapping("/{id}")
  public AccountView get(@PathVariable UUID id) {
    return accountQueryService.get(authenticatedUser.requireId(), id);
  }

  @GetMapping("/{id}/cash-summary")
  public AccountCashSummaryView cashSummary(
      @PathVariable UUID id,
      @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
    return accountBalanceService.cashSummary(authenticatedUser.requireId(), id, from, to);
  }

  @PutMapping("/{id}/display-name")
  public AccountView rename(
      @PathVariable UUID id, @Valid @RequestBody AccountDisplayNameRequest request) {
    return accountDisplayNameService.rename(
        authenticatedUser.requireId(), id, request.displayName());
  }

  @DeleteMapping("/{id}/display-name")
  public AccountView resetName(@PathVariable UUID id) {
    return accountDisplayNameService.reset(authenticatedUser.requireId(), id);
  }

  @PutMapping("/{id}/investment")
  public AccountView updateInvestment(
      @PathVariable UUID id, @Valid @RequestBody AccountInvestmentRequest request) {
    return accountInvestmentService.update(
        authenticatedUser.requireId(), id, request.investmentAccount());
  }

  /**
   * Define como o saldo reservado entra no patrimônio.
   *
   * @deprecated a partir da F21 a escolha deixa de existir na interface. O efeito atual do
   *     tratamento continua valendo no patrimônio até a limpeza da fase seguinte; a operação segue
   *     respondendo e sendo auditada por {@code ReservedBalanceTreatmentService}.
   */
  @Deprecated(since = "0.2.0")
  @PutMapping("/{id}/reserved-balance-treatment")
  public AccountView updateReservedBalanceTreatment(
      @PathVariable UUID id, @Valid @RequestBody ReservedBalanceTreatmentRequest request) {
    return reservedBalanceTreatmentService.update(
        authenticatedUser.requireId(), id, request.treatment());
  }
}
