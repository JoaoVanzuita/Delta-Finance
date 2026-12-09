# Plano de implementação — Design system v2

**F25 · 025-design-system-v2 · 09/12/2026** · [Especificação](spec.md) · [Tarefas](tasks.md) · [ADR-0029](../../docs/adr/0029-design-system-v2-e-regra-de-cor.md)

## Resumo

Camada visual nova, aditiva e sem tela migrada: tokens v2 nos dois temas, Inter auto-hospedada, catorze componentes em `components/ui/v2/`, galeria `/_ds` apenas em desenvolvimento e metas de simplicidade recalibradas. Nada toca o backend, o contrato OpenAPI ou os cálculos financeiros.

## Contexto técnico

| Área | Decisão |
| --- | --- |
| Plataforma | React 19, TypeScript, Vite 8, Tailwind 4 (`@theme inline`), Vitest + Testing Library, axe-core. Sem dependência nova. |
| Tokens | `client/src/styles/tokens.css`: valores crus `--df-*` por tema, publicados em `@theme inline`. Papéis novos: `danger`, `attention(-soft)`, `ink-faint`, `divider`, `track`, `tone-*(-soft)`. Aliases: `expense`→`danger`, `warning`→`attention`. `--text-hero` usa `--ds-text-hero` (48 px; 56 px em `min-width: 64rem`). |
| Tema | `data-theme` continua o único seletor; `accent` sai de `preferences.ts`, `ThemeProvider`, `theme-context`, `theme-bootstrap.js`, `index.html`, Preferências e `ThemeMenu`. `meta theme-color` passa a `#f6f6f4`/`#0e0e10`. |
| Fonte | `public/fonts/inter-latin-wght-normal.woff2` + `Inter-OFL.txt`; `@font-face` com `unicode-range` latino e `font-display: swap`. |
| Componentes | `components/ui/v2/*.tsx` + `index.ts`. `Sheet` estende `OverlayPanel` (portal, trap de foco, Escape, scroll lock) com layout por `sm:`/`lg:`; `cn` ganha as novas escalas e cores. Máscara: hook `useValueVisibility` de `features/dashboard/visibility`. |
| Acessibilidade | `Money` expõe o valor em um nó `sr-only` e as partes visuais em `aria-hidden`; controles ≥ 44 px; `role="tablist"`, `switch`, `progressbar`, `img`; foco visível global. |
| `/_ds` | Rota `ds` registrada em `router.tsx` somente sob `import.meta.env.DEV`, carregada por `lazy`; no build de produção o ramo é eliminado. |
| Verificação | `npm run verify` (typecheck, lint, vitest, build, openapi:check). axe da galeria em Vitest. |
| Risco principal | Mudar o valor dos tokens antigos altera a aparência das telas atuais. Mitigação: aliases com o mesmo nome, testes de tela intactos e conferência visual dos destinos principais. |

## Constituição

Sem cálculo financeiro novo (princípios I, II, XI intocados); privacidade respeitada (a máscara nunca vaza o valor em texto visível nem em nome acessível); nenhuma chamada a terceiros (CSP); acessibilidade verificada (XII); ADR e documentação na mesma entrega (XV).

## Sequência de entrega

1. **Documentos da feature** (spec, plano, tarefas).
2. **Tokens, fonte e remoção das paletas** (US1, US2).
3. **Componentes de valor** (`Money`, `HeroFigure`, `MeterBar`, `GoalRing`, `Sparkbars`) com máscara.
4. **Componentes de lista e navegação** (`ListRow`, `ListSection`, `AttentionRow`, `MonthHeader`, `SyncPill`, `SegmentedControl`, `Switch`, `NumericKeypad`, `Sheet`).
5. **Galeria `/_ds`** e axe (US4).
6. **Metas de simplicidade** (US5).
7. **ADR-0029 e documentação**.
