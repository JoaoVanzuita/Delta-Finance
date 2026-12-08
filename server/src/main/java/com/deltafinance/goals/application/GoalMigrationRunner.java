package com.deltafinance.goals.application;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.ApplicationContext;
import org.springframework.stereotype.Component;

/**
 * Aciona a conversão de metas uma única vez durante a atualização.
 *
 * <pre>
 * ./mvnw spring-boot:run \
 *   -Dspring-boot.run.arguments="--delta.goals.migration=true --spring.main.web-application-type=none"
 * </pre>
 *
 * <p>Use {@code --delta.goals.migration.dry-run=true} para simular sem gravar. A instância só deve
 * ser liberada para tráfego após saída zero, que exige zero pendências e restrições validadas.
 */
@Component
@ConditionalOnProperty(name = "delta.goals.migration", havingValue = "true")
public class GoalMigrationRunner implements ApplicationRunner {

  private static final Logger LOG = LoggerFactory.getLogger(GoalMigrationRunner.class);

  private final GoalMigrationService migrationService;
  private final ApplicationContext applicationContext;
  private final boolean dryRun;

  public GoalMigrationRunner(
      GoalMigrationService migrationService,
      ApplicationContext applicationContext,
      @Value("${delta.goals.migration.dry-run:false}") boolean dryRun) {
    this.migrationService = migrationService;
    this.applicationContext = applicationContext;
    this.dryRun = dryRun;
  }

  @Override
  public void run(ApplicationArguments args) {
    GoalMigrationService.MigrationReport report = migrationService.migrateAll(dryRun);
    LOG.info(
        "Conversão de metas dryRun={} titulares={} convertidas={} vinculadas={} manuais={}"
            + " falhas={} pendentes={} restricoesValidadas={}",
        report.dryRun(),
        report.usersProcessed(),
        report.goalsConverted(),
        report.goalsLinked(),
        report.goalsManual(),
        report.usersFailed(),
        report.pendingGoals(),
        report.constraintsValidated());
    boolean complete =
        report.usersFailed() == 0
            && (report.dryRun() || (report.pendingGoals() == 0 && report.constraintsValidated()));
    int exitCode = SpringApplication.exit(applicationContext, () -> complete ? 0 : 1);
    System.exit(exitCode);
  }
}
