package com.deltafinance.recurring.api;

import com.deltafinance.recurring.application.RecurringAgendaQuery;
import com.deltafinance.recurring.application.RecurringRuleLifecycle;
import com.deltafinance.recurring.application.RecurringRuleService;
import com.deltafinance.recurring.application.RecurringViews.History;
import com.deltafinance.recurring.application.RecurringViews.RuleView;
import com.deltafinance.security.AuthenticatedUser;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

/** Edição versionada, ciclo de vida e histórico de uma regra. */
@RestController
@RequestMapping("/api/v1/recurring/rules/{id}")
public class RecurringRuleController {

  private static final List<String> EDITABLE =
      List.of(
          "name",
          "direction",
          "accountId",
          "currency",
          "categoryId",
          "frequency",
          "firstExpectedOn",
          "amountMode",
          "amount");

  private final RecurringRuleService ruleService;
  private final RecurringRuleLifecycle lifecycle;
  private final RecurringAgendaQuery agendaQuery;
  private final AuthenticatedUser authenticatedUser;

  public RecurringRuleController(
      RecurringRuleService ruleService,
      RecurringRuleLifecycle lifecycle,
      RecurringAgendaQuery agendaQuery,
      AuthenticatedUser authenticatedUser) {
    this.ruleService = ruleService;
    this.lifecycle = lifecycle;
    this.agendaQuery = agendaQuery;
    this.authenticatedUser = authenticatedUser;
  }

  @PatchMapping
  public RuleView edit(@PathVariable UUID id, @RequestBody JsonNode request) {
    List<String> allowed = new ArrayList<>(EDITABLE);
    allowed.add("expectedVersion");
    RecurringBody body = RecurringBody.of(request, allowed);
    return ruleService.edit(
        authenticatedUser.requireId(), id, body.present(EDITABLE), body.number("expectedVersion"));
  }

  @PostMapping("/lifecycle")
  public RuleView lifecycle(@PathVariable UUID id, @RequestBody JsonNode request) {
    RecurringBody body = RecurringBody.of(request, List.of("action", "expectedVersion"));
    return lifecycle.apply(
        authenticatedUser.requireId(), id, body.text("action"), body.number("expectedVersion"));
  }

  @GetMapping("/history")
  public History history(
      @PathVariable UUID id,
      @RequestParam(required = false) LocalDate from,
      @RequestParam(required = false) LocalDate to,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") int pageSize) {
    return agendaQuery.history(authenticatedUser.requireId(), id, from, to, cursor, pageSize);
  }
}
