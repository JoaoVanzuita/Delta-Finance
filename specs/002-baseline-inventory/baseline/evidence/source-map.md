# Mapa de fontes

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Referências**: FR-003, FR-008, FR-009, FR-010, FR-024

## Backend — 16 diretórios de módulo

| Módulo | Entidades (`@Entity`) | Controllers | Serviços principais |
| --- | --- | --- | --- |
| `auth` | `AppUser` | `AuthController` | `AuthService`, `PasswordPolicy`, `LoginAttemptService`, `RegistrationRateLimiter`, `AuthAuditService`, `AssistedPasswordResetService` |
| `security` | — | — | `SecurityConfig`, `IdempotencyFilter`, `AbsoluteSessionTimeoutFilter`, `CsrfCookieFilter`, `ClientAddressResolver` |
| `shared` | — | `GlobalExceptionHandler` | `CryptoService`, `KeyRing`, `KeyRotationJob`, `AuditService`, `SyncCancellationRegistry`, `Money`, `RecalculationBatch` |
| `accounts` | `FinancialAccount`, `CardProfile`, `ReservedBalance` | `AccountController`, `ManualAccountController`, `CardProfileController`, `ReservedBalanceController` | `AccountQueryService`, `AccountImportService`, `AccountBalanceService`, `ManualAccountService`, `CardProfileService`, `ReservedBalance*` |
| `transactions` | `Transaction`, `TransactionCorrection`, `ExternalIdentityHistory` | `TransactionController`, `ManualTransactionController` | `TransactionImportService`, `TransactionQueryService`, `TransactionCorrectionService`, `ManualTransactionService`, `RefundMatcher`, `ImportCategoryResolver` |
| `categories` | `Category` | `CategoryController` | `CategoryService`, `CategoryTaxonomy`, `CategoryConsolidationService`, `InvestmentCategoryRenameService` |
| `connections` | `PluggyConnection`, `SyncJob`, `SyncRun` | `ConnectionController`, `SyncController` | `PluggySyncService`, `SyncJobService`, `SyncScheduler`, `SyncStateService`, `SyncQueryService`, `ConnectionService`, `ItemReconciliationService` |
| `integrations` | `PluggyIntegration` | `IntegrationController`, `IntegrationExceptionHandler` | `IntegrationService`, `PluggyAuthClient`, `PluggyDataClient`, `ApiKeyCache`, `PluggyRateLimiter` |
| `invoices` | `Invoice`, `InvoiceItem`, `InvoicePayment`, `InvoiceItemCorrection`, `ProviderBill`, `ProviderBillPayment` | `InvoiceController`, `CardOverviewController` | `InvoiceBalanceService`, `InvoiceGenerationService`, `InvoiceQueryService`, `InvoiceItemService`, `InvoicePaymentService`, `InvoiceReconciliationService`, `ProviderBillService`, `CardCycleService`, `CardDebtService`, `InstallmentService` |
| `reconciliation` | `InternalMatch` | `InternalMatchController` | `InternalMatchService`, `InternalMatchDecisionService`, `ManualTransferMatchAdapter` |
| `reporting` | — | `DashboardController` | `ReportingService`, `DrillDownService`, `ReportEntryAssembler`, `ReportCategoryAggregator`, `ReportQueryResolver`, `MoneyAggregator` |
| `investments` | `ProviderInvestment`, `ProviderInvestmentTransaction`, `ProviderInvestmentSync`, `InvestmentIncome` | `InvestmentDashboardController`, `InvestmentCommandController` | `InvestmentImportService`, `InvestmentQueryService`, `InvestmentCommandService`, `InvestmentIncomeService`, `InvestmentContributionService` |
| `wealth` | `WealthSnapshot`, `WealthSnapshotItem`, `ManualAssetLiability` | `WealthController`, `InvestmentHistoryController` | `WealthService`, `WealthSnapshotService`, `WealthSnapshotJob`, `WealthSnapshotRetentionJob` |
| `goals` | `FinancialGoal`, `GoalAllocation`, `GoalProgressSnapshot` | `GoalController` | `GoalService`, `GoalProgressService`, `GoalProgressRule` |
| `privacy` | — | `PrivacyController` | `ExportService`, `AccountDeletionService`, `DisconnectService`, `RetentionJob`, `ExportDatasetCatalog` |
| `maintenance` | — | — | 8 runners de backfill/reparo (`*Runner`) |

