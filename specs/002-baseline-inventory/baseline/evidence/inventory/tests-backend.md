# Inventário — testes backend

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura) — `observed`
**Referências**: FR-003, FR-009, FR-022; US1 AC1

## Contagem

- 81 arquivos Java em `server/src/test/java/com/deltafinance`.
- 347 métodos `@Test` + 8 regras `@ArchTest` (`ModuleBoundaryTest`) no commit
  registrado, totalizando 355 testes executados.
- 7 arquivos de suporte (`support/`) não contêm testes próprios.
- 1 `perf/PerfDataSeeder.java` (utilitário, sem teste).

## Suíte → domínio → evidência

| Suíte | Arquivos | Testes | Domínio |
| --- | --- | --- | --- |
| `unit/` | 16 | 62 | Criptografia, auth, dinheiro, segurança, integração, categorias, faturas, transações, sync, recálculo, metas |
| `api/` | 2 | 23 | Auth e Integração (MockMvc) |
| `security/` | 1 | 3 | Filtro de idempotência |
| `invoices/application/` | 1 | 3 | Classificador de pagamento |
| `architecture/` | 1 | 0 (regras ArchUnit) | Fronteiras de módulo |
| `integration/` | 57 | 253 | Fluxos completos com PostgreSQL/Testcontainers + `PluggyStub` |

## Detalhe por arquivo

