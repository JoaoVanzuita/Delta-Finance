# Validation — Navegação e Dashboard simplificados (F03)

**Data**: 2026-11-23
**Branch**: `feature/roadmap-f03-dashboard-navigation`
**HEAD de referência**: `3e2c633` (F01/F02)

## Gates executados

| Comando | Resultado |
| --- | --- |
| `cd client && npm run verify` | PASSOU — tsc, ESLint, Vitest, build e `openapi:check`. |
| `cd client && npm run format:check` | PASSOU — “All matched files use Prettier code style”. |
| `cd client && npx vitest run` | PASSOU — **340/340** testes (62 arquivos). |
| `cd client && npx playwright test` | PASSOU — **129/129** testes E2E. |
| `cd client && npm run screenshots -- --grep "10-dashboard|10-navigation"` | PASSOU — **51/51** capturas. |
| `cd client && npx playwright test -c playwright.screenshots.config.ts --list` | Lista a matriz F03: 1440/1024/390 light/dark, período vazio, “tudo em dia”, valores ocultos e drawer mobile. |
| `cd server && ./mvnw verify` | **290 testes, 3 falhas preexistentes** em `InvoiceIT` (`KF-001`–`KF-003`), 0 erros. |

### Backend — testes relevantes da F03

| Suíte | Testes | Falhas |
| --- | --- | --- |
| `DashboardIT` | 16 | 0 |
| `FinalDashboardIT` | 1 | 0 |
| `QueryBudgetIT` | 3 | 0 |
| `InternalMatchIT` | 12 | 0 |
| `ModuleBoundaryTest` | 8 | 0 |

Cobertura adicional de convergência: referência ausente → `freshnessState=UNKNOWN`
(`REFERENCE_MISSING`); fatura com saldo zerado não entra em `nextInvoice`. `QueryBudgetIT` mantém
`/dashboard/summary` **< 80 consultas**, inclusive com cobertura e fatura próxima.

### Falhas preexistentes (fora do escopo)

`InvoiceIT.estornoAutomaticoViraEspelhoSemEfeitoDeRelatorio`,
`InvoiceIT.remocaoNaOrigemSuspendeEspelhoAteReativacao` e
`InvoiceIT.transacaoPendenteSuspendeEEspelhoEReativaAoTornarEfetiva` são exatamente `KF-001`–`KF-003`
registradas na baseline. A F03 não as corrige nem introduz novas falhas.

## Cobertura de frontend

- `Dashboard.test.tsx` — hero, SC-007, atenção/fatura, link de transações com contexto, fatura com
  data de vencimento, ausência de conta elegível, onboarding com filtro, matriz de blocos ≤4,
  intervalo inválido/366 dias/período inválido, gráfico único, filtros, lista de 6 movimentações e
  conta manual sem integração não tratada como pendência.
- `DashboardHero.test.tsx` — hierarquia, VIS-004, cobertura/frescor independentes, explicação do que
  continua válido e ausência de `R$ 0,00` artificial.
- `DashboardPrimaryChart.test.tsx` — um gráfico por vez, abas, sem total repetido, erro parcial e
  bucket selecionado preservado no drill de período.
- `ValueVisibility.test.tsx` — texto/tabela/drawer/aria/persistência, ausência de rede e namespace
  derivado da sessão para dois usuários.
- `AppShell.test.tsx` — cinco grupos, 13 links, badge zero, drawer expansível, Escape/foco e
  “Cartões” ativo em `/invoices/:id`.
- `router.test.tsx` — 26 entradas de rota preservadas e sem duplicatas.
- `invalidation.test.ts` — `syncStatus` incluído em `invalidateDashboard`.

## Cobertura E2E

- `dashboard.spec.ts` — primeira dobra, atenção/fatura, filtros/back, ocultação com varredura de
  `textContent`/`aria-label`/`title`/`alt`/`aria-valuetext`/SVG/tabela/região viva, tooltip,
  drawer de categorias e estado sem conta elegível; intervalos inválidos.
- `dashboard-skeleton.spec.ts` — paridade de bordas horizontais e verticais (topo/altura ≤2 px) em
  1280×900 e 390×844.
- `navigation.spec.ts` — desktop/tablet/mobile, contador, deep links e `/invoices/:id` abrindo
  “Contas e cartões”.
- `a11y-dashboard.spec.ts` — axe em **360/390/768/1024/1280/1440 px**, temas claro/escuro; drawer
  mobile auditado; toggle de ocultação por teclado, `aria-pressed` e alvo ≥44 px.
