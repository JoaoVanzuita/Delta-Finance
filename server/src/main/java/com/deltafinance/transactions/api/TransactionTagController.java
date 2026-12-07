package com.deltafinance.transactions.api;

import com.deltafinance.security.AuthenticatedUser;
import com.deltafinance.transactions.application.TransactionTagService;
import com.deltafinance.transactions.application.TransactionView;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/transactions/{id}/tags")
public class TransactionTagController {

  private final TransactionTagService transactionTagService;
  private final AuthenticatedUser authenticatedUser;

  public TransactionTagController(
      TransactionTagService transactionTagService, AuthenticatedUser authenticatedUser) {
    this.transactionTagService = transactionTagService;
    this.authenticatedUser = authenticatedUser;
  }

  @PutMapping
  public TransactionView replace(
      @PathVariable UUID id, @Valid @RequestBody TransactionTagUpdateRequest request) {
    return transactionTagService.replace(authenticatedUser.requireId(), id, request.tagIds());
  }
}
