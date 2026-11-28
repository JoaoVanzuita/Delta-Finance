package com.deltafinance.invoices.api;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

/** Confirmação explícita de identidade ou de independência de dois pagamentos. */
public record InvoicePaymentPairDecisionRequest(
    @NotNull UUID manualPaymentId,
    @NotNull UUID importedPaymentId,
    @NotBlank String decision,
    @Size(max = 300) String reason) {}
