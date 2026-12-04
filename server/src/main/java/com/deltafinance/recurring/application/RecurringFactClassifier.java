package com.deltafinance.recurring.application;

import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.categories.application.CategoryView;
import com.deltafinance.investments.application.InvestmentContributionService;
import com.deltafinance.invoices.application.InvoiceReportingService;
import com.deltafinance.recurring.domain.RecurringMatchingPolicy;
import com.deltafinance.transactions.application.TransactionFact;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Natureza econômica dos lançamentos, consultada em lote junto aos donos dos fatos.
 *
 * <p>Excluem-se pendentes e removidos, transferências próprias em qualquer perna, pagamentos de
 * fatura, estornos, ajustes, fluxos patrimoniais e a compra que apenas originou parcelas. Falha ao
 * consultar um produtor propaga: nenhum candidato é liberado por omissão.
 */
@Component
class RecurringFactClassifier {

  private static final int FLOW_WINDOW_DAYS = 365;

  private final InvoiceReportingService invoiceReportingService;
  private final InvestmentContributionService investmentContributionService;

  RecurringFactClassifier(
      InvoiceReportingService invoiceReportingService,
      InvestmentContributionService investmentContributionService) {
    this.invoiceReportingService = invoiceReportingService;
    this.investmentContributionService = investmentContributionService;
  }

  /** IDs com efetivação, disponibilidade e natureza compatíveis. */
  Set<UUID> compatible(
      UUID userId, RecurringReferences.Snapshot snapshot, Collection<TransactionFact> facts) {
    if (facts.isEmpty()) {
      return Set.of();
    }
    Set<UUID> ids = new HashSet<>();
    facts.forEach(fact -> ids.add(fact.id()));
    InvoiceReportingService.SettlementNature settlement =
        invoiceReportingService.settlementNature(userId, ids);
    Set<UUID> investmentFlows = investmentFlows(userId, snapshot, facts);

    Set<UUID> compatible = new HashSet<>();
    for (TransactionFact fact : facts) {
      AccountView account = snapshot.accounts().get(fact.accountId());
      if (account == null
          || !fact.effective()
          || !(fact.type().equals("DEBIT") || fact.type().equals("CREDIT"))
          || fact.reconciliationState().equals("MATCHED")
          || fact.amount() == null
          || fact.amount().signum() == 0
          || fact.cardPaymentSignal()
          || settlement.paymentSourceTransactions().contains(fact.id())
          || settlement.aggregatedPlanOrigins().contains(fact.id())
          || investmentFlows.contains(fact.id())) {
        continue;
      }
      CategoryView category =
          fact.categoryId() == null ? null : snapshot.categories().get(fact.categoryId());
      String kind = category == null ? null : category.kind();
      boolean card = "CREDIT".equals(account.type());
      boolean incoming = fact.amount().signum() > 0;
      if ("TRANSFER".equals(kind)
          // Entrada em cartão é crédito ou estorno, nunca receita.
          || card && incoming
          || !card && fact.internalTransferSignal()
          // Crédito em conta de investimento sem natureza de receita é aporte.
          || account.investmentAccount() && incoming && !"INCOME".equals(kind)) {
        continue;
      }
      compatible.add(fact.id());
    }
    return compatible;
  }

  static RecurringMatchingPolicy.Entry entry(TransactionFact fact, Set<UUID> compatible) {
    return new RecurringMatchingPolicy.Entry(
        fact.accountId(),
        fact.currency(),
        fact.amount(),
        fact.postedOn(),
        compatible.contains(fact.id()));
  }

  private Set<UUID> investmentFlows(
      UUID userId, RecurringReferences.Snapshot snapshot, Collection<TransactionFact> facts) {
    if (snapshot.accounts().values().stream().noneMatch(AccountView::investmentAccount)) {
      return Set.of();
    }
    List<LocalDate> dates = facts.stream().map(TransactionFact::postedOn).sorted().toList();
    Set<UUID> flows = new HashSet<>();
    LocalDate from = dates.getFirst();
    // O relatório de aportes aceita no máximo um ano por consulta.
    while (!from.isAfter(dates.getLast())) {
      LocalDate to = from.plusDays(FLOW_WINDOW_DAYS);
      investmentContributionService
          .contributions(userId, from, to, null)
          .flows()
          .forEach(
              flow -> {
                if (flow.transactionId() != null) {
                  flows.add(flow.transactionId());
                }
              });
      LocalDate next = to.plusDays(1);
      from = dates.stream().filter(date -> !date.isBefore(next)).findFirst().orElse(null);
      if (from == null) {
        break;
      }
    }
    return flows;
  }
}
