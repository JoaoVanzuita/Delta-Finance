package com.deltafinance.transactions.api;

import com.deltafinance.security.AuthenticatedUser;
import com.deltafinance.transactions.application.CategorizationRuleService;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** CRUD lógico, preview e reversão de regras locais determinísticas. */
@RestController
@RequestMapping("/api/v1/categorization-rules")
public class CategorizationRuleController {

  private final CategorizationRuleService ruleService;
  private final AuthenticatedUser authenticatedUser;

  public CategorizationRuleController(
      CategorizationRuleService ruleService, AuthenticatedUser authenticatedUser) {
    this.ruleService = ruleService;
    this.authenticatedUser = authenticatedUser;
  }

  @GetMapping
  public List<CategorizationRuleView> list() {
    return ruleService.list(authenticatedUser.requireId());
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public CategorizationRuleView create(@RequestBody CategorizationRuleRequest request) {
    return ruleService.create(authenticatedUser.requireId(), request);
  }

  @GetMapping("/{id}")
  public CategorizationRuleView get(@PathVariable UUID id) {
    return ruleService.get(authenticatedUser.requireId(), id);
  }

  @PatchMapping("/{id}")
  public CategorizationRuleView update(
      @PathVariable UUID id, @RequestBody CategorizationRuleRequest request) {
    return ruleService.update(authenticatedUser.requireId(), id, request);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(@PathVariable UUID id) {
    ruleService.delete(authenticatedUser.requireId(), id);
  }

  @PostMapping("/{id}/preview")
  public CategoryBatchView preview(@PathVariable UUID id) {
    return ruleService.previewRule(authenticatedUser.requireId(), id);
  }

  @PostMapping("/{id}/revert")
  public Map<String, Integer> revert(@PathVariable UUID id) {
    return Map.of("reverted", ruleService.revert(authenticatedUser.requireId(), id));
  }
}
