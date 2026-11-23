# Inventário — OpenAPI (64 paths / 87 operações)

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura do contrato e dos controllers) — `observed`
**Referências**: FR-003, FR-010; US1 AC1

## Contagem verificada

- Contrato: `specs/001-finance/contracts/openapi.yaml`, OpenAPI `3.1.0`,
  `Delta Finance API 1.0.0`.
- 64 paths e 87 operações (script `yaml.safe_load` + contagem de métodos).
- 21 classes `*Controller` expõem 87 handlers com prefixo `/api/v1`.
- Nenhuma operação do contrato ficou sem controller correspondente.

## Mapeamento

Cada linha mapeia uma operação para o controller e para a entrada de inventário
que descreve o domínio. Não há lacuna de implementação para operação publicada;
divergências de contrato estão listadas ao final.

| # | Método | Path | operationId | Tag | Controller | Entrada |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `GET` | `/auth/csrf` | `getAuthCsrf` | Auth | auth / AuthController | INV-001 |
| 2 | `POST` | `/auth/register` | `postAuthRegister` | Auth | auth / AuthController | INV-001 |
| 3 | `POST` | `/auth/login` | `postAuthLogin` | Auth | auth / AuthController | INV-001 |
| 4 | `POST` | `/auth/logout` | `postAuthLogout` | Auth | auth / AuthController | INV-001 |
| 5 | `GET` | `/auth/me` | `getAuthMe` | Auth | auth / AuthController | INV-001 |
| 6 | `PUT` | `/auth/password` | `putAuthPassword` | Auth | auth / AuthController | INV-001 |
| 7 | `GET` | `/integrations/pluggy` | `getIntegrationsPluggy` | Integrations | integrations / IntegrationController | INV-008 |
| 8 | `PUT` | `/integrations/pluggy` | `putIntegrationsPluggy` | Integrations | integrations / IntegrationController | INV-008 |
| 9 | `DELETE` | `/integrations/pluggy` | `deleteIntegrationsPluggy` | Integrations | privacy / PrivacyController | INV-015 |
| 10 | `POST` | `/integrations/pluggy/validate` | `postIntegrationsPluggyValidate` | Integrations | integrations / IntegrationController | INV-008 |
| 11 | `GET` | `/connections` | `getConnections` | Connections | connections / ConnectionController, SyncController | INV-007 |
| 12 | `POST` | `/connections` | `postConnections` | Connections | connections / ConnectionController, SyncController | INV-007 |
| 13 | `PATCH` | `/connections/{id}` | `patchConnectionsId` | Connections | connections / ConnectionController, SyncController | INV-007 |
| 14 | `DELETE` | `/connections/{id}` | `deleteConnectionsId` | Connections | connections / ConnectionController, SyncController | INV-007 |
| 15 | `PUT` | `/connections/{id}/display-name` | `putConnectionsIdDisplayName` | Connections | connections / ConnectionController, SyncController | INV-007 |
| 16 | `DELETE` | `/connections/{id}/display-name` | `deleteConnectionsIdDisplayName` | Connections | connections / ConnectionController, SyncController | INV-007 |
| 17 | `PUT` | `/connections/{id}/reserved-balance-treatment` | `putConnectionsIdReservedBalanceTreatment` | Connections | connections / ConnectionController, SyncController | INV-007 |
| 18 | `POST` | `/connections/{id}/sync` | `postConnectionsIdSync` | Connections | connections / ConnectionController, SyncController | INV-007 |
| 19 | `GET` | `/accounts` | `getAccounts` | Accounts | accounts / AccountController et al. | INV-004 |
| 20 | `POST` | `/accounts` | `postAccounts` | Accounts | accounts / AccountController et al. | INV-004 |
| 21 | `GET` | `/accounts/{id}` | `getAccountsId` | Accounts | accounts / AccountController et al. | INV-004 |
| 22 | `PATCH` | `/accounts/{id}` | `patchAccountsId` | Accounts | accounts / AccountController et al. | INV-004 |
| 23 | `PUT` | `/accounts/{id}/display-name` | `putAccountsIdDisplayName` | Accounts | accounts / AccountController et al. | INV-004 |
| 24 | `DELETE` | `/accounts/{id}/display-name` | `deleteAccountsIdDisplayName` | Accounts | accounts / AccountController et al. | INV-004 |
| 25 | `PUT` | `/accounts/{id}/investment` | `putAccountsIdInvestment` | Accounts | accounts / AccountController et al. | INV-004 |
| 26 | `GET` | `/accounts/{id}/reserved-balances` | `getAccountsIdReservedBalances` | Accounts | accounts / AccountController et al. | INV-004 |
| 27 | `PUT` | `/accounts/{id}/reserved-balance-treatment` | `putAccountsIdReservedBalanceTreatment` | Accounts | accounts / AccountController et al. | INV-004 |
| 28 | `PUT` | `/reserved-balances/{id}/display-name` | `putReservedBalancesIdDisplayName` | Accounts | accounts / AccountController et al. | INV-004 |
| 29 | `DELETE` | `/reserved-balances/{id}/display-name` | `deleteReservedBalancesIdDisplayName` | Accounts | accounts / AccountController et al. | INV-004 |
| 30 | `GET` | `/cards/overview` | `getCardsOverview` | Invoices | invoices / CardOverviewController | INV-009 |
| 31 | `PUT` | `/cards/{accountId}/profile` | `putCardsAccountIdProfile` | Accounts | accounts / CardProfileController | INV-004 |
| 32 | `GET` | `/transactions` | `getTransactions` | Transactions | transactions / TransactionController, ManualTransactionController | INV-005 |
| 33 | `POST` | `/transactions` | `postTransactions` | Transactions | transactions / TransactionController, ManualTransactionController | INV-005 |
| 34 | `PATCH` | `/transactions/{id}` | `patchTransactionsId` | Transactions | transactions / TransactionController, ManualTransactionController | INV-005 |
| 35 | `DELETE` | `/transactions/{id}` | `deleteTransactionsId` | Transactions | transactions / TransactionController, ManualTransactionController | INV-005 |
| 36 | `GET` | `/categories` | `getCategories` | Categories | categories / CategoryController | INV-006 |
| 37 | `POST` | `/categories` | `postCategories` | Categories | categories / CategoryController | INV-006 |
| 38 | `PATCH` | `/categories/{id}` | `patchCategoriesId` | Categories | categories / CategoryController | INV-006 |
| 39 | `DELETE` | `/categories/{id}` | `deleteCategoriesId` | Categories | categories / CategoryController | INV-006 |
| 40 | `GET` | `/cards/{accountId}/invoices` | `getCardsAccountIdInvoices` | Invoices | invoices / InvoiceController | INV-009 |
| 41 | `GET` | `/invoices/{id}` | `getInvoicesId` | Invoices | invoices / InvoiceController | INV-009 |
| 42 | `POST` | `/invoices/{id}/reconcile-provider` | `postInvoicesIdReconcileProvider` | Invoices | invoices / InvoiceController | INV-009 |
| 43 | `POST` | `/invoices/{id}/items` | `postInvoicesIdItems` | Invoices | invoices / InvoiceController | INV-009 |
| 44 | `PATCH` | `/invoice-items/{id}` | `patchInvoiceItemsId` | Invoices | invoices / InvoiceController | INV-009 |
| 45 | `DELETE` | `/invoice-items/{id}` | `deleteInvoiceItemsId` | Invoices | invoices / InvoiceController | INV-009 |
| 46 | `GET` | `/invoice-items/{id}/corrections` | `getInvoiceItemsIdCorrections` | Invoices | invoices / InvoiceController | INV-009 |
| 47 | `POST` | `/invoices/{id}/payments` | `postInvoicesIdPayments` | Invoices | invoices / InvoiceController | INV-009 |
| 48 | `GET` | `/internal-matches` | `getInternalMatches` | Reconciliation | reconciliation / InternalMatchController | INV-010 |
| 49 | `POST` | `/internal-matches/{id}/confirm` | `postInternalMatchesIdConfirm` | Reconciliation | reconciliation / InternalMatchController | INV-010 |
| 50 | `POST` | `/internal-matches/{id}/reject` | `postInternalMatchesIdReject` | Reconciliation | reconciliation / InternalMatchController | INV-010 |
| 51 | `GET` | `/dashboard/summary` | `getDashboardSummary` | Dashboard | reporting / DashboardController | INV-011 |
| 52 | `GET` | `/dashboard/categories` | `getDashboardCategories` | Dashboard | reporting / DashboardController | INV-011 |
| 53 | `GET` | `/dashboard/timeseries` | `getDashboardTimeseries` | Dashboard | reporting / DashboardController | INV-011 |
| 54 | `GET` | `/reports/entries` | `getReportsEntries` | Reports | reporting / DashboardController | INV-011 |
| 55 | `GET` | `/sync/status` | `getSyncStatus` | Sync | connections / ConnectionController, SyncController | INV-007 |
| 56 | `GET` | `/sync/runs` | `getSyncRuns` | Sync | connections / ConnectionController, SyncController | INV-007 |
| 57 | `GET` | `/me/export` | `getMeExport` | Privacy | privacy / PrivacyController | INV-015 |
| 58 | `POST` | `/me/delete` | `postMeDelete` | Privacy | privacy / PrivacyController | INV-015 |
| 59 | `GET` | `/investments/overview` | `getInvestmentsOverview` | Investments | investments / InvestmentDashboardController, InvestmentCommandController | INV-012 |
| 60 | `GET` | `/investments/holdings` | `getInvestmentsHoldings` | Investments | investments / InvestmentDashboardController, InvestmentCommandController | INV-012 |
| 61 | `GET` | `/investments/holdings/{id}` | `getInvestmentsHoldingsId` | Investments | investments / InvestmentDashboardController, InvestmentCommandController | INV-012 |
| 62 | `GET` | `/investments/sources` | `getInvestmentsSources` | Investments | investments / InvestmentDashboardController, InvestmentCommandController | INV-012 |
| 63 | `GET` | `/investments/contributions` | `getInvestmentsContributions` | Investments | investments / InvestmentDashboardController, InvestmentCommandController | INV-012 |
| 64 | `GET` | `/investments/income` | `getInvestmentsIncome` | Investments | investments / InvestmentDashboardController, InvestmentCommandController | INV-012 |
| 65 | `POST` | `/investments/income` | `postInvestmentsIncome` | Investments | investments / InvestmentDashboardController, InvestmentCommandController | INV-012 |
| 66 | `PATCH` | `/investments/income/{id}` | `patchInvestmentsIncomeId` | Investments | investments / InvestmentDashboardController, InvestmentCommandController | INV-012 |
| 67 | `DELETE` | `/investments/income/{id}` | `deleteInvestmentsIncomeId` | Investments | investments / InvestmentDashboardController, InvestmentCommandController | INV-012 |
| 68 | `PATCH` | `/investments/holdings/{id}/cost-basis` | `patchInvestmentsHoldingsIdCostBasis` | Investments | investments / InvestmentDashboardController, InvestmentCommandController | INV-012 |
| 69 | `PATCH` | `/investments/holdings/{id}/asset-class` | `patchInvestmentsHoldingsIdAssetClass` | Investments | investments / InvestmentDashboardController, InvestmentCommandController | INV-012 |
| 70 | `GET` | `/wealth/overview` | `getWealthOverview` | Wealth | wealth / WealthController | INV-013 |
| 71 | `GET` | `/wealth/history` | `getWealthHistory` | Wealth | wealth / WealthController | INV-013 |
| 72 | `POST` | `/wealth/history` | `postWealthHistory` | Wealth | wealth / WealthController | INV-013 |
| 73 | `GET` | `/wealth/history/{id}` | `getWealthHistoryId` | Wealth | wealth / WealthController | INV-013 |
| 74 | `GET` | `/wealth/reserved-balances/{id}/history` | `getWealthReservedBalancesIdHistory` | Wealth | wealth / WealthController | INV-013 |
| 75 | `GET` | `/investments/history` | `getInvestmentsHistory` | Investments | wealth / InvestmentHistoryController | INV-013 |
| 76 | `GET` | `/wealth/manual-items` | `getWealthManualItems` | Wealth | wealth / WealthController | INV-013 |
| 77 | `POST` | `/wealth/manual-items` | `postWealthManualItems` | Wealth | wealth / WealthController | INV-013 |
| 78 | `GET` | `/wealth/manual-items/{id}` | `getWealthManualItemsId` | Wealth | wealth / WealthController | INV-013 |
| 79 | `PATCH` | `/wealth/manual-items/{id}` | `patchWealthManualItemsId` | Wealth | wealth / WealthController | INV-013 |
| 80 | `DELETE` | `/wealth/manual-items/{id}` | `deleteWealthManualItemsId` | Wealth | wealth / WealthController | INV-013 |
| 81 | `GET` | `/goals` | `getGoals` | Goals | goals / GoalController | INV-014 |
| 82 | `POST` | `/goals` | `postGoals` | Goals | goals / GoalController | INV-014 |
| 83 | `GET` | `/goals/{id}` | `getGoalsId` | Goals | goals / GoalController | INV-014 |
| 84 | `PATCH` | `/goals/{id}` | `patchGoalsId` | Goals | goals / GoalController | INV-014 |
| 85 | `DELETE` | `/goals/{id}` | `deleteGoalsId` | Goals | goals / GoalController | INV-014 |
| 86 | `POST` | `/goals/{id}/status` | `postGoalsIdStatus` | Goals | goals / GoalController | INV-014 |
| 87 | `GET` | `/goals/{id}/progress` | `getGoalsIdProgress` | Goals | goals / GoalController | INV-014 |

## Divergências e lacunas

| Item | Observação | Classe |
| --- | --- | --- |
| `DELETE /integrations/pluggy` | Declarado no contrato e implementado em `PrivacyController` (não em `IntegrationController`) | `observed` |
| Prefixo real | O contrato declara paths sem `/api/v1`; todos os controllers usam `/api/v1`. O prefixo é aplicado no servidor/geração, não é divergência de operação | `observed` |
| `RECALCULATE_INVOICE` | Não é operação da API; é tipo de job sem enfileiramento — ver fluxo | `observed` |
| Contrato gerado | `client/src/lib/api/schema.d.ts` deve permanecer idêntico ao gerado por `npm run openapi:types` | verificado em T058 |

## Regra de manutenção

Toda nova operação deve entrar neste inventário, no OpenAPI e no cliente gerado.
A F00 não alterou o contrato nem o arquivo gerado.
