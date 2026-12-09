package com.deltafinance.maintenance;

import com.deltafinance.invoices.application.InvoiceBillMergeService;
import java.util.List;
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
 * Funde faturas locais inferidas na fatura do banco, uma única vez (ADR-0027).
 *
 * <pre>
 * ./mvnw spring-boot:run \
 *   -Dspring-boot.run.arguments="--delta.maintenance.invoice-merge.enabled=true \
 *     --delta.maintenance.invoice-merge.dry-run=false \
 *     --spring.main.web-application-type=none"
 * </pre>
 *
 * O padrão é simulação ({@code dry-run=true}): conta o que seria fundido sem escrever. Execute a
 * simulação, confira o relatório e só então rode com {@code dry-run=false}, depois de um backup
 * (docs/runbooks/fusao-de-faturas.md). O log traz apenas contagens.
 */
@Component
@ConditionalOnProperty(name = "delta.maintenance.invoice-merge.enabled", havingValue = "true")
public class InvoiceMergeRunner implements ApplicationRunner {

  private static final Logger LOG = LoggerFactory.getLogger(InvoiceMergeRunner.class);

  private final InvoiceBillMergeService mergeService;
  private final JdbcTemplate jdbcTemplate;
  private final ApplicationContext applicationContext;
  private final boolean dryRun;

  public InvoiceMergeRunner(
      InvoiceBillMergeService mergeService,
      JdbcTemplate jdbcTemplate,
      ApplicationContext applicationContext,
      @Value("${delta.maintenance.invoice-merge.dry-run:true}") boolean dryRun) {
    this.mergeService = mergeService;
    this.jdbcTemplate = jdbcTemplate;
    this.applicationContext = applicationContext;
    this.dryRun = dryRun;
  }

  @Override
  public void run(ApplicationArguments args) {
    List<UUID> userIds = jdbcTemplate.queryForList("select id from app_user", UUID.class);
    LOG.info("Fusão de faturas: modo {}.", dryRun ? "SIMULAÇÃO (sem escrita)" : "EXECUÇÃO");
    InvoiceBillMergeService.Report total = null;
    for (UUID userId : userIds) {
      InvoiceBillMergeService.Report report = mergeService.mergeUser(userId, dryRun);
      total = total == null ? report : total.plus(report);
      if (report.cards() > 0) {
        LOG.info("Usuário {}: {}", userId, summary(report));
      }
    }
    LOG.info(
        "Fusão de faturas concluída ({} usuários): {}",
        userIds.size(),
        total == null ? "nada a fazer" : summary(total));
    System.exit(SpringApplication.exit(applicationContext, () -> 0));
  }

  private static String summary(InvoiceBillMergeService.Report report) {
    return ("cartões=%d bills=%d grupos=%d faturasRemovidas=%d itens=%d pagamentos=%d "
            + "decisões=%d correspondências=%d transações=%d fechamentosAlinhados=%d "
            + "mesmoMêsOutraData=%d")
        .formatted(
            report.cards(),
            report.bills(),
            report.groups(),
            report.invoicesRemoved(),
            report.itemsRelinked(),
            report.paymentsRelinked(),
            report.decisionsRelinked(),
            report.matchesRelinked(),
            report.transactionsRelinked(),
            report.closingsAligned(),
            report.sameMonthDifferentDue());
  }
}
