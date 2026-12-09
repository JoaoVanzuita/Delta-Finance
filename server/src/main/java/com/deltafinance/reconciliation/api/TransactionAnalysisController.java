package com.deltafinance.reconciliation.api;

import com.deltafinance.reconciliation.application.TransactionAnalysisService;
import com.deltafinance.reconciliation.application.TransactionAnalysisService.OwnTransfer;
import com.deltafinance.security.AuthenticatedUser;
import com.deltafinance.transactions.application.TransactionView;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Chave única "Conta nos gastos" (F27). */
@RestController
@RequestMapping("/api/v1/transactions")
public class TransactionAnalysisController {

  private final TransactionAnalysisService service;
  private final AuthenticatedUser authenticatedUser;

  public TransactionAnalysisController(
      TransactionAnalysisService service, AuthenticatedUser authenticatedUser) {
    this.service = service;
    this.authenticatedUser = authenticatedUser;
  }

  @PutMapping("/{id}/analysis")
  public TransactionView put(
      @PathVariable UUID id, @Valid @RequestBody TransactionAnalysisRequest request) {
    OwnTransfer own =
        request.ownTransfer() == null
            ? null
            : new OwnTransfer(request.ownTransfer().counterpartId());
    return service.apply(authenticatedUser.requireId(), id, request.counts(), own);
  }

  public record TransactionAnalysisRequest(
      @NotNull(message = "Informe se o lançamento conta nos gastos.") Boolean counts,
      OwnTransferRequest ownTransfer) {}

  public record OwnTransferRequest(UUID counterpartId) {}
}
