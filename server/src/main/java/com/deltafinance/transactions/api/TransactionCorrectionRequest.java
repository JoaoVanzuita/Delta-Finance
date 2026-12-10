package com.deltafinance.transactions.api;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Correção de campos de uma transação; campos nulos permanecem inalterados.
 *
 * <p>{@code clearCategory=true} remove a categoria (com origem {@code USER_OVERRIDE}) e é exclusivo
 * com {@code categoryId}. {@code clearRelatedTransactionId=true} remove o vínculo de um
 * reembolso/chargeback com a compra e é exclusivo com {@code relatedTransactionId}.
 *
 * <p>{@code excludedFromAnalysis} é de uso interno ({@code PUT /transactions/{id}/analysis}); fora
 * do contrato do PATCH desde a 035, por isso ignorado na desserialização.
 */
public record TransactionCorrectionRequest(
    @Size(max = 500, message = "A descrição deve ter no máximo 500 caracteres.") String description,
    LocalDate postedOn,
    String amount,
    UUID categoryId,
    Boolean clearCategory,
    @Size(max = 500, message = "O motivo deve ter no máximo 500 caracteres.") String reason,
    @Size(max = 2000, message = "As observações devem ter no máximo 2000 caracteres.") String notes,
    UUID relatedTransactionId,
    Boolean clearRelatedTransactionId,
    @JsonIgnore Boolean excludedFromAnalysis) {}
