# Data Model: Navegação e Dashboard simplificados

**Feature**: `005-navigation-dashboard-simplified`
**Date**: 2026-11-23

Este documento descreve os modelos de leitura/UI da F03. Nenhuma tabela, migration ou cálculo
financeiro novo é criado. Todos os valores monetários continuam sendo strings decimais
autoritativas do backend; a UI apenas formata e oculta.

## 1. Navegação

### `NavigationGroup`

| Campo | Tipo | Regra |
| --- | --- | --- |
| `label` | string | “Início”, “Movimentações”, “Contas e cartões”, “Planejamento” ou “Configurações” |
| `kind` | `routine` \| `admin` | `admin` somente no grupo Configurações; recebe separação visual, sem CTA |
| `items` | `NavigationItem[]` | Ordem fixa; 13 destinos existentes |

### `NavigationItem`

| Campo | Tipo | Regra |
| --- | --- | --- |
| `to` | string | URL existente e imutável |
| `label` | string | Rótulo de produto; “Instituições conectadas” para `/settings/integration` |
| `icon` | LucideIcon | Ícone existente/equivalente |
| `end` | boolean? | `true` apenas para `/dashboard` |

### Contadores de navegação

| Campo | Origem | Regra |
| --- | --- | --- |
| `pendingInternalMatches` | `GET /sync/status` | Inteiro ≥ 0; badge apenas se > 0 |
| `actionCounts` | `AuthenticatedLayout` → `AppShell` | Mapa `rota → contagem`; zero/erro não renderiza |

Nenhum contador é persistido no cliente. O cache é o do TanStack Query (`syncStatus`, 30 s).

## 2. Estado do Dashboard

### `DashboardFilters`

| Campo | Tipo | Regra |
| --- | --- | --- |
| `period` | `WEEK` \| `MONTH` \| `YEAR` | Default `MONTH`; quando `from`/`to` existem, o intervalo prevalece |
| `from`, `to` | ISO date? | Intervalo personalizado; máximo 366 dias |
| `accountIds` | string[]? | Repetido na URL (`accountId`); vazio = todas |
| `categoryId` | string? | Categoria ou `Sem categoria` |
| `type` | string? | Tipo de transação |
| `origin` | `MANUAL` \| `IMPORTED`? | Origem |
| `minAmount`, `maxAmount` | decimal string? | Faixa inclusiva |
| `direction` | `EXPENSE` \| `INCOME`? | Somente drill-down de categoria |

**Invariantes**:

- A URL é a fonte de verdade dos filtros aplicados.
- Back/forward, reload e cópia de URL restauram o mesmo estado.
- Nenhum filtro aplicado vive apenas em `useState`.
- Chaves de query: `dashboardSummaryFor(filters)`, `dashboardCategoriesFor(filters, kind)`,
  `dashboardTimeseriesFor(filters)`, `dashboardEntriesFor('recent'|'drill', filters)`.

### `DashboardQueryState`

| Consulta | Quando habilita | Chave | Observação |
| --- | --- | --- | --- |
| `summary` | sempre | `dashboardSummaryFor(filters)` | Primeira chamada; contém totais + `balanceQuality` + `nextInvoice` |
| `syncStatus` | autenticado | `syncStatus` | Detalhes de conexão; pode chegar depois do hero |
| `accounts` | sempre | `accounts` | Nomes/filtros; não recalcula saldo |
| `categories` (lista) | sempre | `categories` | Nomes/filtros; não recalcula totais |
| `timeseries` | aba Evolução | `dashboardTimeseriesFor(filters)` | Lazy por aba |
| categorias de despesa | aba Despesas | `dashboardCategoriesFor(filters, 'EXPENSE')` | Lazy por aba |
| categorias de receita | aba Receitas | `dashboardCategoriesFor(filters, 'INCOME')` | Lazy por aba |
| `recent` | após summary success | `dashboardEntriesFor('recent', filters)` | Lista curta; infinito |
| `drill` | drawer aberto | `dashboardEntriesFor('drill', filters)` | Cursor/filtros existentes |

`connectionsApi.connections` deixa de ser consultada pelo Dashboard; o estado vazio usa
`balanceQuality`/accounts.

## 3. Resumo financeiro e confiança

### `DashboardSummary` (existente + aditivo)

Campos existentes preservados:

