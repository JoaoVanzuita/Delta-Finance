# Inventário — backend `investments`, `wealth`, `goals`, `privacy`, `maintenance`

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura de código/testes) — `observed`
**Referências**: FR-003, FR-004, FR-009; US1 AC1

## `investments`

| Item | Caminho | Observação |
| --- | --- | --- |
| Entidades | `investments/domain/{ProviderInvestment,ProviderInvestmentTransaction,ProviderInvestmentSync,InvestmentIncome}.java` | `provider_investment`, `provider_investment_transaction`, `provider_investment_sync`, `investment_income` |
| Enums | `InvestmentBroker`, `ProviderInvestmentScope` | Corretora/escopo |
| Controllers | `investments/api/{InvestmentDashboardController,InvestmentCommandController}.java` | 6 GET + 5 comandos (renda, custo, classe) |
| Importação | `InvestmentImportService` | Importa investimentos sem invalidar contas/transações em caso de falha |
| Consulta | `InvestmentQueryService` | Overview, holdings, fonte, renda |
| Comandos | `InvestmentCommandService` | Custo e classe do ativo |
| Renda | `InvestmentIncomeService` | CRUD de renda manual |
| Aportes | `InvestmentContributionService` | Série de aportes por período |
| Migrations | `V006`, `V007`, `V008`, `V009` | Provider investments, renda, flag de patrimônio, remoção de posição manual |

Testes específicos:

- `integration/InvestmentImportIT.java`, `InvestmentDashboardIT.java`,
  `InvestmentIncomeIT.java`, `InvestmentContributionIT.java`

Status: `implemented`. Recomendações de investimento não existem
(`NoAdvice.test.tsx` no frontend).

## `wealth`

| Item | Caminho | Observação |
| --- | --- | --- |
| Entidades | `wealth/domain/{WealthSnapshot,WealthSnapshotItem,ManualAssetLiability}.java` | `wealth_snapshot`, `wealth_snapshot_item`, `manual_asset_liability` |
| Enums | `SnapshotTrigger` (`SCHEDULED`/`MANUAL`), `WealthCompleteness`, `WealthSourceType`, `ManualItemKind` | — |
| Controllers | `wealth/api/{WealthController,InvestmentHistoryController}.java` | 10 endpoints de patrimônio + histórico de investimentos |
| Serviço | `WealthService` | Overview e itens manuais |
| Snapshots | `WealthSnapshotService`, `WealthSnapshotJob`, `WealthSnapshotRetentionJob` | Captura mensal agendada (`cron 0 10 0 1 * *`), manual, histórico e retenção |
| Migrations | `V011`, `V016`, `V017` | Snapshots, saldo reservado, tratamento de reserva por conexão |

Testes específicos:

- `integration/WealthIT.java`, `WealthSnapshotIT.java`, `RetentionJobIT.java`

Status: `implemented`. Snapshot não calcula rentabilidade/retorno (FR da spec
base).

## `goals`

| Item | Caminho | Observação |
| --- | --- | --- |
| Entidades | `goals/domain/{FinancialGoal,GoalAllocation,GoalProgressSnapshot}.java` | `financial_goal`, `goal_allocation`, `goal_progress_snapshot` |
| Enums | `GoalType`, `GoalStatus`, `AllocationMode`, `AllocationSourceType` | — |
| Controller | `goals/api/GoalController.java` | 7 endpoints |
| Serviços | `GoalService`, `GoalProgressService`, `GoalProgressRule` | CRUD, avaliação de progresso, regra de alocação |
| Migrations | `V001` | Tabelas de metas |

Testes específicos:

- `integration/GoalsIT.java`
- `unit/goals/GoalProgressServiceTest.java`

Status: `implemented`.

## `privacy`

| Item | Caminho | Observação |
| --- | --- | --- |
| Controller | `privacy/api/PrivacyController.java` | `GET /me/export`, `POST /me/delete`, `DELETE /integrations/pluggy` |
| Exportação | `ExportService`, `ExportDatasetCatalog`, `ExportDataset` | Exporta datasets do usuário em ZIP |
| Exclusão | `AccountDeletionService` | Exige confirmação, audita, remove dados do usuário |
| Desconexão | `DisconnectService` | Desconecta integração, opcionalmente apaga histórico |
| Retenção | `RetentionJob` | `@Scheduled`; purga dados expirados |
| Sem entidade própria | — | Opera sobre tabelas dos outros módulos |

Testes específicos:

- `integration/ExportIT.java`, `RetentionJobIT.java`, `AccountLifecycleIT.java`,
  `FinalIsolationIT.java`, `IsolationIT.java`

Status: `implemented`. Nenhum dado real é usado nos testes.

## `maintenance`

| Item | Caminho | Observação |
| --- | --- | --- |
| Runners | `CategoryConsolidationRunner`, `InvestmentCategoryRenameRunner`, `PaymentAllocationRepairRunner`, `PendingCardBackfillRunner`, `PendingDuplicateCleanupRunner`, `SalaryCategoryBackfillRunner`, `CardPaymentCategoryBackfillRunner`, `CurrencyConversionRepairRunner` | Operações de backfill/reparo, ativadas por configuração/CLI |
| Sem controller/entidade | — | Orquestram serviços existentes |

Testes específicos: cobertos indiretamente por `CardPendingReconciliationIT`,
`FinancialRulesIT` e `FinalFinancialRulesIT`.

Status: `implemented` como operações de manutenção; não é feature de usuário.

## Observações

- Todos os módulos filtram por `userId`; a evidência de isolamento está em
  `IsolationIT`/`FinalIsolationIT`.
- Nenhuma funcionalidade de orçamento ou recorrência foi encontrada nesses
  módulos (ver busca em [`search-budget-recurrence.md`](./search-budget-recurrence.md)).
