package com.deltafinance.transactions.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Flags da categorização rápida, regras locais e lotes.
 *
 * <p>{@code enabled=false} é o rollback funcional: desabilita correção de categoria, regras e lotes
 * sem migration e sem alterar classificações existentes.
 */
@ConfigurationProperties(prefix = "delta.categorization")
public class CategorizationProperties {

  private boolean enabled = true;

  private int maxActiveRules = 200;

  private int batchMaxCandidates = 10000;

  private Duration previewTtl = Duration.ofMinutes(30);

  private Duration undoWindow = Duration.ofHours(24);

  public boolean isEnabled() {
    return enabled;
  }

  public void setEnabled(boolean enabled) {
    this.enabled = enabled;
  }

  public int getMaxActiveRules() {
    return maxActiveRules;
  }

  public void setMaxActiveRules(int maxActiveRules) {
    this.maxActiveRules = Math.max(1, maxActiveRules);
  }

  public int getBatchMaxCandidates() {
    return batchMaxCandidates;
  }

  public void setBatchMaxCandidates(int batchMaxCandidates) {
    this.batchMaxCandidates = Math.max(1, batchMaxCandidates);
  }

  public Duration getPreviewTtl() {
    return previewTtl;
  }

  public void setPreviewTtl(Duration previewTtl) {
    this.previewTtl = previewTtl;
  }

  public Duration getUndoWindow() {
    return undoWindow;
  }

  public void setUndoWindow(Duration undoWindow) {
    this.undoWindow = undoWindow;
  }
}
