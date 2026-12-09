# Tarefas — Shell e navegação em 4 destinos

**F26 · 026-shell-4-destinos · 09/12/2026** · [Especificação](spec.md) · [Plano](plan.md)

Caminhos a partir da raiz do repositório. Gate: `npm run verify` em `client/`.

## Fase 1 — Navegação e casco (US1, US2)

- [x] T001 `client/src/components/layout/navigation.ts`: quatro destinos, pertencimento de rotas e meses.
- [x] T002 `QuickEntryButton` por posição (barra e lateral) e `SyncIndicator`.
- [x] T003 `AppShell`: barra inferior com "+" central, lateral com marca, "Novo", destinos e avatar; cabeçalho com `SyncPill`; sem título duplicado e sem rodapé de BRL.
- [x] T004 `AccountMenu` com tema, "Ocultar valores", Configurações e Sair; `ValueVisibilityProvider` no casco.

## Fase 2 — Acesso às páginas atuais (US3)

- [x] T005 `WealthLayout` (Patrimônio, Contas e cartões, Investimentos) e rotas em `router.tsx`; Planejar mantém `PlanningLayout`.

## Fase 3 — Testes e documentação

- [x] T006 `AppShell.test.tsx`, `navigation.spec.ts` e demais e2e afetados; e2e de overflow em 320 px.
- [x] T007 `docs/screens.md`, `docs/features.md` e nota na ADR-0009.
