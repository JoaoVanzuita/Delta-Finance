# Plano de implementação — Início v2

**F29 · 029-inicio-v2 · 09/12/2026** · [Especificação](spec.md) · [Tarefas](tasks.md)

## Resumo

`HomePage` nova no lugar de `DashboardPage`, só com componentes v2 e consultas existentes. Sem API, sem migração.

## Contexto técnico

| Área | Decisão |
| --- | --- |
| Página | `features/dashboard/pages/HomePage.tsx`; blocos em `components/HomeBlocks.tsx`; regras de atenção em `components/home-attention.ts`. |
| Dados | `dashboard/summary`, `dashboard/categories` (despesa), `dashboard/timeseries?bucket=MONTH` (6 meses), `cards/overview`, `budgets/months/{mês}` (limite geral), `sync/status`, `accounts`. |
| Mês | `useMonthParam('dashboard')`; só `reference.month`; `from/to/period` ignorados. |
| Casco | `ValueVisibilityProvider` reaproveita o do casco; ocultar valores no menu do avatar. |
| Limpeza | Removidos `DashboardPage`, filtros, análise, gráficos, `MonthResultCard`, `MonthHistoryBars`, `CategorySpendList`, posições e `DashboardAttention` com seus testes. O resto fica para a F35. |
| Testes | `HomePage.test.tsx` (Vitest); e2e: `dashboard`, `dashboard-skeleton`, `a11y-dashboard`, `a11y-app`, `financial-regression`, `navigation`, `isolation`, `responsive`. |
