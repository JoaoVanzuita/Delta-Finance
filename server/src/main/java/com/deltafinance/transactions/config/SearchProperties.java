package com.deltafinance.transactions.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Limites e flags da busca global.
 *
 * <p>Documentado em {@code docs/operations.md}. Nenhum valor sensível (chave, termo, descrição) é
 * configurável por aqui: o key ring continua externo.
 */
@ConfigurationProperties(prefix = "delta.search")
public class SearchProperties {

  /** Rollback funcional: desabilita a busca global mantendo a lista atual. */
  private boolean queryEnabled = true;

  /** Rollback/pausa operacional do backfill; o checkpoint é preservado. */
  private boolean backfillEnabled = true;

  private int batchSize = 500;

  private Duration lease = Duration.ofMinutes(5);

  private int maxBatchesPerTick = 4;

  private int maxAmountScan = 20000;

  private int maxTerms = 5;

  private int maxTermLength = 64;

  private int minTermLength = 2;

  private int maxPrefixLength = 20;

  private int maxIndexVersions = 3;

  private Duration queryTimeout = Duration.ofSeconds(5);

  /** Consultas por usuário dentro da janela fixa. */
  private int rateLimit = 30;

  private Duration rateWindow = Duration.ofMinutes(1);

  private Duration schedulerInterval = Duration.ofSeconds(30);

  public boolean isQueryEnabled() {
    return queryEnabled;
  }

  public void setQueryEnabled(boolean queryEnabled) {
    this.queryEnabled = queryEnabled;
  }

  public boolean isBackfillEnabled() {
    return backfillEnabled;
  }

  public void setBackfillEnabled(boolean backfillEnabled) {
    this.backfillEnabled = backfillEnabled;
  }

  public int getBatchSize() {
    return batchSize;
  }

  public void setBatchSize(int batchSize) {
    this.batchSize = Math.max(1, batchSize);
  }

  public Duration getLease() {
    return lease;
  }

  public void setLease(Duration lease) {
    this.lease = lease;
  }

  public int getMaxBatchesPerTick() {
    return maxBatchesPerTick;
  }

  public void setMaxBatchesPerTick(int maxBatchesPerTick) {
    this.maxBatchesPerTick = Math.max(1, maxBatchesPerTick);
  }

  public int getMaxAmountScan() {
    return maxAmountScan;
  }

  public void setMaxAmountScan(int maxAmountScan) {
    this.maxAmountScan = Math.max(1, maxAmountScan);
  }

  public int getMaxTerms() {
    return maxTerms;
  }

  public void setMaxTerms(int maxTerms) {
    this.maxTerms = Math.max(1, maxTerms);
  }

  public int getMaxTermLength() {
    return maxTermLength;
  }

  public void setMaxTermLength(int maxTermLength) {
    this.maxTermLength = Math.max(1, maxTermLength);
  }

  public int getMinTermLength() {
    return minTermLength;
  }

  public void setMinTermLength(int minTermLength) {
    this.minTermLength = Math.max(1, minTermLength);
  }

  public int getMaxPrefixLength() {
    return maxPrefixLength;
  }

  public void setMaxPrefixLength(int maxPrefixLength) {
    this.maxPrefixLength = Math.max(1, maxPrefixLength);
  }

  public int getMaxIndexVersions() {
    return maxIndexVersions;
  }

  public void setMaxIndexVersions(int maxIndexVersions) {
    this.maxIndexVersions = Math.max(1, maxIndexVersions);
  }

  public Duration getQueryTimeout() {
    return queryTimeout;
  }

  public void setQueryTimeout(Duration queryTimeout) {
    this.queryTimeout = queryTimeout;
  }

  public int getRateLimit() {
    return rateLimit;
  }

  public void setRateLimit(int rateLimit) {
    this.rateLimit = Math.max(1, rateLimit);
  }

  public Duration getRateWindow() {
    return rateWindow;
  }

  public void setRateWindow(Duration rateWindow) {
    this.rateWindow = rateWindow;
  }

  public Duration getSchedulerInterval() {
    return schedulerInterval;
  }

  public void setSchedulerInterval(Duration schedulerInterval) {
    this.schedulerInterval = schedulerInterval;
  }
}
