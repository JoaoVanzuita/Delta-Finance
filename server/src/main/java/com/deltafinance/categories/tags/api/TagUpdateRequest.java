package com.deltafinance.categories.tags.api;

import jakarta.validation.constraints.Size;

/** Atualização parcial: campo ausente conserva o valor atual. */
public record TagUpdateRequest(
    @Size(max = 60, message = "O nome deve ter no máximo 60 caracteres.") String name,
    @Size(max = 7, message = "A cor deve usar o formato #RRGGBB.") String color,
    Boolean archived) {}
