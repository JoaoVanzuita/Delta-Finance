package com.deltafinance.recurring.infrastructure;

import com.deltafinance.recurring.application.RecurringMaintenance;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataAccessException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Dispara a manutenção na inicialização e periodicamente, o que cobre a virada do dia local.
 *
 * <p>Não usa a fila de sincronização: a geração é local e independe do provedor.
 */
@Component
public class RecurringMaintenanceJob {

  private final RecurringMaintenance maintenance;
  private final boolean enabled;

  public RecurringMaintenanceJob(
      RecurringMaintenance maintenance,
      @Value("${delta.recurring.scheduler-enabled:true}") boolean enabled) {
    this.maintenance = maintenance;
    this.enabled = enabled;
  }

  @Scheduled(
      fixedDelayString = "${delta.recurring.scheduler-interval:15m}",
      initialDelayString = "${delta.recurring.initial-delay:20s}")
  public void tick() {
    if (!enabled) {
      return;
    }
    try {
      maintenance.run();
    } catch (DataAccessException schemaNotReady) {
      // Migração ou restauração em andamento: o próximo disparo tenta novamente.
      LoggerFactory.getLogger(RecurringMaintenanceJob.class)
          .debug("Manutenção de previsões indisponível neste disparo");
    }
  }
}
