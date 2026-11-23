# Inventário — backend `accounts`, `transactions`, `categories`

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura de código/testes) — `observed`
**Referências**: FR-003, FR-004, FR-009; US1 AC1

## `accounts`

| Item | Caminho | Observação |
| --- | --- | --- |
| Entidades | `accounts/domain/{FinancialAccount,CardProfile,ReservedBalance}.java` | Tabelas `financial_account`, `card_profile`, `reserved_balance` |
| Enums | `accounts/domain/{AccountType,AccountOrigin,AccountStatus,CardProfileSource,ReservedBalanceTreatment}.java` | Tipos BANK/CASH/WALLET/CREDIT, origem IMPORTED/MANUAL |
| Controllers | `accounts/api/{AccountController,ManualAccountController,CardProfileController,ReservedBalanceController}.java` | 12 endpoints (contas, conta manual, perfil de cartão, saldos reservados) |
| Serviços | `AccountQueryService`, `AccountImportService`, `AccountBalanceService`, `ManualAccountService`, `CardProfileService`, `AccountDisplayNameService`, `AccountInvestmentService`, `ReservedBalanceQueryService`, `ReservedBalanceDisplayNameService`, `ReservedBalanceTreatmentService` | Consulta, importação, saldo, nomes, saldos reservados |
| Eventos publicados | `accounts/application/{CardBillsFetchedEvent,CardProfileUpdatedEvent}.java` | Consumidos por `invoices` |
| Portas | `ConnectionNamePort`, `ConnectionStatusPort`, `ConnectionReservedBalanceTreatmentPort` + adapters em `connections/application` | Evita dependência circular |
| Queries | `FinancialAccountRepository`, `CardProfileRepository`, `ReservedBalanceRepository` | Todas escopadas por `userId` |

Testes específicos:

- `integration/AccountLifecycleIT.java`, `AccountReconciliationIT.java`,
  `ConnectionRemovalIT.java`, `DisplayNameIT.java`, `ReservedBalanceIT.java`,
  `ReservedBalanceFallbackIT.java`, `IsolationIT.java`, `FinalIsolationIT.java`
- `server/src/test/java/com/deltafinance/integration/MigrationIT.java` (schema)

Status: `implemented`. Saldos reservados têm migration própria (`V015`–`V017`).

## `transactions`

| Item | Caminho | Observação |
| --- | --- | --- |
| Entidades | `transactions/domain/{Transaction,TransactionCorrection,ExternalIdentityHistory}.java` | `transaction`, `transaction_correction`, `external_identity_history` |
| Enums | `TransactionType`, `TransactionStatus`, `TransactionSource`, `ReconciliationState` | Estados e origem |
| Controllers | `transactions/api/{TransactionController,ManualTransactionController}.java` | GET lista; POST/PATCH/DELETE manual |
| Serviços | `TransactionImportService`, `TransactionQueryService`, `TransactionCorrectionService`, `ManualTransactionService` | Importação, consulta, correção, lançamento manual |
| Regras | `RefundMatcher`, `ImportCategoryResolver`, `ImportTransactionRules`, `CardPaymentDescription` | Reembolso, categorização, descrição de pagamento de cartão |
| Eventos publicados | `TransactionFinancialChangedEvent`, `TransactionDeletedEvent`, `CardRecalculationRequestedEvent` | Consumidos por `invoices` |
| Deduplicação | `ExternalIdentityHistoryRepository` + `external_identity_history` | Identidade externa estável entre syncs |
| Idempotência HTTP | `security/IdempotencyFilter` + `idempotency_key` | Mutações manuais |
| Backfill | `CardPaymentCategoryBackfillService`, `SalaryCategoryBackfillService`, `PendingDuplicateCleanupService` | Manutenção de dados |
| Queries | `TransactionRepository`, `TransactionCorrectionRepository` | Filtros por usuário/conta/período |

Testes específicos:

- `integration/TransactionCorrectionIT.java`, `ManualEntriesIT.java`,
  `TransferCategoryIT.java`, `ImportIntegrityIT.java`, `FinancialRulesIT.java`,
  `FinalFinancialRulesIT.java`, `IdempotencyIT.java`, `ItemIdChangeIT.java`
- `unit/transactions/TransactionMetadataTest.java`

Status: `implemented`. `ExternalIdentityHistory` sustenta a deduplicação por
identidade externa, não por descrição/valor.

## `categories`

| Item | Caminho | Observação |
| --- | --- | --- |
| Entidade | `categories/domain/Category.java` | Tabela `category`, `CategoryKind` |
| Controller | `categories/api/CategoryController.java` | GET, POST, PATCH, DELETE |
| Serviços | `CategoryService`, `CategoryTaxonomy`, `CategoryConsolidationService`, `InvestmentCategoryRenameService` | CRUD, taxonomia predefinida, consolidação, renomeação de investimento |
| Migrations | `V018__category_predefined_key_unique.sql` | Unicidade de chave predefinida por usuário |

Testes específicos:

- `unit/categories/CategoryTaxonomyTest.java`
- `integration/TransferCategoryIT.java`
- `integration/FinalFinancialRulesIT.java` (categorização)
- `server/src/test/java/com/deltafinance/integration/ManualEntriesIT.java`

Status: `implemented`. Categorias padrão versionadas; desativação com
reassociação.

## Observações transversais

- Todas as consultas de repositório recebem `userId`; o isolamento é testado em
  `IsolationIT`/`FinalIsolationIT`.
- Importação usa `SyncCancellationRegistry` para checkpoints de cancelamento.
- Nenhum teste foi criado ou alterado pela F00.
