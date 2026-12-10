package com.deltafinance.goals.application;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Visão completa de uma meta, já calculada e decifrada.
 *
 * <p>{@code status} é ACTIVE, DONE ou ARCHIVED (R18); {@code behindSchedule} indica prazo vencido
 * sem a meta concluída. {@code legacyStatus} guarda o estado de seis valores, obsoleto até a 035.
 *
 * <p>Valores monetários e percentuais são nulos quando a qualidade é {@code UNAVAILABLE}; o cliente
 * usa {@code quality} em vez de inferir zero.
 */
public record GoalView(
    UUID id,
    String name,
    String targetAmount,
    LocalDate targetDate,
    String sourceType,
    UUID sourceId,
    String sourceLabel,
    String manualAmount,
    String status,
    Instant createdAt,
    Instant changedAt,
    String currentValue,
    String percentage,
    String remainingAmount,
    String monthlyAmount,
    String quality,
    LocalDate referenceDate,
    boolean negativeBalance,
    MigrationNotice migrationNotice,
    boolean behindSchedule,
    String legacyStatus) {

  /** Motivo pendente da conversão para manual; nunca contém nome ou valor. */
  public record MigrationNotice(String reason) {}
}
