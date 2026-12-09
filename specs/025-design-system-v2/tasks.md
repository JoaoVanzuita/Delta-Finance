# Tarefas — Design system v2

**F25 · 025-design-system-v2 · 09/12/2026** · [Especificação](spec.md) · [Plano](plan.md) · [ADR-0029](../../docs/adr/0029-design-system-v2-e-regra-de-cor.md)

Caminhos a partir da raiz do repositório. Gate de cada commit: `npm run verify` em `client/`.

## Fase 1 — Tokens, fonte e paletas (US1, US2)

- [x] T001 Papéis de cor, tons de ícone, escala tipográfica, raios e aliases em `client/src/styles/tokens.css`.
- [x] T002 [P] Inter variável (woff2 latino, OFL) em `client/public/fonts` e `@font-face` com `font-display: swap`.
- [x] T003 Remover `data-accent`, `ACCENTS`, `setAccent`, a seção "Cor principal" de `PreferencesPage` e a paleta de `ThemeMenu`; atualizar `theme-bootstrap.js`, `index.html` e `meta theme-color`.
- [x] T004 Ensinar ao `cn` as novas escalas e cores.
- [x] T005 Testes: `tokens.test.ts`, `contrast.test.ts` (lê `tokens.css`), `theme-provider.test.tsx`, `Preferences.test.tsx`.

## Fase 2 — Componentes (US3)

- [x] T006 `Money`, `splitMoney`, `HeroFigure`, `MeterBar`, `GoalRing`, `Sparkbars` com máscara de privacidade em `client/src/components/ui/v2/`.
- [x] T007 `ListRow` (toque longo + atalho de teclado), `ListSection`, `AttentionRow`/`AttentionList`.
- [x] T008 `MonthHeader` (extrai `MonthPickerDialog` de `MonthStepper`), `SyncPill`, `SegmentedControl`, `Switch`, `NumericKeypad`.
- [x] T009 `Sheet` sobre `OverlayPanel` (novo `topSlot`), animação em `tokens.css`.
- [x] T010 Testes de unidade por componente em `client/src/components/ui/v2/__tests__/` (valores, listas, controles).

## Fase 3 — Galeria (US4)

- [x] T011 `client/src/features/design-system/DesignSystemPage.tsx` e `client/src/app/dev-routes.tsx` (`import.meta.env.DEV`); `router.tsx` e teste de rotas.
- [x] T012 Teste da galeria: dois temas, máscara, folha e axe sem violações.
- [x] T013 Confirmar que o build de produção não contém a galeria.

## Fase 4 — Metas e documentação (US5)

- [x] T014 Tabela de metas por destino em `client/e2e/simplicity/baseline/README.md` e `targets.json`.
- [x] T015 `docs/adr/0029-design-system-v2-e-regra-de-cor.md`; `docs/features.md`, `docs/screens.md`, `docs/accessibility.md`.

## Pendências conscientes

- [ ] Capturas da `/_ds` na matriz visual: a matriz usa o build de produção, que não contém a rota. Avaliar na 035 uma execução da matriz contra `vite dev`.
- [ ] Confirmar as metas com a medição real em cada tela (029–034).
