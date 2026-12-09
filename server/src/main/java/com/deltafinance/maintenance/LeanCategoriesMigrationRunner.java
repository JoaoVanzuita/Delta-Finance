package com.deltafinance.maintenance;

import com.deltafinance.categories.application.LeanCategoriesMigrationService;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.ApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Aplica a migração de dados da taxonomia enxuta (F28) na inicialização. É idempotente: usuários já
 * migrados são ignorados por um marcador em {@code category_history}. O log traz só contagens.
 *
 * <p>Desligar: {@code delta.categories.lean-migration.enabled=false}. Simular sem gravar (e
 * encerrar): {@code delta.categories.lean-migration.dry-run=true}. Desfazer (e encerrar): {@code
 * delta.categories.lean-migration.rollback=true}; depois mantenha a migração desligada.
 */
@Component
@ConditionalOnProperty(
    name = "delta.categories.lean-migration.enabled",
    havingValue = "true",
    matchIfMissing = true)
public class LeanCategoriesMigrationRunner implements ApplicationRunner {

  private static final Logger LOG = LoggerFactory.getLogger(LeanCategoriesMigrationRunner.class);

  private final LeanCategoriesMigrationService service;
  private final JdbcTemplate jdbcTemplate;
  private final ApplicationContext applicationContext;
  private final boolean dryRun;
  private final boolean rollback;

  public LeanCategoriesMigrationRunner(
      LeanCategoriesMigrationService service,
      JdbcTemplate jdbcTemplate,
      ApplicationContext applicationContext,
      @Value("${delta.categories.lean-migration.dry-run:false}") boolean dryRun,
      @Value("${delta.categories.lean-migration.rollback:false}") boolean rollback) {
    this.service = service;
    this.jdbcTemplate = jdbcTemplate;
    this.applicationContext = applicationContext;
    this.dryRun = dryRun;
    this.rollback = rollback;
  }

  @Override
  public void run(ApplicationArguments args) {
    LeanCategoriesMigrationService.Report total;
    if (rollback) {
      total = LeanCategoriesMigrationService.Report.empty(false);
      for (UUID userId : jdbcTemplate.queryForList("select id from app_user", UUID.class)) {
        total = total.plus(service.rollbackUser(userId));
      }
    } else {
      total = service.migrateAllUsers(dryRun);
    }
    LOG.info(
        "Categorias enxutas: modo={} usuarios={} ignorados={} transacoesFundidas={}"
            + " regrasRedirecionadas={} categoriasDesativadas={} renomeadas={} conflitosDeNome={}"
            + " tiposAlterados={} investimentosForaDosTotais={} creditosRestaurados={}"
            + " creditosComEscolhaDoTitular={}",
        rollback ? "rollback" : dryRun ? "simulacao" : "aplicacao",
        total.users(),
        total.usersSkipped(),
        total.transactionsMerged(),
        total.rulesRedirected(),
        total.categoriesDeactivated(),
        total.categoriesRenamed(),
        total.renameConflicts(),
        total.kindsChanged(),
        total.investmentTransactionsLeavingTotals(),
        total.creditsRestored(),
        total.creditsKeptUserChoice());
    if (dryRun || rollback) {
      System.exit(SpringApplication.exit(applicationContext, () -> 0));
    }
  }
}