## Frontend — 14 áreas de feature + composição

| Área | Caminho | Conteúdo |
| --- | --- | --- |
| Rotas/layout | `client/src/app/` | `router.tsx`, `layouts.tsx`, `lazy-pages.ts`, `ProtectedRoute`, `ThemeProvider` |
| Layout | `client/src/components/layout/` | `AppShell`, `PublicLayout`, `SettingsLayout`, navegação |
| UI | `client/src/components/ui/` | botões, diálogos, drawers, fields, estados |
| `accounts` | `client/src/features/accounts/` | lista, detalhe, conta manual, saldos reservados |
| `auth` | `client/src/features/auth/` | login, cadastro, sessão, configurações da conta |
| `cards` | `client/src/features/cards/` | lista e detalhe de cartão |
| `categories` | `client/src/features/categories/` | lista, edição e desativação |
| `dashboard` | `client/src/features/dashboard/` | resumo, gráficos, drill-down |
| `goals` | `client/src/features/goals/` | metas e histórico |
| `integration` | `client/src/features/integration/` | conexões e status de sync |
| `investments` | `client/src/features/investments/` | dashboard, posições, renda, aportes |
| `invoices` | `client/src/features/invoices/` | lista, detalhe, itens, pagamento, conciliação |
| `privacy` | `client/src/features/privacy/` | exportação, exclusão, desconexão |
| `reconciliation` | `client/src/features/reconciliation/` | movimentos internos |
| `settings` | `client/src/features/settings/` | preferências e shell de configurações |
| `transactions` | `client/src/features/transactions/` | lista, detalhe, correção, lançamento manual |
| `wealth` | `client/src/features/wealth/` | overview, histórico, itens manuais |
| Lib | `client/src/lib/` | `api/`, `query-keys.ts`, `invalidation.ts`, `format/`, `theme/`, `donut.ts` |

## API

- `specs/001-finance/contracts/openapi.yaml` — OpenAPI 3.1.0, `Delta Finance API 1.0.0`, 64 paths, 87 operações.
- Contrato gerado: `client/src/lib/api/schema.d.ts` (gerado por `npm run openapi:types`).
- Cliente: `client/src/lib/api/client.ts`, `domains/*.ts`.

## Migrations

`server/src/main/resources/db/migration/` — V001–V019 (19 arquivos + README).
`V001__baseline.sql` consolida 26 tabelas base.

## Testes

- Backend: `server/src/test/java/com/deltafinance` — 81 arquivos (`unit/`, `integration/`, `api/`, `architecture/`, `security/`, `support/`, `perf/`).
- Frontend: `client/src/**/__tests__` — 43 arquivos Vitest/Testing Library.
- E2E: `client/e2e/` — 15 specs Playwright + `auditRoutes.ts` (27 rotas).
- Harness visual: `client/screenshots/` — `captures.ts` (59 entradas), `db.ts`, `mockApi.ts`.

## CI

`.github/workflows/ci.yml`, `security.yml`, `release.yml`.

## Documentação

`docs/` — arquitetura, operação, segurança, acessibilidade, features, telas,
checklists, runbooks, roadmap, reviews e planos. `docs/adr/` **não existe**
(referências a ADR-0001/0004/0005 em documentos e código — lacuna registrada).

## Configuração

`.env.example`, `compose.yaml`, `compose.dev.yaml`, `compose.release.yaml`,
`server/src/main/resources/application*.yml`, `client/vite.config.*`,
`client/playwright.config.*`, `client/playwright.screenshots.config.ts`.
