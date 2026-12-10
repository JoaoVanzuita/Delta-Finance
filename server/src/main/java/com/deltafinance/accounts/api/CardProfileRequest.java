package com.deltafinance.accounts.api;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record CardProfileRequest(
    @NotNull(message = "Informe o dia de fechamento.") @Min(value = 1, message = "Dia inválido.") @Max(value = 31, message = "Dia inválido.") Integer closingDay,
    @NotNull(message = "Informe o dia de vencimento.") @Min(value = 1, message = "Dia inválido.") @Max(value = 31, message = "Dia inválido.") Integer dueDay,
    String creditLimit,
    @Pattern(regexp = "\\d{4}", message = "Informe os 4 últimos dígitos.") String last4) {}
