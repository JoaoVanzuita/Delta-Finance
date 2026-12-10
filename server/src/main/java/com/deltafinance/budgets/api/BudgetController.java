package com.deltafinance.budgets.api;

import com.deltafinance.budgets.application.BudgetEntriesService;
import com.deltafinance.budgets.application.BudgetEntryPageView;
import com.deltafinance.budgets.application.BudgetLimitListView;
import com.deltafinance.budgets.application.BudgetLimitService;
import com.deltafinance.budgets.application.BudgetLimitView;
import com.deltafinance.budgets.application.BudgetMonthService;
import com.deltafinance.budgets.application.BudgetTarget;
import com.deltafinance.security.AuthenticatedUser;
import com.deltafinance.shared.errors.ValidationException;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Orçamento mensal: resumo, limites e composição. */
@RestController
@RequestMapping("/api/v1/budgets")
public class BudgetController {

  public static final String SPENDING_REVISION = "Spending-Revision";

  private final BudgetMonthService monthService;
  private final BudgetLimitService limitService;
  private final BudgetEntriesService entriesService;
  private final AuthenticatedUser authenticatedUser;

  public BudgetController(
      BudgetMonthService monthService,
      BudgetLimitService limitService,
      BudgetEntriesService entriesService,
      AuthenticatedUser authenticatedUser) {
    this.monthService = monthService;
    this.limitService = limitService;
    this.entriesService = entriesService;
    this.authenticatedUser = authenticatedUser;
  }

  @GetMapping("/months/{month}")
  public ResponseEntity<com.deltafinance.budgets.application.BudgetMonthView> month(
      @PathVariable String month) {
    YearMonth parsed = parseMonth(month);
    BudgetMonthService.MonthResult result =
        monthService.monthWithRevision(authenticatedUser.requireId(), parsed);
    return ResponseEntity.ok().header(SPENDING_REVISION, result.revision()).body(result.view());
  }

  @GetMapping("/months/{month}/limits")
  public BudgetLimitListView limits(@PathVariable String month) {
    return limitService.limits(authenticatedUser.requireId(), parseMonth(month));
  }

  @PutMapping("/months/{month}/limits/general")
  public BudgetLimitView putGeneral(
      @PathVariable String month,
      @RequestBody BudgetLimitRequest request,
      @RequestParam(defaultValue = "FROM_HERE") String apply,
      @RequestHeader(value = "Budget-Precondition", required = false) String precondition) {
    return limitService.put(
        authenticatedUser.requireId(),
        parseMonth(month),
        BudgetTarget.general(),
        request.limit(),
        request.currency(),
        precondition,
        parseScope(apply));
  }

  @PutMapping("/months/{month}/limits/categories/{categoryId}")
  public BudgetLimitView putCategory(
      @PathVariable String month,
      @PathVariable UUID categoryId,
      @RequestBody BudgetLimitRequest request,
      @RequestParam(defaultValue = "FROM_HERE") String apply,
      @RequestHeader(value = "Budget-Precondition", required = false) String precondition) {
    return limitService.put(
        authenticatedUser.requireId(),
        parseMonth(month),
        BudgetTarget.category(categoryId),
        request.limit(),
        request.currency(),
        precondition,
        parseScope(apply));
  }

  @DeleteMapping("/months/{month}/limits/general")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void deleteGeneral(
      @PathVariable String month,
      @RequestParam(defaultValue = "FROM_HERE") String apply,
      @RequestHeader(value = "Budget-Precondition", required = false) String precondition) {
    limitService.delete(
        authenticatedUser.requireId(),
        parseMonth(month),
        BudgetTarget.general(),
        precondition,
        parseScope(apply));
  }

  @DeleteMapping("/months/{month}/limits/categories/{categoryId}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void deleteCategory(
      @PathVariable String month,
      @PathVariable UUID categoryId,
      @RequestParam(defaultValue = "FROM_HERE") String apply,
      @RequestHeader(value = "Budget-Precondition", required = false) String precondition) {
    limitService.delete(
        authenticatedUser.requireId(),
        parseMonth(month),
        BudgetTarget.category(categoryId),
        precondition,
        parseScope(apply));
  }

  @GetMapping("/months/{month}/entries")
  public BudgetEntryPageView entries(
      @PathVariable String month,
      @RequestParam(required = false) String scope,
      @RequestParam(required = false) UUID categoryId,
      @RequestParam(required = false) String view,
      @RequestParam(required = false) String expectedRevision,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") int pageSize) {
    return entriesService.entries(
        authenticatedUser.requireId(),
        parseMonth(month),
        scope,
        categoryId,
        view,
        expectedRevision,
        cursor,
        pageSize);
  }

  private static BudgetLimitService.Scope parseScope(String value) {
    try {
      return BudgetLimitService.Scope.valueOf(value);
    } catch (IllegalArgumentException exception) {
      throw new ValidationException("apply", "Use FROM_HERE ou ONLY_THIS_MONTH.");
    }
  }

  private static YearMonth parseMonth(String value) {
    try {
      return YearMonth.parse(value);
    } catch (DateTimeParseException exception) {
      throw new ValidationException("month", "Informe o mês no formato AAAA-MM.");
    }
  }
}
