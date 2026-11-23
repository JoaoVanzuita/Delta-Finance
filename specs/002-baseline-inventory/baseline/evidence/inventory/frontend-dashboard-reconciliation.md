# Inventário — frontend: dashboard, relatórios e reconciliação

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura de código/testes) — `observed`
**Referências**: FR-003, FR-008; US1 AC1

## `dashboard`

| Item | Caminho | Observação |
| --- | --- | --- |
| Página | `features/dashboard/pages/DashboardPage.tsx` | Dashboard principal |
| API | `features/dashboard/api.ts` | `dashboardApi`: summary, categories, timeseries, entries |
| Componentes | `DashboardOverview`, `DashboardFilters`, `DashboardMovements`, `DashboardAttention`, `CategoryChart`, `TimeSeriesChart`, `DashboardCategoryDrawer`, `DashboardDrillDownDrawer`, `DashboardStates`, `DashboardAccessibility` | Resumo, filtros, gráficos, drawers de drill-down, estados e acessibilidade |
| Regras | `format.ts`, `entry-link.ts` | Formatação e link para a origem da entrada |
| Query keys | `dashboardSummary`, `dashboardCategories`, `dashboardTimeseries`, `dashboardEntries` (+ variantes `*For`), `accounts`, `categories`, `syncStatus` | — |
| Endpoints | `GET /dashboard/summary`, `/dashboard/categories`, `/dashboard/timeseries`, `/reports/entries` | — |
| Testes | `__tests__/Dashboard.test.tsx`, `format.test.ts`; `app/__tests__/HomePage.a11y.test.tsx` | — |
| E2E | `e2e/dashboard.spec.ts`, `a11y-app.spec.ts` | — |

Status: `implemented`. Drill-down usa `reports/entries` com cursor; não há
cálculo de total no cliente.

## `reporting` (frontend)

Não há feature `reporting` separada. A leitura de relatórios é exposta por
`features/dashboard/api.ts` (`/reports/entries`) e consumida pelos drawers de
drill-down. Query keys: `dashboardEntries`, `dashboardEntriesFor`.

Status: `implemented` no backend e exposto via dashboard; a área de feature
dedicada não existe (`partial` como organização de frontend, sem lacuna
funcional).

## `reconciliation`

| Item | Caminho | Observação |
| --- | --- | --- |
| Página | `features/reconciliation/pages/ReconciliationPage.tsx` | Lista de movimentos internos sugeridos |
| API | `lib/api/domains/reconciliation.ts` | `internalMatches`, `confirmMatch`, `rejectMatch` |
| Query keys | `internalMatches`, `accounts`, `transactionReconciliation` | — |
| Endpoints | `GET /internal-matches`, `POST /internal-matches/{id}/confirm`, `/reject` | — |
| Testes | `__tests__/ReconciliationPage.test.tsx`; `e2e/manual-reconciliation.spec.ts` | — |

Status: `implemented`. Não há tela de transferência manual fora desse fluxo.

## Observações

- Gráficos usam helpers de `lib/donut.ts` e testes de acessibilidade
  (`DashboardAccessibility`).
- Nenhum problema visual é corrigido aqui; a baseline visual cobre as rotas
  `/dashboard` e `/reconciliation`.
- Orçamento e recorrência não aparecem nesta área (ver busca).
