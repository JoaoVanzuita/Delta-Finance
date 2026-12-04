package com.deltafinance.recurring.api;

import com.deltafinance.recurring.application.RecurringCandidateQuery;
import com.deltafinance.recurring.application.RecurringMatchPreview;
import com.deltafinance.recurring.application.RecurringMatchService;
import com.deltafinance.recurring.application.RecurringOccurrenceDecisionService;
import com.deltafinance.recurring.application.RecurringViews.CandidatePage;
import com.deltafinance.recurring.application.RecurringViews.IgnoreOutcome;
import com.deltafinance.recurring.application.RecurringViews.MatchOutcome;
import com.deltafinance.recurring.application.RecurringViews.Preview;
import com.deltafinance.recurring.application.RecurringViews.UndoOutcome;
import com.deltafinance.security.AuthenticatedUser;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

/** Candidatos, prévia e decisões sobre o par; prévia e confirmação são operações distintas. */
@RestController
@RequestMapping("/api/v1/recurring")
public class RecurringDecisionController {

  private final RecurringCandidateQuery candidateQuery;
  private final RecurringMatchPreview matchPreview;
  private final RecurringMatchService matchService;
  private final RecurringOccurrenceDecisionService decisionService;
  private final AuthenticatedUser authenticatedUser;

  public RecurringDecisionController(
      RecurringCandidateQuery candidateQuery,
      RecurringMatchPreview matchPreview,
      RecurringMatchService matchService,
      RecurringOccurrenceDecisionService decisionService,
      AuthenticatedUser authenticatedUser) {
    this.candidateQuery = candidateQuery;
    this.matchPreview = matchPreview;
    this.matchService = matchService;
    this.decisionService = decisionService;
    this.authenticatedUser = authenticatedUser;
  }

  @GetMapping("/occurrences/{id}/candidates")
  public CandidatePage candidates(
      @PathVariable UUID id,
      @RequestParam String mode,
      @RequestParam(required = false) LocalDate from,
      @RequestParam(required = false) LocalDate to,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") int pageSize) {
    return candidateQuery.candidates(
        authenticatedUser.requireId(), id, mode, from, to, cursor, pageSize);
  }

  @PostMapping("/occurrences/{id}/preview")
  public Preview preview(@PathVariable UUID id, @RequestBody JsonNode request) {
    RecurringBody body = RecurringBody.of(request, List.of("transactionId", "mode"));
    return matchPreview.preview(
        authenticatedUser.requireId(), id, body.id("transactionId"), body.text("mode"));
  }

  @PostMapping("/occurrences/{id}/matches")
  public MatchOutcome confirm(@PathVariable UUID id, @RequestBody JsonNode request) {
    RecurringBody body = RecurringBody.of(request, List.of("transactionId", "mode", "reviewToken"));
    return matchService.confirm(
        authenticatedUser.requireId(),
        id,
        body.id("transactionId"),
        body.text("mode"),
        body.text("reviewToken"));
  }

  @PostMapping("/occurrences/{id}/ignore")
  public IgnoreOutcome ignore(@PathVariable UUID id, @RequestBody JsonNode request) {
    RecurringBody body = RecurringBody.of(request, List.of("transactionId", "expectedVersion"));
    return decisionService.ignore(
        authenticatedUser.requireId(),
        id,
        body.id("transactionId"),
        body.number("expectedVersion"));
  }

  @PostMapping("/matches/{id}/undo")
  public UndoOutcome undo(@PathVariable UUID id, @RequestBody JsonNode request) {
    RecurringBody body = RecurringBody.of(request, List.of("expectedVersion"));
    return decisionService.undo(authenticatedUser.requireId(), id, body.number("expectedVersion"));
  }
}
