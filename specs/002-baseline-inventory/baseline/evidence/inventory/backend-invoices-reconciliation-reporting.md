# Inventário — backend `invoices`, `reconciliation`, `reporting`

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura de código/testes) — `observed`
**Referências**: FR-003, FR-004, FR-009; US1 AC1

## `invoices`

| Item | Caminho | Observação |
| --- | --- | --- |
| Entidades | `invoices/domain/{Invoice,InvoiceItem,InvoicePayment,InvoiceItemCorrection,ProviderBill,ProviderBillPayment}.java` | Tabelas homônimas; Bill é a fonte oficial do provedor |
| Enums | `InvoiceStatus`, `InvoiceSource`, `InvoiceItemKind`, `InvoiceItemSource`, `InvoicePaymentSource`, `InvoicePaymentStatus`, `ReportingEffect` | Estados e efeito em relatórios |
| Controllers | `invoices/api/{InvoiceController,CardOverviewController}.java` | 8 endpoints de fatura/itens/pagamento/conciliação + overview de cartões |
| Geração | `InvoiceGenerationService`, `CardCycleService`, `InstallmentService` | Ciclo do cartão, criação de fatura, parcelas |
| Saldo | `InvoiceBalanceService` | Totais, saldo devedor, crédito acumulado, status; recálculo por cartão |
| Pagamentos | `InvoicePaymentService`, `InvoicePaymentMatchListener`, `CardPaymentReconciler`, `CardPaymentClassifier` | Pagamento local e casamento com evidência do provedor |
| Itens | `InvoiceItemService`, `InvoiceMirrorListener` | Itens manuais e espelho de transação; correção/remoção |
| Conciliação | `InvoiceReconciliationService`, `PaidInvoiceGuardAdapter`, `PendingCardBackfillService`, `PaymentAllocationRepairService`, `CurrencyConversionRepairService` | Reconciliação com Bill, proteção de fatura paga, reparos |
| Bills | `ProviderBillService`, `ProviderBillImportService`, `ProviderBillImportListener` | Importação de Bills no evento `CardBillsFetchedEvent` |
| Consulta | `InvoiceQueryService`, `CardOverviewService`, `CardDebtService` | Lista/detalhe, dívida do cartão |
| Listeners | `CardProfileUpdatedListener`, `CardRecalculationListener`, `InvoicePaymentMatchListener`, `InvoiceMirrorListener`, `ProviderBillImportListener` | Reagem a eventos de perfil, lote de recálculo, match confirmado, transação e Bills |
| Migrations | `V002`, `V003`, `V004`, `V005`, `V019` | `billForecastDate`, Bills, dedup de pagamento, metadados de cartão, encargos |

Testes específicos:

- `integration/InvoiceIT.java`, `ProviderBillIT.java`, `CardCycleImportIT.java`,
  `CardOverviewIT.java`, `CardPendingReconciliationIT.java`, `FinalInvoiceIT.java`,
  `FinancialRulesIT.java`
- `unit/invoices/CardDebtServiceTest.java`
- `invoices/application/CardPaymentClassifierTest.java`

Status: `implemented`. O recálculo real ocorre em `InvoiceBalanceService` por
evento/lote; `RECALCULATE_INVOICE` (job) é vestigial — ver
[`../flows/recalculate-invoice.md`](../flows/recalculate-invoice.md).

## `reconciliation`

| Item | Caminho | Observação |
| --- | --- | --- |
| Entidade | `reconciliation/domain/InternalMatch.java` | `internal_match`, status/kind |
| Enums | `InternalMatchKind`, `InternalMatchStatus` | Tipos e decisão |
| Controller | `reconciliation/api/InternalMatchController.java` | GET lista, POST confirmar, POST rejeitar |
| Serviços | `InternalMatchService`, `InternalMatchDecisionService`, `ManualTransferMatchAdapter` | Sugestão (`CRITERIA_VERSION = "v2"`), decisão, transferência manual |
| Evento | `InternalMatchConfirmedEvent` | Consumido por `invoices` para casar pagamento |
| Porta | `transactions/application/InternalMatchPort` | Evita dependência circular |
| Migrations | `V001` (`internal_match`) | — |

Testes específicos:

- `integration/InternalMatchIT.java`
- `integration/TransferCategoryIT.java`
- `integration/CardPendingReconciliationIT.java`

Status: `implemented`. Sugestões são geradas ao fim do sync
(`PluggySyncService` chama `internalMatchService.suggest`).

## `reporting`

| Item | Caminho | Observação |
| --- | --- | --- |
| Controller | `reporting/api/DashboardController.java` | summary, categories, timeseries, `reports/entries` |
| Serviços | `ReportingService`, `DrillDownService`, `ReportEntryAssembler`, `ReportCategoryAggregator`, `ReportQueryResolver`, `MoneyAggregator` | Agregações, drill-down, resolução de filtros, soma monetária |
| Projeção | `ReportEntry`, `ReportEntryView`, `Bucket` | Entrada de relatório com `origin` |
| Sem entidade própria | — | Lê `transaction`, `invoice_item`, `invoice` |
| Regra | `ReportEntryAssembler` | Reembolso sem vínculo não reduz despesa (ADR-0001) |
| Migrations | `V001` (tabelas lidas) | — |

Testes específicos:

- `integration/DashboardIT.java`, `FinalDashboardIT.java`, `QueryBudgetIT.java`
- `integration/FinancialRulesIT.java`, `FinalFinancialRulesIT.java`

Status: `implemented`. Não há evento/listener próprio; é leitura síncrona.

## Observações

- `ProviderBillImportListener` é o único ponto que usa `CardBillsFetchedEvent`
  para importar Bills; a falha de Bills não apaga dados locais.
- `InvoiceMirrorListener` mantém o item espelho idempotente por transação.
- `reconciliation` depende de `transactions` apenas pela porta
  `InternalMatchPort`, preservando a fronteira modular
  (`ModuleBoundaryTest`).
