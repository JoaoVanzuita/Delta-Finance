# Linha de base — Limpeza técnica

**F18 · 024-limpeza-tecnica · 08/12/2026** · [Especificação](../spec.md) · [Validação](../quickstart.md)

Contagens observadas no repositório antes de qualquer alteração desta entrega. Conferidas por inspeção direta; recomputar no início da implementação e registrar a diferença em [verification.md](verification.md).

## Código a remover

| Item | Contagem | Local |
| --- | --- | --- |
| Rotinas de manutenção (`ApplicationRunner` condicionado por propriedade) | 9 | `server/src/main/java/com/deltafinance/maintenance/` |
| Serviços de reparo associados | 9 | `categories/application` (2), `transactions/application` (4), `invoices/application` (3) |
| Propriedades de ativação | 9 | anotações `@ConditionalOnProperty` das rotinas |
| Telas legadas | 2 | `features/reconciliation/pages/ReconciliationPage.tsx`, `features/invoices/pages/InvoicesPage.tsx` |
| Testes das telas legadas | 2 | `features/reconciliation/__tests__`, `features/invoices/__tests__` |
| Exportações em `app/lazy-pages.ts` | 2 | `ReconciliationPage`, `InvoicesPage` |

Rotinas, na ordem em que aparecem no pacote:

| Rotina | Propriedade | Serviço |
| --- | --- | --- |
| `SalaryCategoryBackfillRunner` | `delta.categories.salary-backfill` | `SalaryCategoryBackfillService` |
| `InternalTransferCategoryBackfillRunner` | `delta.categories.internal-transfer-backfill` | `InternalTransferCategoryBackfillService` |
| `CardPaymentCategoryBackfillRunner` | `delta.categories.card-payment-backfill` | `CardPaymentCategoryBackfillService` |
| `CategoryConsolidationRunner` | `delta.categories.backfill` | `CategoryConsolidationService` |
| `InvestmentCategoryRenameRunner` | `delta.categories.investment-rename` | `InvestmentCategoryRenameService` |
| `PendingDuplicateCleanupRunner` | `delta.transactions.pending-dedup` | `PendingDuplicateCleanupService` |
| `CurrencyConversionRepairRunner` | `delta.transactions.currency-repair` | `CurrencyConversionRepairService` |
| `PendingCardBackfillRunner` | `delta.cards.backfill` | `PendingCardBackfillService` |
| `PaymentAllocationRepairRunner` | `delta.invoices.payment-allocation-repair` | `PaymentAllocationRepairService` |

## Acoplamento entre `integrations` e `connections`

| Item | Contagem |
| --- | --- |
| Classes adaptadoras | 6 (`ConnectionCounterAdapter`, `ConnectionStatusAdapter`, `ConnectionNameAdapter`, `ConnectionReservedBalanceTreatmentAdapter`, `AccountBalanceQualityAdapter`, `CardBillImportQualityAdapter`) |
| Eventos internos | 2 (`IntegrationDisconnectedEvent`, `IntegrationCredentialsUpdatedEvent`) |
| Portas declaradas em `accounts/application` | 5 (permanecem; só a classe adaptadora sai) |
| Módulos de negócio em `ModuleBoundaryTest` | 16 |
| Tabelas envolvidas | 4 (`pluggy_integration`, `pluggy_connection`, `sync_run`, `sync_job`) |

## Contrato e operações obsoletas

| Item | Contagem | Local |
| --- | --- | --- |
| Operações com `deprecated: true` (F21) | 4 | `specs/001-finance/contracts/openapi.yaml` |
| Campos com `deprecated: true` | 1 (`Connection.reservedBalanceTreatment`) | idem |
| Asserção de contrato que exige a permanência das obsoletas | 1 | `server/src/test/java/com/deltafinance/integration/ContractSurfaceIT.java` |
| Testes de integração que chamam as operações obsoletas | 4 (`ReservedBalanceIT`, `ReservedBalanceFallbackIT`, `WealthIT`, `ContractSurfaceIT`) | `server/src/test/java/com/deltafinance/integration/` |

## Endereços legados que precisam continuar resolvendo

| Endereço | Destino atual |
| --- | --- |
| `/reconciliation` | `/transactions?toConfirm=true` |
| `/cards` | `/accounts...#cartoes` (preservando busca) |
| `/cards/:accountId/invoices` | `/cards/:accountId?month=...` (preserva `tab=settings` e `tab=transactions`) |
| `/invoices/:id` | `/cards/:accountId?month=<vencimento>&invoiceId=...` (preserva `itemId`, `paymentId`, `returnTo` de `/budgets`) |
| `/invoices/:id` inexistente | Estado de não encontrado, com caminho de volta |

## Navegação

| Item | Estado |
| --- | --- |
| Destinos | 5 de rotina (`/dashboard`, `/transactions`, `/accounts`, `/budgets`, `/investments`) e Configurações no menu do avatar |
| Barra inferior móvel | 5 itens, abaixo de 768 px |
| Navegação em grupos | Já inexistente (`NAVIGATION_ITEMS` é lista plana desde a F11) |
| Menu lateral móvel | Já inexistente |
| Gráficos em "Ver análise" | `TimeSeriesChart`, `CategoryChart` presentes |

## Invariantes financeiras a conferir antes e depois

Preencher na implementação, com a base de desenvolvimento já migrada, para três recortes fixos: todas as contas no mês corrente, uma conta corrente no mês corrente e uma categoria no trimestre.

| Número | Valor antes | Valor depois |
| --- | --- | --- |
| Saldo de cada conta | a preencher | a preencher |
| Total de cada fatura | a preencher | a preencher |
| Patrimônio líquido | a preencher | a preencher |
| Proventos do mês | a preencher | a preencher |
| Início: entrou, saiu, sobrou | a preencher | a preencher |
| Orçamento: total por categoria | a preencher | a preencher |
| Transações: totais do filtro | a preencher | a preencher |

## Gates de linha de base

| Gate | Estado observado |
| --- | --- |
| `./mvnw verify` | a preencher (registrar falhas conhecidas do baseline) |
| `npm run verify` | a preencher |
| `npm run openapi:check` | a preencher |
