package com.deltafinance.transactions.config;

import com.deltafinance.transactions.application.SearchIndexBackfillService;
import jakarta.annotation.PreDestroy;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Agenda o backfill do índice de busca.
 *
 * <p>{@code delta.search.backfill.enabled=false} pausa após o lote atual e preserva o checkpoint; a
 * retomada ocorre ao reabilitar a flag ou reiniciar o scheduler. Não existe endpoint HTTP de
 * cancelamento.
 */
@Component
public class SearchBackfillScheduler {

  private final SearchIndexBackfillService backfillService;
  private final SearchProperties properties;

  public SearchBackfillScheduler(
      SearchIndexBackfillService backfillService, SearchProperties properties) {
    this.backfillService = backfillService;
    this.properties = properties;
  }

  @Scheduled(
      fixedDelayString = "${delta.search.scheduler-interval:30s}",
      initialDelayString = "${delta.search.scheduler-interval:30s}")
  public void tick() {
    try {
      // runTick também trata a flag desligada, marcando PAUSED sem depender do shutdown.
      backfillService.runTick();
    } catch (org.springframework.dao.DataAccessException schemaNotReady) {
      // Migração/restore em andamento: o próximo tick tenta novamente. Nenhum dado é logado.
      org.slf4j.LoggerFactory.getLogger(SearchBackfillScheduler.class)
          .debug("Backfill de busca indisponível neste tick");
    }
  }

  @PreDestroy
  void shutdown() {
    try {
      backfillService.pauseOwned();
    } catch (org.springframework.dao.DataAccessException schemaUnavailable) {
      // Encerramento durante migração: o lease expira naturalmente.
    }
  }
}
