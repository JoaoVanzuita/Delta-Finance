# Invariantes — relatórios, multi-moeda, pendentes, reembolsos e agregações

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (código/testes) — `observed`
**Referências**: FR-014, FR-015; US3 AC1, US3 AC3

| ID | Status | Evidência | Teste | Risco | Extensão |
| --- | --- | --- | --- | --- | --- |
| `INV-FIN-004` | `covered` | `ReportingService` (summary/categories/timeseries/entries compartilham projeção); `DrillDownService` delega | `FinalInvoiceIT.resumoCategoriasSerieEEntriesUsamAMesmaProjecao`, `DashboardIT`, `FinalDashboardIT` | Filtro/paginação divergente quebra igualdade total↔drill-down | `ReportingService`, `DrillDownService` |
| `INV-FIN-006` | `covered` | `ReportingService`/`TransactionQueryService` excluem `PENDING`; pendentes expostos separadamente (`pendingCount` etc.) | `InvoiceIT.transacaoPendente...`, `SyncRecoveryIT.pendingViraPostedNoMesmoRegistro`, `DashboardIT` | Pendente compor total ou virar duplicata | `ReportQueryResolver`, `ReportingService` |
| `INV-FIN-016` | `covered` | `ReportingService` ignora conta com moeda ≠ BRL (`:252`, `:274`); `GoalsIT` rejeita fonte não BRL; `WealthIT`/`InvestmentContributionIT` excluem USD | `FinancialRulesIT.moedaDiferenteDeBrlNaoEntraNosTotaisConsolidados`, `GoalsIT.recusaFonteEmMoedaDiferenteDeBrl`, `WealthIT` (USD), `InvestmentContributionIT` (USD) | Misturar moeda em agregado ou esconder motivo | `ReportingService`, `ReportQueryResolver`, `WealthService` |
| `INV-FIN-017` | `covered` | `ReportingService` soma `currentBalance` só de `BANK`/`CASH`/`WALLET` `ACTIVE`; cartões separados | `DashboardIT`, `FinalDashboardIT`, `FinancialRulesIT` | Incluir cartão/inativo ou usar saldo devedor | `ReportingService` |
| `INV-FIN-018` | `covered` | `DashboardSummaryView`/`SyncQueryService` expõem última sincronização relevante por conexão do filtro | `DashboardIT`, `FinalDashboardIT` | Usar sync global ou de conexão fora do filtro | `ReportingService`, `SyncQueryService` |
| `INV-FIN-005` | `partial` | `ReportEntryAssembler:104` (reembolso sem vínculo não reduz despesa); `RefundMatcher` | `FinalInvoiceIT.filtroQueIsolaReducaoNaoProduzDespesaNegativa`, `filtroRefundNaoIncluiJurosETarifas`, `InvoiceIT.estornoAutomatico...` | **Gap**: vínculo não tentado novamente se reembolso chega antes da compra | `RefundMatcher`, `ReportEntryAssembler` |
| `INV-FIN-024` | `covered` | `GoalProgressService.validateSourceCapacity`; `GoalAllocation` (`FIXED_AMOUNT`/`PERCENTAGE`) | `GoalsIT.multiplasMetasNaoContamOMesmoSaldoIntegralmente`, `GoalsIT.validaFontesEPercentuaisEntreMetas`, `GoalsIT.aplicaResiduoNaUltimaAlocacaoPercentualELimitaProgresso` | Somar o mesmo saldo em metas | `GoalProgressService` |

## Regras de agregação observadas

- Períodos usam `America/Sao_Paulo`, intervalos `[início, fim)`; agregações usam
  `ReportPeriod`/`Bucket`.
- `expenses` inclui compras de cartão e itens `EXPENSE_INCREASE` sem transação,
  exclui pagamento de fatura e transferência interna (FR-056).
- `periodResult = income − expenses`; não há total separado de fluxo de caixa no
  MVP.
- Drill-down inclui `TRANSACTION` e `INVOICE_ITEM` sem transação.
- `ReportEntryAssembler` normaliza origem `PROVIDER_BILL` para `IMPORTED`.

## Riscos

| ID | Risco | Próximo passo |
| --- | --- | --- |
| `RISK-004` | Divergência total↔drill-down ao adicionar filtro | Cobrir com `FinalInvoiceIT.resumoCategoriasSerieEEntriesUsamAMesmaProjecao` |
| `RISK-005` | Multi-moeda ocultar motivo em nova tela | Manter sinalização de moeda excluída |
| `RISK-006` | Reembolso `partial` (INV-FIN-005) afetar relatório | Revinculação em F01/F04 |

Nenhuma regra foi alterada.
