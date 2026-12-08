package com.deltafinance.goals.api;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Criação/edição de meta com uma fonte exclusiva.
 *
 * <p>Os três campos de transporte da origem compõem um único campo lógico no formulário. Campos
 * desconhecidos — inclusive os antigos {@code type}, {@code progressRule} e {@code allocations} —
 * são rejeitados para impedir gravação no formato anterior.
 */
public class GoalRequest {

  @NotBlank(message = "Informe o nome da meta.") @Size(max = 120, message = "O nome deve ter no máximo 120 caracteres.") private String name;

  @NotBlank(message = "Informe o valor-alvo.") private String targetAmount;

  private LocalDate targetDate;

  @NotBlank(message = "Informe a fonte da meta.") private String sourceType;

  private UUID sourceId;

  private String manualAmount;

  @JsonIgnore private final Map<String, Object> unknownFields = new LinkedHashMap<>();

  public GoalRequest() {
    // Jackson
  }

  @JsonAnySetter
  public void setUnknownField(String name, Object value) {
    unknownFields.put(name, value);
  }

  public String getName() {
    return name;
  }

  public void setName(String name) {
    this.name = name;
  }

  public String getTargetAmount() {
    return targetAmount;
  }

  public void setTargetAmount(String targetAmount) {
    this.targetAmount = targetAmount;
  }

  public LocalDate getTargetDate() {
    return targetDate;
  }

  public void setTargetDate(LocalDate targetDate) {
    this.targetDate = targetDate;
  }

  public String getSourceType() {
    return sourceType;
  }

  public void setSourceType(String sourceType) {
    this.sourceType = sourceType;
  }

  public UUID getSourceId() {
    return sourceId;
  }

  public void setSourceId(UUID sourceId) {
    this.sourceId = sourceId;
  }

  public String getManualAmount() {
    return manualAmount;
  }

  public void setManualAmount(String manualAmount) {
    this.manualAmount = manualAmount;
  }

  @JsonIgnore
  public Map<String, Object> getUnknownFields() {
    return unknownFields;
  }
}
