package com.deltafinance.categories.tags.api;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record TagRequest(
    @NotBlank(message = "Informe o nome da tag.") @Size(max = 60, message = "O nome deve ter no máximo 60 caracteres.") String name,
    @Size(max = 7, message = "A cor deve usar o formato #RRGGBB.") String color) {}
