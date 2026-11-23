# Inventário — frontend: contas, cartões, faturas e transações

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura de código/testes) — `observed`
**Referências**: FR-003, FR-008; US1 AC1

## `accounts`

| Item | Caminho | Observação |
| --- | --- | --- |
| Páginas | `AccountsPage`, `AccountDetailPage`, `ManualAccountPage` | Lista, detalhe, criação/edição manual |
| Componentes | `ReservedBalancesSection`, `ReservedBalanceHistory` | Saldos reservados e histórico |
| Formatação | `format.ts` | Formatação local da área |
| Query keys | `accounts`, `account`, `accountReservedBalances`, `reservedBalanceHistory`, `transactionFilters`, `investments`, `wealth` | — |
| API | `lib/api/domains/accounts.ts` | `accountsApi`: listar, detalhe, criar, atualizar, renomear, resetar nome, flag de investimento, saldos reservados |
| Rotas | `/accounts`, `/accounts/:id`, `/accounts/new`, `/accounts/:id/edit` | — |
| Testes | `__tests__/AccountsPage.test.tsx`, `AccountDetail.test.tsx` | — |

Status: `implemented`.

## `cards`

| Item | Caminho | Observação |
| --- | --- | --- |
| Páginas | `CardsPage`, `CardDetailPage` | Lista de cartões e detalhe (inclui ciclo/fatura) |
| Query keys | `cardOverview`, `invoicesByCard`, `account`, `transactionFilters` | — |
| API | `lib/api/domains/cards.ts` | `cardsApi`: `updateCardProfile`, `cardOverview`, `invoices`, `invoice`, itens, correções, pagamento, conciliação |
| Rotas | `/cards`, `/cards/:accountId`, `/cards/:accountId/invoices` | — |
| Testes | `__tests__/CardsPage.test.tsx`, `CardDetail.test.tsx` | — |

Status: `implemented`. Cartões são contas `CREDIT` com `card_profile`.

## `invoices`

| Item | Caminho | Observação |
| --- | --- | --- |
| Páginas | `InvoicesPage`, `InvoiceDetailPage` | Lista por cartão e detalhe |
| Componentes | `CardCycleSettings`, `InvoiceItemDialog`, `InvoicePaymentDialog`, `InvoiceStatus`, `ProviderReconciliationDialog` | Ciclo, item, pagamento, status, conciliação com Bill |
| Query keys | `invoicesByCard`, `invoice`, `invoiceItemCorrections`, `invoiceItems`, `invoiceTransactions`, `transactionFilters`, `accounts`, `cardOverview`, `account` | — |
| API | `lib/api/domains/cards.ts` | Itens, pagamento, conciliação, correções |
| Rotas | `/invoices/:id`, `/cards/:accountId/invoices` | — |
| Testes | `__tests__/InvoicesPage.test.tsx`, `InvoiceDetail.test.tsx`, `CardCycleSettings.test.tsx` | — |

Status: `implemented`. A UI nunca corrige total localmente; invalida
`invalidateInvoiceViews` e relê o backend.

## `transactions`

| Item | Caminho | Observação |
| --- | --- | --- |
| Páginas | `TransactionsPage`, `ManualEntryPage` | Lista com filtros e lançamento manual |
| Componentes | `CorrectionDialog`, `DeleteManualTransaction`, `ManualEntryForm`, `TransactionDetailDrawer`, `TransactionFiltersDrawer` | Correção, exclusão, entrada, detalhe, filtros |
| Regras | `filters.ts` | Serialização de filtros |
| Query keys | `transactionFilters`, `transactionRefundOriginals`, `accounts`, `categories` | — |
| API | `lib/api/domains/transactions.ts` | `transactionsApi`: listar, criar, corrigir, excluir |
| Rotas | `/transactions`, `/transactions/new` | — |
| Testes | `__tests__/Transactions.test.tsx`, `ManualEntryForm.test.tsx` | — |

Status: `implemented`. Transferências internas são tratadas por
`ReconciliationPage`/`InternalMatch`, não por uma tela própria de transferência.

## Observações

- Todas as áreas invalidam via `lib/invalidation.ts`; a UI não recalcula saldo.
- Nenhuma chamada usa dados reais em teste; Vitest usa stubs locais
  (`client/src/test/`).
- Não há tela de orçamento/recorrência (ver busca).