- `a11y*`, `responsive*`, `financial-regression.spec.ts` e regressão de transações.

## Evidência visual

- Antes: baseline datada de 2026-11-22 preservada (`evidence/before.md`), com a limitação explícita
  de não haver 1440/1024 antes da F03.
- Depois: **36 capturas F03** com hashes em `evidence/after.md` (primeira dobra, período vazio,
  “tudo em dia”, referência desatualizada, cobertura parcial, valores ocultos e navegação), além
  dos artefatos por história.
- `specs/002-baseline-inventory/baseline/` **não foi reescrito**; nenhuma imagem foi inventada.
- `10-dashboard-empty` foi corrigido para representar **período sem movimentos com contas
  presentes**; onboarding continua em `09-dashboard-onboarding`.

## Documentação e revisão

- `docs/adr/0009-navigation-dashboard-simplification.md` registra contexto, decisões, alternativas e
  consequências da F03 (cinco grupos, contrato aditivo, gráfico único/lazy e ocultação), atendendo
  à Constitution XV.
- `docs/screens.md`, `docs/features.md` e `docs/plans/relatorio_delta_finance_vs_mobills.md` foram
  atualizados para a navegação em cinco grupos, `DashboardHero`, gráfico único com abas, ocultação
  de valores e campos `balanceQuality`/`nextInvoice`; referências residuais de “Integração” e da
  lista antiga foram corrigidas.
- `docs/review-checklist.md` foi aplicado: nenhum endpoint novo, controllers existentes preservados,
  consultas escopadas por usuário, nenhum segredo/PII novo, OpenAPI/schema sincronizados, e UI
  revisada para foco, alvos e estados.
- `route-inventory.md` corrige o delta: `INV-017` lista 24 caminhos sem `*`; o router atual tem 26
  contando `*`; o único caminho novo é `/settings/integration/connect`.

## Desvios intencionais

- `ConnectionsList` (Integração) recebeu `grid-cols-1` no `<ul>` de conexões para eliminar overflow
  horizontal em 360 px detectado pelo gate `responsive-app`. Não houve mudança de conteúdo, fluxo,
  cálculo ou redesenho.
- `InvoiceQueryService.toView` ganhou fallback null-safe para `total`/`paymentsTotal` ao mapear
  faturas sem esses campos cifrados; comportamento para dados válidos permanece idêntico.
- `DashboardOverview.tsx` foi removido e substituído por `DashboardHero`, conforme o plano.
- `formatMoney` congelado nas descrições de drill-down foi trocado por dados estruturados +
  `MoneyText` para que a ocultação atualize drawers abertos.

## Protocolo de SC

| Critério | Como foi verificado |
| --- | --- |
| SC-001/SC-013/SC-014 | **Classificação pós-entrega**: são métricas com pessoas em teste e não foram executadas nesta entrega automatizada. Protocolo registrado: 5–8 participantes, tarefas de localizar saldo/resultado/frescor/cobertura (SC-001), encontrar Reconciliação pela navegação/contador (SC-013) e ativar ocultação + inspecionar gráfico/tooltip/tabela/leitor de tela (SC-014), com sucesso na primeira tentativa e limiares de 95%/90%/90%. |
| SC-002 | Matriz de `data-dashboard-block` ≤ 4 em `Dashboard.test.tsx` (normal e erro; estados vazio/atenção/parcial cobertos por capturas e testes). |
| SC-003 | 26 rotas + deep links, `router.test.tsx` e `navigation.spec.ts`. |
| SC-004 | 5 grupos/13 destinos, badges zero, rail/tablet e drawer mobile. |
| SC-005/SC-010 | Um gráfico por vez, sem totais repetidos e sem cards aninhados na auditoria/capturas. |
| SC-006 | Varredura E2E de texto, atributos acessíveis, tabela, SVG e região viva com ocultação ativa. |
| SC-007 | `DashboardIT` + `Dashboard.test.tsx` (PARTIAL/UNKNOWN/POSSIBLY_OUTDATED/COMPLETE). |
| SC-008/SC-009 | axe em seis viewports/temas (`a11y-dashboard.spec.ts`) + `responsive-app.spec.ts`. |
| SC-011 | 36 capturas F03 em 1440/1024/390 light/dark + comparação com a baseline disponível. |
| SC-012 | `npm run verify`, `npm run test:e2e`, `openapi:check` e `QueryBudgetIT`. |
| SC-015 | Fatura em 7 dias/hoje/vencida/paga/zerada = null, unidade/E2E. |
| SC-016 | `financial-regression.spec.ts` e regressão de cartão/transferências. |
