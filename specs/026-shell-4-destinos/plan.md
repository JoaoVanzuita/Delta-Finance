# Plano de implementação — Shell e navegação em 4 destinos

**F26 · 026-shell-4-destinos · 09/12/2026** · [Especificação](spec.md) · [Tarefas](tasks.md) · [ADR-0009](../../docs/adr/0009-navigation-dashboard-simplification.md) (parcialmente substituída)

## Resumo

Só cliente. Reescreve `navigation.ts` (quatro destinos e matriz de pertencimento), `AppShell` (barra inferior com "+" central, lateral com "Novo" e avatar, cabeçalho com `SyncPill`) e `AccountMenu` (tema, ocultar valores, Configurações, Sair). `PlanningLayout` e o novo `WealthLayout` dão acesso às páginas atuais por abas. Nenhuma mudança de backend, contrato ou rota.

## Contexto técnico

| Área | Decisão |
| --- | --- |
| Destinos | `NAVIGATION_ITEMS`: Início, Extrato, Planejar, Patrimônio (+ Configurações administrativa). `ROUTE_MEMBERSHIP`: Planejar = `/budgets`, `/recurring`, `/goals`; Patrimônio = `/wealth`, `/accounts`, `/cards`, `/invoices`, `/investments`. |
| Mês | `MONTH_DESTINATIONS` passa a `/dashboard`, `/transactions`, `/budgets`. |
| Lançamento rápido | `QuickEntryButton` recebe `placement` (`bar` ou `sidebar`) e renderiza só na largura correspondente (`useMediaQuery`); o provedor e o atalho `N` não mudam. |
| Sync | `SyncIndicator` traduz `SyncStatus` (`connections`, `overallQuality`, `pendingJobs`) para `SyncPill`; atualizar invalida `syncStatus` e o Dashboard. |
| Avatar | `AccountMenu` ganha `placement`/`align`; tema extraído como `ThemeChoice` (reuso em `ThemeMenu`). |
| Privacidade | `ValueVisibilityProvider` no `AppShell`; o provedor sem `namespace` reaproveita o contexto pai. |
| Seções | `PlanningLayout` (já existente) e `WealthLayout` (`/wealth`, `/accounts` índice, `/investments`) em `section-layouts.tsx`. |
| Testes | `AppShell.test.tsx`, `navigation.spec.ts`, `responsive*.spec.ts`, e2e de overflow a 320 px; demais e2e ajustados aos rótulos novos. |
