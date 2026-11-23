package com.deltafinance.connections.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cadência e tolerância usadas apenas pela política de qualidade.
 *
 * <p>Separadas de {@link SyncProperties} de propósito: a política de apresentação não altera a
 * cadência do scheduler nem as janelas de importação.
 */
@ConfigurationProperties(prefix = "delta.quality")
public class ConnectionQualityProperties {

  private Duration providerCadence = Duration.ofHours(24);

  private Duration futureTolerance = Duration.ofHours(2);

  public Duration getProviderCadence() {
    return providerCadence;
  }

  public void setProviderCadence(Duration providerCadence) {
    this.providerCadence = providerCadence;
  }

  public Duration getFutureTolerance() {
    return futureTolerance;
  }

  public void setFutureTolerance(Duration futureTolerance) {
    this.futureTolerance = futureTolerance;
  }
}
