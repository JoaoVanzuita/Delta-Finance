package com.deltafinance.recurring.api;

import com.deltafinance.recurring.application.OccurrenceGenerationService;
import com.deltafinance.recurring.application.RecurringAgendaQuery;
import com.deltafinance.recurring.application.RecurringOccurrenceDecisionService;
import com.deltafinance.recurring.application.RecurringRuleService;
import com.deltafinance.recurring.application.RecurringViews.Agenda;
import com.deltafinance.recurring.application.RecurringViews.DecisionOutcome;
import com.deltafinance.recurring.application.RecurringViews.OccurrenceDetail;
import com.deltafinance.recurring.application.RecurringViews.RuleList;
import com.deltafinance.recurring.application.RecurringViews.RuleView;
import com.deltafinance.recurring.application.RecurringViews.Settings;
import com.deltafinance.recurring.application.RecurringViews.Summary;
import com.deltafinance.security.AuthenticatedUser;
import com.deltafinance.shared.errors.ValidationException;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

/** Horizonte, regras, agenda e previsto em aberto. */
@RestController
@RequestMapping("/api/v1/recurring")
public class RecurringAgendaController {

  private static final List<String> RULE_FIELDS =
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

  private final OccurrenceGenerationService generationService;
  private final RecurringRuleService ruleService;
  private final RecurringAgendaQuery agendaQuery;
  private final RecurringOccurrenceDecisionService decisionService;
  private final AuthenticatedUser authenticatedUser;

  public RecurringAgendaController(
      OccurrenceGenerationService generationService,
      RecurringRuleService ruleService,
      RecurringAgendaQuery agendaQuery,
      RecurringOccurrenceDecisionService decisionService,
      AuthenticatedUser authenticatedUser) {
    this.generationService = generationService;
    this.ruleService = ruleService;
    this.agendaQuery = agendaQuery;
    this.decisionService = decisionService;
    this.authenticatedUser = authenticatedUser;
  }

  @GetMapping("/settings")
  public Settings settings() {
    return generationService.settings(authenticatedUser.requireId());
  }

  @PutMapping("/settings")
  public Settings updateSettings(@RequestBody JsonNode request) {
    RecurringBody body = RecurringBody.of(request, List.of("horizonDays", "expectedVersion"));
    Long days = body.number("horizonDays");
    if (days != null && (days < Integer.MIN_VALUE || days > Integer.MAX_VALUE)) {
      throw new ValidationException("horizonDays", "Escolha de 1 a 90 dias.");
    }
    return generationService.updateSettings(
        authenticatedUser.requireId(),
        days == null ? null : days.intValue(),
        body.number("expectedVersion"));
  }

  @GetMapping("/rules")
  public RuleList rules(
      @RequestParam(required = false) String state,
      @RequestParam(required = false) UUID accountId,
      @RequestParam(required = false) UUID categoryId,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") int pageSize) {
    return ruleService.list(
        authenticatedUser.requireId(), state, accountId, categoryId, cursor, pageSize);
  }

  @PostMapping("/rules")
  @ResponseStatus(HttpStatus.CREATED)
  public RuleView create(@RequestBody JsonNode request) {
    java.util.ArrayList<String> allowed = new java.util.ArrayList<>(RULE_FIELDS);
    allowed.add("ruleId");
    RecurringBody body = RecurringBody.of(request, allowed);
    return ruleService.create(
        authenticatedUser.requireId(), body.id("ruleId"), body.present(RULE_FIELDS));
  }

  @GetMapping("/rules/{id}")
  public RuleView rule(@PathVariable UUID id) {
    return ruleService.get(authenticatedUser.requireId(), id);
  }

  @GetMapping("/occurrences")
  public Agenda occurrences(
      @RequestParam LocalDate from,
      @RequestParam LocalDate to,
      @RequestParam(required = false) UUID accountId,
      @RequestParam(required = false) UUID categoryId,
      @RequestParam(required = false) String direction,
      @RequestParam(required = false) String currency,
      @RequestParam(required = false) String state,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") int pageSize) {
    return agendaQuery.agenda(
        authenticatedUser.requireId(),
        new RecurringAgendaQuery.AgendaRequest(
            from, to, accountId, categoryId, direction, currency, state, cursor, pageSize));
  }

  @GetMapping("/summary")
  public Summary summary(
      @RequestParam LocalDate from,
      @RequestParam LocalDate to,
      @RequestParam(required = false) String currency,
      @RequestParam(required = false) String direction) {
    return agendaQuery.summary(authenticatedUser.requireId(), from, to, currency, direction);
  }

  @GetMapping("/occurrences/{id}")
  public OccurrenceDetail occurrence(@PathVariable UUID id) {
    return agendaQuery.detail(authenticatedUser.requireId(), id);
  }

  @PostMapping("/occurrences/{id}/decision")
  public DecisionOutcome decide(@PathVariable UUID id, @RequestBody JsonNode request) {
    RecurringBody body = RecurringBody.of(request, List.of("action", "expectedVersion"));
    return decisionService.decide(
        authenticatedUser.requireId(), id, body.text("action"), body.number("expectedVersion"));
  }
}