| Campo | Tipo | Semântica |
| --- | --- | --- |
| `periodStart`, `periodEnd` | date | Período calendário em `America/Sao_Paulo` |
| `periodResult` | decimal string | Receitas − despesas efetivas |
| `currentBalance` | decimal string | Saldo em contas (BANK/CASH/WALLET ativas BRL) |
| `currentBalanceReferenceAt` | datetime? | Referência do saldo |
| `income`, `expenses` | decimal string | Receitas/despesas efetivas |
| `pendingCount`, `pendingIncome`, `pendingExpenses` | int/string | Pendências fora dos totais |
| `pendingInternalMatches` | int | Reconciliações pendentes |
| `lastSuccessfulSyncAt` | datetime? | Última sincronização bem-sucedida |
| `cardOutstandingBalance` | decimal string | Dívida de cartões, separada do saldo |
| `investmentContributions`, `investmentWithdrawals`, `netInvestmentContributions`, `investmentTrackingAvailable` | string/boolean | Mantidos no contrato; não aparecem na primeira dobra |

Novos campos:

#### `balanceQuality`

| Campo | Tipo | Regra |
| --- | --- | --- |
| `coverageState` | `COMPLETE` \| `PARTIAL` \| `UNKNOWN` \| `ERROR` \| `NOT_APPLICABLE` | Agrega as conexões contribuintes; `NOT_APPLICABLE` para só manuais/sem contas |
| `coverageReason` | string? | Código estável do pior estado; sem PII |
| `connectionCount` | int | Conexões que contribuem para contas elegíveis do saldo filtrado (ACTIVE, BRL, BANK/CASH/WALLET) |
| `completeCount` | int | Conexões com cobertura completa |
| `partialCount` | int | Cobertura parcial |
| `unknownCount` | int | Cobertura desconhecida |
| `errorCount` | int | Cobertura com erro |
| `actionRequiredCount` | int | Conexões que exigem ação |
| `temporaryErrorCount` | int | Falhas temporárias |
| `manualAccountCount` | int | Contas manuais elegíveis incluídas no saldo filtrado |
| `freshnessState` | `CURRENT` \| `POSSIBLY_OUTDATED` \| `UNKNOWN` | Independente da cobertura |
| `freshnessReason` | string? | Código estável; `null` quando atual |

**Invariantes**:

- `coverageState=PARTIAL/UNKNOWN/ERROR` nunca é renderizado como “saldo total”.
- `freshnessState=POSSIBLY_OUTDATED/UNKNOWN` não transforma o saldo em “parcial”.
- Cobertura e frescor podem coexistir.
- `manualAccountCount>0` e `connectionCount=0` ⇒ `NOT_APPLICABLE` (dados manuais).
- Contagens e estados são escopados pelo usuário e pelo filtro de contas.

#### `nextInvoice`

`null` quando não há fatura elegível; caso contrário:

| Campo | Tipo | Regra |
| --- | --- | --- |
| `invoiceId` | uuid | Link para `/invoices/{id}` |
| `cardAccountId` | uuid | Link para `/cards/{id}` |
| `cardLabel` | string | Alias/instituição; fallback “Cartão” |
| `dueDate` | date | Vencimento |
| `outstanding` | decimal string | Saldo em aberto > 0 |
| `status` | string | Status existente da fatura |
| `overdue` | boolean | `dueDate < hoje` |
| `daysUntilDue` | int | Negativo quando vencida; 0 hoje |

Regra de elegibilidade: fatura não paga, `outstanding > 0`, `dueDate <= hoje + 7 dias`; a mais
próxima vence primeiro. Cartões fora do filtro de contas não entram.

## 4. Atenção

### `AttentionItem` (view model)

| Campo | Tipo | Regra |
| --- | --- | --- |
| `kind` | `PENDING_TRANSACTIONS` \| `INTERNAL_MATCHES` \| `INVOICE_DUE` \| `CONNECTION_ACTION` \| `COVERAGE` \| `SYNC_ERROR` \| `TEMPORARY_FAILURE` | Um item por assunto |
| `title` | string | Linguagem de produto |
| `description` | ReactNode/string | Contexto curto; valores via `MoneyText` |
| `count` | int? | Somente quando aplicável |
| `actionLabel` | string | Uma única ação |
| `actionHref` | string? | Destino existente |
| `onRetry` | function? | Somente para retry de status |

**Regras de inclusão**:

- `PENDING_TRANSACTIONS`: `summary.pendingCount > 0`.
- `INTERNAL_MATCHES`: `summary.pendingInternalMatches > 0`.
- `INVOICE_DUE`: `summary.nextInvoice != null`.
- `CONNECTION_ACTION`/`COVERAGE`: `balanceQuality.actionRequiredCount > 0` ou cobertura
  parcial/desconhecida que exija ação; nomes vêm de `syncStatus` quando disponível.
- `TEMPORARY_FAILURE`: falha temporária em `syncStatus`; ação para ver conexões/tentar.
- `SYNC_ERROR`: consulta de status falhou; ação de retry.
- **Não inclui** “sem categoria”; isso permanece no gráfico/tabela.
- Sem itens: somente `status` compacto, sem `Alert` de sucesso/card/heading.

## 5. Gráfico principal

### `ChartView`

`'evolution' | 'expense' | 'income'` (UI state, não URL).

| Valor | Consulta | Componente |
| --- | --- | --- |
| `evolution` | `timeseries` | `TimeSeriesChart` |
| `expense` | `categories?direction=EXPENSE` | `CategoryChart` |
| `income` | `categories?direction=INCOME` | `CategoryChart` |

**Regras**:

- Apenas um componente de gráfico montado por vez.
- Trocar de aba não refaz o summary; usa cache por query key.
- `CategoryChart` não exibe total do período como segundo número-âncora; mantém valores por
  categoria, top 8 + Outras e tabela.
- Tabelas ficam em `<details>`; sem card dentro de card.

## 6. Visibilidade de valores

### `ValueVisibilityState`

| Campo | Tipo | Regra |
| --- | --- | --- |
| `hidden` | boolean | Default `false`; persistido localmente por usuário |
| `toggle` | function | Alterna sem rede/URL/refetch |
| `formatMoney` | function | Retorna valor formatado ou “Valor oculto” |
| `formatCompact` | function | Rótulos de eixo compactos ou máscara |
| `ariaLabel` | string | “Valor oculto” quando `hidden` |

**Persistência**: chave local namespaced por usuário (mesmo padrão de `namespaceForUser`);
somente booleano; sem valor financeiro, PII ou token.

**Superfícies mascaradas**: hero, composição do resultado, dívida de cartões, atenção, chips
min/max, eixos, tooltips, botões de ponto, `aria-label` do gráfico, tabelas, categoria/donut,
movimentações, drawers, região viva e descrições.

**Permanecem**: datas, contagens, percentuais e estados de cobertura/frescor quando não permitem
reconstruir o montante.

## 7. Entidades existentes reutilizadas

| Entidade | Uso na F03 |
| --- | --- |
| `DashboardSummaryView` | Contrato de leitura ampliado |
| `DashboardCategoryView` | Categorias por direção; sem total repetido |
| `DashboardBucketView` | Série temporal acessível |
| `ReportEntry`/`ReportEntryPage` | Movimentos e drill-down com cursor |
| `ConnectionQualitySummary`/`ConnectionOverallQuality` | Semântica de cobertura/frescor |
| `InvoiceView`/`CardOverviewView` | Semântica de vencimento/outstanding |
| `SyncStatus` | Contadores e detalhes de conexão |
| `AccountView` | Nomes/filtros e contas manuais |
| `SyncStatusResponse` | Novo campo `pendingInternalMatches` |

## 8. Estado e transições

### Dashboard

```text
loading
  ├─ summary error ──► error (retry; sem zero)
  ├─ sem contas/conexões ──► onboarding (uma CTA)
  └─ summary success
       ├─ sem movimentações no período ──► empty-period (saldo preservado)
       ├─ cobertura parcial/desconhecida ──► partial (hero qualificado)
       ├─ referência velha ──► outdated (total conhecido)
       └─ dados ──► ready
            ├─ chart query error ──► partial-error (hero válido)
            └─ drawer aberto ──► drill loading/ready/error
```

### Ocultação

```text
visible --toggle--> hidden (persistido)
hidden --toggle--> visible (sem refetch)
hidden + drawer aberto --toggle--> hidden/visible (sem fechar drawer)
```

## 9. Validação

- `period` inválido → comportamento atual seguro (default) sem descartar parâmetros válidos.
- `from > to` ou intervalo > 366 dias → erro explicável; nenhum recorte silencioso.
- `nextInvoice` só com `outstanding > 0` e vencimento ≤ 7 dias/vencido.
- Cobertura parcial/desconhecida nunca é “total”; frescor velho nunca é “parcial”.
- Contadores `<= 0` não renderizam badge.
- Nenhum valor monetário no DOM/aria quando oculto.
