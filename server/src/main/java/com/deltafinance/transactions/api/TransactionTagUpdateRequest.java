package com.deltafinance.transactions.api;

import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.UUID;

/** Substituição integral do conjunto de tags do lançamento; lista vazia limpa. */
public record TransactionTagUpdateRequest(
    @NotNull(message = "Informe a lista completa de tags.") List<UUID> tagIds) {}