| Arquivo | Testes | Domínio relacionado |
| --- | --- | --- |
| `unit/crypto/CryptoServiceTest.java` | 7 | `shared/crypto` |
| `unit/crypto/EncryptedValueReaderTest.java` | 4 | `shared/crypto` |
| `unit/crypto/IndexHmacServiceTest.java` | 6 | `shared/crypto` |
| `unit/auth/PasswordPolicyTest.java` | 7 | `auth` |
| `unit/auth/RegistrationRateLimiterTest.java` | 2 | `auth` |
| `unit/money/MoneyJsonModuleTest.java` | 2 | `shared/money` |
| `unit/money/MoneyTest.java` | 4 | `shared/money` |
| `unit/security/ClientAddressResolverTest.java` | 6 | `security` |
| `unit/integrations/PluggyDataClientTest.java` | 3 | `integrations` |
| `unit/categories/CategoryTaxonomyTest.java` | 10 | `categories` |
| `unit/invoices/CardDebtServiceTest.java` | 6 | `invoices` |
| `unit/transactions/TransactionMetadataTest.java` | 4 | `transactions` |
| `unit/connections/SyncJobTest.java` | 2 | `connections` |
| `unit/recalculation/RecalculationBatchTest.java` | 4 | `shared/recalculation` |
| `unit/goals/GoalProgressServiceTest.java` | 1 | `goals` |
| `api/AuthApiTest.java` | 15 | `auth` |
| `api/IntegrationApiTest.java` | 8 | `integrations` |
| `security/IdempotencyFilterTest.java` | 3 | `security` |
| `invoices/application/CardPaymentClassifierTest.java` | 3 | `invoices` |
| `architecture/ModuleBoundaryTest.java` | 0 | ArchUnit: fronteiras entre módulos |
| `integration/AccountLifecycleIT.java` | 2 | `accounts`/`privacy` |
| `integration/AccountReconciliationIT.java` | 2 | `accounts`/`reconciliation` |
| `integration/AuthSessionIT.java` | 13 | `auth`/`security` |
| `integration/BackupRestoreIT.java` | 1 | operação/schema |
| `integration/CardCycleImportIT.java` | 2 | `invoices` |
| `integration/CardOverviewIT.java` | 4 | `invoices` |
| `integration/CardPendingReconciliationIT.java` | 1 | `invoices`/`reconciliation` |
| `integration/ConnectionLimitIT.java` | 1 | `connections`/`integrations` |
| `integration/ConnectionRemovalIT.java` | 2 | `connections`/`accounts` |
| `integration/ConnectionStateIT.java` | 1 | `connections` |
| `integration/ContractSurfaceIT.java` | 1 | contrato/API |
| `integration/CredentialLifecycleIT.java` | 3 | `integrations` |
| `integration/DashboardIT.java` | 9 | `reporting` |
| `integration/DisplayNameIT.java` | 7 | `accounts`/`connections` |
| `integration/ExportIT.java` | 1 | `privacy` |
| `integration/FinalDashboardIT.java` | 1 | `reporting` |
| `integration/FinalFinancialRulesIT.java` | 2 | regras financeiras |
| `integration/FinalInvoiceIT.java` | 7 | `invoices` |
| `integration/FinalIsolationIT.java` | 1 | isolamento por usuário |
| `integration/FinancialRulesIT.java` | 4 | regras financeiras |
| `integration/GoalsIT.java` | 14 | `goals` |
| `integration/IdempotencyIT.java` | 10 | `security`/transações |
| `integration/ImportIntegrityIT.java` | 5 | importação |
| `integration/InternalMatchIT.java` | 11 | `reconciliation` |
| `integration/InvestmentContributionIT.java` | 5 | `investments` |
| `integration/InvestmentDashboardIT.java` | 6 | `investments` |
| `integration/InvestmentImportIT.java` | 8 | `investments` |
| `integration/InvestmentIncomeIT.java` | 5 | `investments` |
| `integration/InvoiceIT.java` | 29 | `invoices` |
| `integration/IsolationIT.java` | 8 | isolamento por usuário |
| `integration/ItemIdChangeIT.java` | 2 | `integrations`/`connections` |
| `integration/KeyRotationIT.java` | 1 | `shared/crypto` |
| `integration/LanHttpSecurityIT.java` | 1 | `security` |
| `integration/ManualEntriesIT.java` | 9 | `transactions` |
| `integration/MigrationIT.java` | 6 | migrations |
| `integration/PasswordResetIT.java` | 2 | `auth` |
| `integration/PasswordResetNonWebIT.java` | 1 | `auth` |
| `integration/PluggyIntegrationSetupIT.java` | 8 | `integrations` |
| `integration/ProviderBillIT.java` | 3 | `invoices`/Bills |
| `integration/QueryBudgetIT.java` | 2 | performance de leitura |
| `integration/RegistrationRateLimitIT.java` | 2 | `auth` |
| `integration/ReservedBalanceFallbackIT.java` | 3 | `accounts` |
| `integration/ReservedBalanceIT.java` | 1 | `accounts` |
| `integration/RetentionJobIT.java` | 1 | `privacy`/`wealth` |
| `integration/SecretHandlingIT.java` | 4 | `integrations`/`security` |
| `integration/SecurityHeadersIT.java` | 5 | `security` |
| `integration/SyncCancellationIT.java` | 4 | `connections`/`shared/sync` |
| `integration/SyncJobIT.java` | 4 | `connections` |
| `integration/SyncRecoveryIT.java` | 8 | `connections` |
| `integration/TransactionCorrectionIT.java` | 2 | `transactions` |
| `integration/TransferCategoryIT.java` | 2 | `categories`/transferência |
| `integration/WealthIT.java` | 8 | `wealth` |
| `integration/WealthSnapshotIT.java` | 2 | `wealth` |

## Suporte

| Arquivo | Uso |
| --- | --- |
| `support/PostgresTestBase.java` / `PostgresTestBaseIT.java` | Base Testcontainers/PostgreSQL |
| `support/PluggyStub.java` | Mock do provedor (`MockWebServer`) |
| `support/AuthTestClient.java` | Sessão autenticada |
| `support/TestDataFactory.java` | Dados sintéticos |
| `support/TwoUserFixture.java` | Isolamento entre dois usuários |
| `support/QueryCountingDataSourceConfig.java` | Contagem de queries |

## Observações

- Nenhum teste usa dados reais ou a Pluggy real.
- `MigrationIT` verifica que `webhook_subscription` **não** existe (divergência
  com `specs/001-finance/tasks.md`, que registra webhooks como tarefa concluída
  no passado).
- A execução da suíte está registrada em
  [`../qa/backend.md`](../qa/backend.md).
