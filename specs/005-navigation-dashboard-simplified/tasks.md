---
description: "Task list for F03 — Navegação e Dashboard simplificados"
---

# Tasks: Navegação e Dashboard simplificados

**Input**: Design documents from `/specs/005-navigation-dashboard-simplified/`

**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**Tests**: Included because FR-056–FR-062 and SC-001–SC-016 explicitly require automated, accessibility, E2E and visual evidence. **Test-first**: nas fases US1–US5, as tasks de teste devem ser escritas e falhar antes da implementação correspondente.

**Organization**: tarefas agrupadas por história de usuário para implementação e validação independentes.

**Baseline**: snapshot de 2026-11-22 (`a6eef76`); HEAD conferido `3e2c633` (F01/F02). A baseline histórica não é reescrita.

**Evidence set required for UX tasks**: capturas antes/depois em **1440 (desktop)**, **1024 (tablet)** e **390 (mobile)**, temas **light/dark**, para as rotas/estados afetados. O harness atual cobre 1280/1440/768/360/390 e dark em 1280; as tarefas de harness abaixo ampliam apenas os pontos necessários para a F03, sem refazer a matriz de todas as páginas.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: executável em paralelo (arquivos diferentes, sem dependência de task incompleta)
- **[Story]**: US1–US5, conforme `spec.md`
- Todos os caminhos foram confirmados no repositório atual.

---

## Route Inventory and Destination Matrix (scope guard)

O inventário completo deve ser persistido em `specs/005-navigation-dashboard-simplified/route-inventory.md` pela T001. O router atual tem **26 entradas** de rota (`client/src/app/router.tsx`); `INV-017` registrava 24 no snapshot. A diferença deve ser registrada como delta de F02, não presumida.

### Destinos de navegação (13)

| Destino | URL | Grupo antigo | Grupo novo |
| --- | --- | --- | --- |
| Dashboard | `/dashboard` | Visão geral | Início |
| Transações | `/transactions` | Meu dinheiro | Movimentações |
| Reconciliação | `/reconciliation` | Organizar | Movimentações |
| Contas | `/accounts` | Meu dinheiro | Contas e cartões |
| Cartões | `/cards` | Meu dinheiro | Contas e cartões |
| Metas | `/goals` | Planejar | Planejamento |
| Investimentos | `/investments` | Planejar | Planejamento |
| Patrimônio | `/wealth` | Planejar | Planejamento |
| Instituições conectadas | `/settings/integration` | Configurações | Configurações |
| Categorias | `/categories` | Organizar | Configurações |
| Preferências | `/settings/preferences` | Configurações | Configurações |
| Privacidade | `/settings/privacy` | Configurações | Configurações |
| Conta | `/account` | Configurações | Configurações |

### Rotas contextuais/públicas sem destino de menu (preservar)

`/`, `/login`, `/register`, `/accounts/new`, `/accounts/:id`, `/accounts/:id/edit`, `/cards/:accountId`, `/cards/:accountId/invoices`, `/invoices/:id`, `/transactions/new`, `/settings` (redirect para `/settings/preferences`), `/settings/integration/connect`, `*` (404).

**Regra**: nenhuma URL pode ser removida ou renomeada. Faturas permanecem no contexto do cartão. Nenhum destino de Orçamentos (F06) ou Recorrências (F07) é criado.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: inventário/matriz de rotas e evidência visual antes da mudança, sem alterar produto.

- [X] T001 [P] [DOC] Criar `specs/005-navigation-dashboard-simplified/route-inventory.md` com as 26 entradas atuais de `client/src/app/router.tsx`, a matriz destino antigo → novo grupo, as rotas contextuais/públicas sem menu e o delta 24→26 em relação a `INV-017`; incluir a regra “nenhuma URL removida sem redirect + teste” (FR-004, FR-005; SC-003; `INV-017`, `G9`).
- [X] T002 [P] [FE] Estender `client/screenshots/captures.ts` com suporte opcional a `viewports`/`darkViewports` por captura e adicionar o preset `tablet-wide` 1024×768; adicionar entradas F03 para Dashboard/navegação em 1440, 1024 e 390 light/dark, sem ampliar a matriz das demais páginas (FR-061; SC-011; `INV-037`, `G10`). **DoD**: harness compila e `npx playwright test -c playwright.screenshots.config.ts --list` lista as novas variantes.
- [X] T003 [QA] Executar `cd client && npm run screenshots -- --grep "10-dashboard|10-navigation"` para as capturas definidas em T002; registrar hashes, viewports/temas e a reprodução de `VIS-004` em `specs/005-navigation-dashboard-simplified/evidence/before.md`, sem sobrescrever `specs/002-baseline-inventory/baseline/` (FR-061; SC-011; `VIS-004`, `QA-013`, `G10`). **DoD**: 1440/1024/390 light/dark presentes para as rotas afetadas; nenhuma captura manual.

**Checkpoint**: inventário e evidência antes prontos; nenhuma rota ou UI alterada.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: contrato de leitura e fixtures compartilhadas que bloqueiam US1/US2/US3. Nenhuma migration; nenhuma alteração de cálculo financeiro.

**⚠️ CRITICAL**: US1–US3 dependem deste contrato; US2 depende de T007/T011; US1 depende de T004/T005/T008/T010; US3 depende de T004/T005/T006/T008/T010.

- [X] T004 [BE] Criar `server/src/main/java/com/deltafinance/reporting/application/DashboardBalanceQualityView.java` e `server/src/main/java/com/deltafinance/reporting/application/DashboardInvoiceAttentionView.java` e ampliar `server/src/main/java/com/deltafinance/reporting/application/DashboardSummaryView.java` com `balanceQuality` e `nextInvoice`, preservando todos os campos/valores existentes (FR-013, FR-014, FR-029, FR-036; `contracts/dashboard-summary.md`; G7/G8).
- [X] T005 [BE] Implementar em `server/src/main/java/com/deltafinance/reporting/application/ReportingService.java` a composição de `balanceQuality` para contas ACTIVE/BRL/BANK/CASH/WALLET que compõem o saldo filtrado, com `coverageState` (`ERROR > PARTIAL > UNKNOWN > COMPLETE`), `freshnessState`, contagens, `actionRequiredCount`, `temporaryErrorCount` e `manualAccountCount`; adicionar em `server/src/main/java/com/deltafinance/connections/application/ConnectionQualityService.java` uma leitura filtrada `summariesFor(userId, connectionIds)` e usá-la em `ReportingService`; `freshnessState` = `POSSIBLY_OUTDATED` quando a referência exceder 24h ou qualquer conexão contribuinte indicar `POSSIBLY_OUTDATED`, `UNKNOWN` quando a referência estiver ausente ou a qualidade de frescor for `UNKNOWN`, e `CURRENT` caso contrário; cobrir em `server/src/test/java/com/deltafinance/integration/DashboardIT.java` e `FinalDashboardIT.java` cobertura/frescor, `NOT_APPLICABLE`/contas manuais, filtro de conta, invariância a `period`/`categoryId`/`type`/`origin`/faixa, isolamento entre dois usuários e a matriz SC-007 (`PARTIAL`/`UNKNOWN`, `POSSIBLY_OUTDATED`/`UNKNOWN`, coexistência e proibição de “saldo total”) (FR-014, FR-029, FR-031–FR-035; SC-007; `INV-023`, G5/G8). **Depende**: T004.
- [X] T006 [BE] Adicionar em `server/src/main/java/com/deltafinance/invoices/application/InvoiceQueryService.java` uma leitura única de próxima fatura por cartões filtrados e compor `nextInvoice` em `server/src/main/java/com/deltafinance/reporting/application/ReportingService.java`; regra: não paga, `outstanding > 0`, vencimento em até 7 dias ou vencido, a mais próxima primeiro; `null` quando não aplicável; cobrir 7 dias/hoje/vencida/paga/zerada, filtro de cartão, invariância a `period`/`categoryId`/`type`/`origin`/faixa (somente `accountId` recorta) e isolamento em `server/src/test/java/com/deltafinance/integration/DashboardIT.java`/`FinalDashboardIT.java` (FR-036; SC-015; `INV-FIN-009`, G5). **Depende**: T004/T005.
- [X] T007 [P] [BE] Adicionar `pendingInternalMatches` a `server/src/main/java/com/deltafinance/connections/api/SyncStatusResponse.java` e preencher em `server/src/main/java/com/deltafinance/connections/api/SyncController.java` com `InternalMatchService.countPending(userId)`; campo aditivo, escopado por usuário; cobrir em `server/src/test/java/com/deltafinance/integration/InternalMatchIT.java` e atualizar `client/src/features/integration/__tests__/SyncStatus.test.tsx` (FR-008; US2 AC6; G5/G7).
- [X] T008 [BE] Atualizar `specs/001-finance/contracts/openapi.yaml` com `DashboardSummary.balanceQuality`, `DashboardSummary.nextInvoice`, `DashboardBalanceQuality`, `DashboardInvoiceAttention` e `SyncStatus.pendingInternalMatches`; regenerar `client/src/lib/api/schema.d.ts` e validar com `cd client && npm run openapi:check` (FR-048; SC-012; `INV-031`, G7). **Depende**: T004–T007.
- [X] T009 [BE] Atualizar `server/src/test/java/com/deltafinance/integration/QueryBudgetIT.java` com caso de `/dashboard/summary` incluindo cobertura/fatura e manter o limite `< 80`; se exceder, otimizar as leituras em lote em vez de relaxar o limite (FR-062; SC-012; `INV-034`, G8). **Depende**: T005/T006.
- [X] T010 [FE] Atualizar `client/screenshots/mockApi.ts` e os fixtures base de `client/src/features/dashboard/__tests__/Dashboard.test.tsx` com `balanceQuality`, `nextInvoice` e `SyncStatus.pendingInternalMatches`, usando apenas dados sintéticos (FR-061; SC-011; `INV-037`, G6/G10). **Depende**: T008.
- [X] T011 [P] [FE] Incluir `syncStatus` em `invalidateDashboard` em `client/src/lib/invalidation.ts` e ajustar `client/src/lib/__tests__/invalidation.test.ts` para manter o contador de Reconciliação atualizado após mutações (FR-008; US2 AC6).

**Checkpoint**: contrato aditivo e fixtures prontos; `openapi:check` e testes de contrato/QueryBudget devem falhar/passar conforme esperado antes das histórias.

---

## Phase 3: User Story 1 — Entender a posição financeira na primeira dobra (Priority: P1) 🎯 MVP

**Goal**: saldo em contas como âncora, composição do resultado, referência/frescor/cobertura e ausência de investimentos na primeira dobra.

**Independent Test**: abrir `/dashboard` com fixture padrão em 1280×900 e 390×844; identificar saldo, resultado, período, referência, frescor e cobertura; contar no máximo quatro blocos primários; nenhum valor de investimentos/patrimônio/metas acima do gráfico.

### Tests for User Story 1

- [X] T012 [P] [US1] Criar `client/src/features/dashboard/__tests__/DashboardHero.test.tsx` com testes de hierarquia do saldo, composição do resultado, legenda do recorte, cobertura/frescor independentes, dívida de cartão secundária, ausência de faixa de investimentos e `VIS-004` em 1280/390; incluir a matriz SC-007 (`PARTIAL`/`UNKNOWN`, `POSSIBLY_OUTDATED`/`UNKNOWN`, coexistência e proibição de “saldo total”) e `expectNoA11yViolations` (FR-013–FR-021, FR-029–FR-035; SC-007; US1 AC1–AC9).
- [X] T013 [P] [US1] Estender `client/e2e/dashboard.spec.ts` com asserts da primeira dobra em 1280×900/390×844: saldo-âncora, resultado não é fluxo de caixa, `data-dashboard-block` ≤4, ausência de aportes/posições de investimento e selo de frescor não órfão (FR-012–FR-014, FR-020, FR-021; SC-001/SC-002; `VIS-004`).

### Implementation for User Story 1

- [X] T014 [US1] Criar `client/src/features/dashboard/components/DashboardHero.tsx` com saldo em contas, composição do resultado em `dl` sem cards aninhados, legenda “O que entra neste saldo?”, dívida de cartões secundária e nenhuma faixa de aportes; não alterar cálculos (FR-013–FR-021, FR-023/FR-024/FR-046; US1 AC1/AC3/AC7/AC9). **Depende**: T012.
- [X] T015 [US1] Refatorar `client/src/features/dashboard/components/DashboardStates.tsx` e o antigo `BalanceReference` para o bloco de status do hero, com referência + “Desatualizado” na mesma linha, cobertura separada, ações distintas e `VIS-004`; remover a dependência de card de 4 colunas (FR-014, FR-029–FR-035; SC-007; US1 AC2–AC6). **Depende**: T014.
- [X] T016 [US1] Atualizar `client/src/features/dashboard/pages/DashboardPage.tsx` para renderizar `DashboardHero`, remover `DashboardOverview`/quatro cards/faixa de aportes, derivar estado vazio de `balanceQuality`/accounts e não exibir `R$ 0,00` artificial quando não há contas (FR-012, FR-013, FR-015, FR-016, FR-020, FR-021, FR-024, FR-027, FR-028; US1 AC1–AC9). **Depende**: T014/T015.
- [X] T017 [US1] Atualizar `client/src/features/dashboard/components/DashboardStates.tsx` (skeleton) para reservar dimensões de hero/composição/atenção/gráfico/movimentações sem salto de layout (bordas de skeleton/conteúdo ≤2 px em 1280/390) e sem cards aninhados (FR-025; US1 AC8). **Depende**: T015.
- [X] T018 [US1] Ajustar `client/src/features/dashboard/__tests__/Dashboard.test.tsx` às novas expectativas intencionais (sem cards de receitas/despesas/saldo/dívida, sem aportes, um saldo-âncora) e cobrir estados normal, sem contas/onboarding, período vazio, loading, erro de summary e parcial; manter os totais financeiros e a regressão de cartão; adicionar checagem de ausência de cards aninhados no hero e a matriz SC-007 (FR-016, FR-020–FR-023, FR-027; SC-005/SC-007/SC-010; `QA-002`). **Depende**: T016/T017.
- [X] T019 [QA] [US1] Capturar o depois do hero em 1440/1024/390 light/dark via harness e registrar hashes/delta em `specs/005-navigation-dashboard-simplified/evidence/after-us1.md`; confirmar `VIS-004` corrigido nas três larguras (FR-035, FR-061; SC-011; `QA-013`, G10). **Depende**: T016/T017.

**Checkpoint**: US1 testável isoladamente; nenhuma URL/filtro alterado; evidência antes/depois do hero registrada.

---

## Phase 4: User Story 2 — Navegar por grupos que refletem a rotina (Priority: P1)

**Goal**: cinco grupos, 13 destinos, Configurações ao final, contador real de Reconciliação, rail/tablet e drawer/mobile.

**Independent Test**: percorrer os 13 destinos e deep links em 1440/1024/390; confirmar grupos, item ativo, badge apenas com pendência > 0 e drawer mobile com grupo atual aberto.

### Tests for User Story 2

- [X] T020 [P] [US2] Atualizar `client/src/components/layout/__tests__/AppShell.test.tsx` e `client/src/app/__tests__/layouts.test.tsx` para os cinco novos grupos, 13 links, Configurações ao final, badge zero ausente, contador de Reconciliação, drawer mobile expansível, Escape/foco e deep links (FR-001–FR-011; US2 AC1–AC10; `INV-017`); incluir regressão de correção de categoria em `client/e2e/transactions.spec.ts` (FR-011).
- [X] T021 [P] [US2] Criar `client/e2e/navigation.spec.ts` cobrindo `/transactions`, `/reconciliation`, `/cards/acc-card`, `/invoices/inv-open`, `/investments?tab=contributions`, `/wealth`, `/goals`, `/settings/integration`, `/settings/preferences`, `/settings/privacy`, `/account`, rail 1024, drawer 390 e badge zero (FR-004–FR-010; SC-003/SC-004; `INV-017`).
- [X] T022 [P] [US2] Criar `client/src/app/__tests__/router.test.tsx` que achata `routes` de `client/src/app/router.tsx` e afirma a preservação das 26 entradas atuais, incluindo públicas, redirect de `/settings`, rotas contextuais e `*` (FR-004/FR-005; SC-003; `INV-017`).

### Implementation for User Story 2

- [X] T023 [US2] Atualizar `client/src/components/layout/navigation.ts` para os grupos Início, Movimentações, Contas e cartões, Planejamento e Configurações; mover Reconciliação para Movimentações e Categorias para Configurações; adicionar `kind: 'admin'` ao grupo final; manter as 13 URLs e não criar Orçamentos/Recorrências (FR-001–FR-003; US2 AC1/AC8/AC9).
- [X] T024 [US2] Atualizar `client/src/components/layout/AppShell.tsx` para separar Configurações no desktop, manter rail + tooltip no tablet, tornar grupos expansíveis no drawer mobile com o grupo atual aberto, preservar `aria-current`/foco e renderizar contador apenas quando `count > 0` com nome acessível (FR-006–FR-010; US2 AC2–AC7). **Depende**: T023.
- [X] T025 [US2] Atualizar `client/src/app/layouts.tsx` para consultar `syncStatus` (query key existente) e passar `actionCounts={{ '/reconciliation': pendingInternalMatches }}` ao `AppShell`; erro/ausência resulta em zero sem bloquear a navegação (FR-008; US2 AC6). **Depende**: T007/T011/T024.
- [X] T026 [QA] [US2] Capturar a navegação depois em 1440/1024/390 light/dark (incluindo drawer mobile) e registrar em `specs/005-navigation-dashboard-simplified/evidence/after-us2.md`; validar `axe` e teclado nas interações (FR-007/FR-010; SC-008/SC-011; `QA-004`). **Depende**: T024/T025.

**Checkpoint**: US2 independente; deep links e rotas atuais intactos; badge sem zero.

---

## Phase 5: User Story 3 — Agir somente no que precisa de atenção (Priority: P2)

**Goal**: atenção apenas com pendências acionáveis; fatura próxima entra, “sem categoria” fica secundária, sem bloco vazio.

**Independent Test**: simular pendentes, conciliação, fatura 7 dias/vencida, falha temporária, status indisponível e nenhuma pendência; confirmar itens, ações e ausência de bloco quando vazio.

### Tests for User Story 3

- [X] T027 [P] [US3] Estender `client/src/features/dashboard/__tests__/Dashboard.test.tsx` para atenção: fatura em 7 dias, hoje, vencida, paga/zerada, sem fatura, sem “sem categoria”, item de conexão/cobertura, falha temporária, sync indisponível, uma única ação e status compacto sem bloco (FR-036–FR-039; US3 AC1–AC9; SC-015).
- [X] T028 [P] [US3] Estender `client/e2e/dashboard.spec.ts` para os mesmos estados de atenção, incluindo ação de fatura para `/cards/{id}`/`/invoices/{id}` e ausência de item para “sem categoria” (FR-036–FR-039; SC-015).

### Implementation for User Story 3

- [X] T029 [US3] Refatorar `client/src/features/dashboard/components/DashboardAttention.tsx` para uma lista tipada de itens (pendentes, conciliação, fatura, conexão/cobertura, falha temporária, sync erro), uma ação por item, sem link global duplicado; sem itens, renderizar apenas linha compacta “Tudo em dia”, sem `Alert`/card/heading (FR-036–FR-039; US3 AC1–AC9). **Depende**: T027.
- [X] T030 [QA] [US3] Capturar atenção depois em 1440/1024/390 light/dark com fatura próxima e com estado “em dia”; registrar em `specs/005-navigation-dashboard-simplified/evidence/after-us3.md` (FR-036; SC-011/SC-015; `QA-013`). **Depende**: T029.

**Checkpoint**: US3 independente; “sem categoria” continua no gráfico/tabela; nenhum alerta sem ação.

---

## Phase 6: User Story 4 — Explorar detalhes sob demanda (Priority: P2)

**Goal**: um único gráfico principal, consultas lazy, filtros URL/back-forward e drill-down preservados.

**Independent Test**: alternar Evolução/Despesas/Receitas, abrir drawers, aplicar filtros, recarregar/voltar/avançar; confirmar um gráfico montado, uma consulta ativa, filtros restaurados e summary não refeito ao abrir drawer.

### Tests for User Story 4

- [X] T031 [P] [US4] Criar `client/src/features/dashboard/__tests__/DashboardPrimaryChart.test.tsx` e estender `Dashboard.test.tsx` para um único gráfico, abas, lazy query, categoria sem total repetido, tabela acessível, drills e ausência de refetch de summary ao abrir drawer (FR-016–FR-019, FR-025/FR-026, FR-040–FR-046; US4 AC1–AC9); incluir casos inválidos `from > to`, intervalo >366 dias e `period` inválido.
- [X] T032 [P] [US4] Estender `client/e2e/dashboard.spec.ts` para um gráfico por vez, troca de abas, filtros/URL/`goBack`/reload, chips, drawer e preservação de drill-down (FR-040–FR-046; SC-003/SC-010; `INV-023`); incluir casos inválidos `from > to`, intervalo >366 dias e `period` inválido.

### Implementation for User Story 4

- [X] T033 [US4] Criar `client/src/features/dashboard/components/DashboardPrimaryChart.tsx` com abas Evolução/Despesas/Receitas, apenas painel ativo montado; integrar em `client/src/features/dashboard/pages/DashboardPage.tsx` com `timeseries`/categorias lazy, `recent` após summary, remoção de `connectionsApi.connections` e `drill` só com drawer aberto (FR-017/FR-018, FR-025/FR-026, FR-040–FR-044; US4 AC1–AC8). **Depende**: T031.
- [X] T034 [US4] Remover de `client/src/features/dashboard/components/CategoryChart.tsx` o total duplicado do cabeçalho e do centro do donut; manter top 8/Outras e tabela; ajustar `client/src/features/dashboard/components/DashboardCategoryDrawer.tsx` e `client/src/features/dashboard/components/DashboardDrillDownDrawer.tsx` para descrições estruturadas (sem `formatMoney` congelado) e sem card aninhado (FR-016/FR-018/FR-019/FR-046; US4 AC2/AC3/AC6/AC7).
- [X] T035 [P] [US4] Atualizar `client/src/features/dashboard/components/DashboardStates.tsx` para skeletons de gráfico/movimentações com dimensões finais e sem salto de layout (bordas ≤2 px em 1280/390) (FR-025/FR-026/FR-028; US4 AC8/AC9).
- [X] T036 [QA] [US4] Capturar detalhes/gráfico depois em 1440/1024/390 light/dark (evolução, despesas, receitas, drawer) e registrar em `specs/005-navigation-dashboard-simplified/evidence/after-us4.md` (FR-017/FR-018; SC-011; `QA-013`). **Depende**: T033–T035.

**Checkpoint**: US4 independente; um gráfico, filtros e drill-down preservados.

---

## Phase 7: User Story 5 — Ocultar valores com segurança (Priority: P2)

**Goal**: ocultação no Dashboard cobrindo texto, gráficos, tooltips, tabelas, drawers, região viva e nomes acessíveis.

**Independent Test**: ativar o controle com dados/atenção/gráfico/drawer abertos; confirmar zero montantes em texto e atributos acessíveis; desativar sem refetch; recarregar e restaurar a preferência.

### Tests for User Story 5

- [X] T037 [P] [US5] Criar `client/src/features/dashboard/visibility/__tests__/ValueVisibility.test.tsx` cobrindo provider/`MoneyText`, persistência namespaced, toggle sem refetch, drawer aberto, textos, `aria-label`, `title`, tabela e região viva (FR-049–FR-055; US5 AC1–AC7; SC-006/SC-014).
- [X] T038 [P] [US5] Estender `client/e2e/dashboard.spec.ts` para ativar/desativar ocultação, inspecionar texto/aria/tooltip/SVG/tabela e confirmar que os montantes do fixture não aparecem (FR-049–FR-055; SC-006/SC-014).

### Implementation for User Story 5

- [X] T039 [US5] Criar `client/src/features/dashboard/visibility/ValueVisibilityContext.tsx`, `MoneyText.tsx` e `useValueVisibility.ts` com `hidden`, `toggle`, `formatMoney`, `formatCompact`, rótulo acessível “Valor oculto”, persistência local por usuário e máscara `R$ ••••`; sem URL/rede/valores persistidos (FR-049–FR-055; US5 AC1–AC6). **Depende**: T037.
- [X] T040 [US5] Aplicar `MoneyText`/formatador em `client/src/features/dashboard/components/DashboardHero.tsx`, `DashboardAttention.tsx`, `DashboardMovements.tsx`, `DashboardFilters.tsx` (chips min/max), `DashboardCategoryDrawer.tsx` e `DashboardDrillDownDrawer.tsx` (FR-050–FR-052; US5 AC1–AC3/AC7). **Depende**: T039.
- [X] T041 [US5] Aplicar ocultação em `client/src/features/dashboard/components/CategoryChart.tsx` e `TimeSeriesChart.tsx`: eixos compactos, tooltip, botões de ponto/`aria-label`, tabelas, centro/labels do donut e `aria-label` do SVG (FR-050/FR-051/FR-057; US5 AC1–AC3). **Depende**: T039.
- [X] T042 [US5] Adicionar o toggle Eye/EyeOff ao `PageHeader.actions` em `client/src/features/dashboard/pages/DashboardPage.tsx`, com `aria-pressed`, label “Ocultar valores”/“Mostrar valores”, 44 px, sem refetch; mascarar a região viva quando ativo (FR-049/FR-053/FR-054; US5 AC4–AC6). **Depende**: T039.
- [X] T043 [QA] [US5] Capturar valores ocultos em 1440/1024/390 light/dark (hero, gráfico, tabela/drawer) e registrar em `specs/005-navigation-dashboard-simplified/evidence/after-us5.md`; confirmar zero montantes no DOM/aria inspecionado (FR-049–FR-055; SC-006/SC-011). **Depende**: T040–T042.

**Checkpoint**: US5 independente; nenhuma superfície do Dashboard vaza montante oculto.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: gates finais, auditoria de escopo/rotas, evidência consolidada e regressão.

- [X] T044 [QA] Executar `cd client && npm run verify && npm run format:check` e corrigir apenas regressões da F03; registrar resultado em `specs/005-navigation-dashboard-simplified/evidence/validation.md` (FR-062; SC-012; `QA-002`).
- [X] T045 [QA] Executar `cd server && ./mvnw verify` a partir de `server/pom.xml`, incluindo `server/src/test/java/com/deltafinance/integration/QueryBudgetIT.java`, `DashboardIT`, `FinalDashboardIT` e `server/src/test/java/com/deltafinance/architecture/ModuleBoundaryTest.java` e isolamento; comparar falhas com `KF-001`–`KF-003` e não tratá-las como regressão da F03 (FR-062; SC-012; `QA-001`, `RISK-010`).
- [X] T046 [QA] Executar `cd client && npm run test:e2e` e `npm run openapi:check` a partir de `client/package.json`/`client/playwright.config.ts`; validar axe/teclado em 1440/1024/390 light/dark nas interações afetadas e manter a matriz existente 360/768/1280 (FR-056–FR-058; SC-008/SC-009/SC-012; `QA-004`, `QA-005`).
- [X] T047 [QA] Executar a captura final completa das rotas/estados afetados (`npm run screenshots -- --grep "10-dashboard|10-navigation"` e capturas de valores ocultos), comparar hashes com `evidence/before.md` e registrar `evidence/after.md`; não sobrescrever `specs/002-baseline-inventory/baseline/` (FR-061; SC-011; `QA-013`, G10).
- [X] T048 [P] [QA] Auditar rotas e deep links com `client/e2e/auditRoutes.ts` + `client/e2e/navigation.spec.ts` + `client/src/app/__tests__/router.test.tsx`; confirmar 0 rotas removidas e redirect/teste explícito caso alguma migração ocorra (FR-004/FR-005; SC-003; `INV-017`).
- [X] T049 [QA] Medir o orçamento de queries do resumo e confirmar hero primeiro, uma consulta por gráfico ativo, drawers sem refetch do summary e ausência de N+1 no frontend/backend; comparar com `server/src/test/java/com/deltafinance/integration/QueryBudgetIT.java` e registrar em `specs/005-navigation-dashboard-simplified/evidence/validation.md` (FR-025/FR-026/FR-048/FR-062; SC-002/SC-012; `INV-034`).
- [X] T050 [P] [QA] Auditar escopo e registrar em `specs/005-navigation-dashboard-simplified/evidence/validation.md`: nenhum redesign de Contas/Cartões/Faturas/Transações/Categorias/Reconciliação/Investimentos/Patrimônio/Metas/Settings; nenhum destino/Orçamentos F06 ou Recorrências F07; nenhuma migration/rota/segredo novo (FR-059/FR-060; `G5`/`G9`/`G10`).
- [X] T051 [QA] Rodar `client/e2e/financial-regression.spec.ts` e os testes de dashboard/relatórios; confirmar que saldo, resultado, receitas, despesas, dívida de cartões, PENDING, transferências, pagamento de fatura e aportes mantêm a semântica (FR-047, SC-016; `INV-FIN-004`, `INV-FIN-015`, `QA-004`).
- [X] T052 [QA] Auditar visualmente e registrar em `specs/005-navigation-dashboard-simplified/evidence/after.md`: que a primeira dobra tem ≤4 blocos primários, um único gráfico, no máximo uma CTA primária e 0 cards aninhados nas áreas afetadas; registrar na evidência final (FR-012/FR-016/FR-017/FR-022/FR-024; SC-005/SC-010).
- [X] T053 [P] [DOC] Consolidar `specs/005-navigation-dashboard-simplified/evidence/validation.md` com comandos, contagens, hashes, desvios intencionais, falhas preexistentes e confirmação de que o snapshot de 2026-11-22 não foi reescrito (FR-061/FR-062; G9/G10); registrar protocolo/resultado (ou classificação pós-entrega) de SC-001/SC-013/SC-014.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001/T002 podem iniciar em paralelo; T003 depende de T002.
- **Foundational (Phase 2)**: depende de T001–T003; T004 → T005 → T006; T007 é paralelo; T008 depende de T004–T007; T009/T010/T011 dependem do contrato/records correspondente.
- **US1 (Phase 3)**: depende de T004/T005/T008/T010; pode começar depois do Foundational.
- **US2 (Phase 4)**: depende de T007/T011; pode ser executada em paralelo com US1 se os arquivos não colidirem (US1 em Dashboard; US2 em layout/navigation).
- **US3 (Phase 5)**: depende de T004–T008/T010 e de US1 (hero/page); deve vir depois de US1.
- **US4 (Phase 6)**: depende de US1 e do Foundational; compartilha `DashboardPage.tsx`/`Dashboard.test.tsx` com US1/US3, portanto executar depois de US3 para evitar conflito.
- **US5 (Phase 7)**: depende de US1, US3 e US4 (componentes/superfícies a mascarar).
- **Polish (Phase 8)**: depende de US1–US5.

### User Story Dependencies

- **US1 (P1)**: independente após Foundational; entrega o MVP de leitura do Dashboard.
- **US2 (P1)**: independente após T007/T011; pode rodar em paralelo com US1 se houver pessoas diferentes.
- **US3 (P2)**: depende de US1 para o hero/ordem e de T004/T005/T006/T008 para qualidade/fatura/contrato.
- **US4 (P2)**: depende de US1; é sequencial em relação a US3 por arquivos compartilhados de página/teste.
- **US5 (P2)**: depende de US1/US3/US4 porque aplica a máscara nos componentes já reorganizados.

### Within Each Story

- Testes primeiro (T012/T013, T020–T022, T027/T028, T031/T032, T037/T038) e devem falhar antes da implementação.
- Contrato/records antes de serviços; serviços antes de UI; UI antes de captura/evidência.
- Cada checkpoint exige teste independente + evidência visual quando a story altera UX.

### Parallel Opportunities

- Setup: T001/T002.
- Foundational: T007 e T011 são independentes. T009/T010 dependem de T005/T006/T008 e devem ser executados depois desses; T006 não é paralelo porque edita `ReportingService.java`.
- US1: T012/T013; depois T017 pode rodar depois de T015, em paralelo com T016; não é marcado [P] porque depende de T015.
- US2: T020/T021/T022; T026 após implementação.
- US3: T027/T028.
- US4: T031/T032; T035 pode rodar em paralelo com T033/T034 se não editar os mesmos arquivos.
- US5: T037/T038; T041/T042 podem ser executados após T039/T040; não são marcados [P] porque dependem de T039.
- Polish: T048/T050/T053 são auditorias/documentos independentes; os gates T044–T046 podem ser executados em sequência para evitar correções concorrentes.

## Parallel Example: User Story 1

```bash
# Testes primeiro, em arquivos diferentes
Task T012: DashboardHero.test.tsx
Task T013: dashboard.spec.ts (first fold/VIS-004)

# Depois da implementação do hero/estado:
Task T016: DashboardPage.tsx
Task T017: DashboardStates.tsx skeleton
```

## Parallel Example: User Story 2

```bash
Task T020: AppShell.test.tsx/layouts.test.tsx
Task T021: e2e/navigation.spec.ts
Task T022: app/__tests__/router.test.tsx
```

## Implementation Strategy

### MVP First

1. Setup T001–T003.
2. Foundational T004–T011.
3. US1 (T012–T019).
4. Validar US1 independentemente e demonstrar.

US2 é a segunda metade do MVP de navegação (P1) e pode ser entregue em seguida; US3–US5 completam a F03.

### Incremental Delivery

1. US1: posição financeira clara.
2. US2: navegação agrupada e contador.
3. US3: atenção acionável.
4. US4: detalhes/filtros/lazy.
5. US5: ocultação de valores.
6. Polish: gates, evidência final, auditoria de escopo.

### Notes

- Não implementar Orçamentos (F06), Recorrências (F07), busca global (F04) ou redesign de outras páginas.
- Nenhuma migration; nenhuma alteração de cálculo financeiro.
- Nenhuma task deve ser marcada concluída sem teste + evidência aplicável.
- `KF-001`–`KF-003` são falhas preexistentes; não corrigir na F03 nem usar como desculpa para não testar.

---

## Phase 9: Convergence

- [X] T054 **CRITICAL** [DOC] Atualizar `docs/screens.md`, `docs/features.md` e `docs/plans/relatorio_delta_finance_vs_mobills.md` para refletir a navegação de cinco grupos, o `DashboardHero`, o gráfico único com abas, a ocultação de valores e os campos `balanceQuality`/`nextInvoice`; registrar `docs/review-checklist.md` aplicado (Constitution XV; FR-015/FR-048/FR-059) (contradicts).
- [X] T055 [BE] Corrigir a precedência de `freshnessState`: referência ausente deve resultar em `UNKNOWN`/`REFERENCE_MISSING` mesmo quando uma conexão contribuinte estiver `POSSIBLY_OUTDATED`; cobrir em `DashboardIT` (FR-031; `contracts/dashboard-summary.md`) (contradicts).
- [X] T056 [FE] Distinguir ausência de contas elegíveis de saldo zero: derivar onboarding/ausência de `balanceQuality`/contas mesmo com filtros ativos ou apenas cartões importados, sem renderizar `R$ 0,00` artificial; cobrir unit/E2E (FR-016/FR-028; Edge Cases; SC-002) (contradicts).
- [X] T057 [FE] Propagar `selectedStart` do drill de período ao `TimeSeriesChart` e testar a preservação do bucket selecionado ao abrir/fechar o drawer (FR-044; US4 AC3; T033) (contradicts).
- [X] T058 [QA] Adicionar testes unit/E2E para `from > to`, intervalo maior que 366 dias e `period` inválido, verificando erro explicável e preservação dos parâmetros válidos (FR-045; T031/T032) (missing).
- [X] T059 [QA] Adicionar varredura automatizada da ocultação cobrindo `textContent`, `aria-label`, `title`, tooltip, SVG `<text>`, tabela, drawer e região viva, com a ocultação ativa e inativa (FR-051/SC-006; T038) (missing).
- [X] T060 [QA] Ampliar axe e teclado para Dashboard/navegação em 360/390/768/1024/1280/1440 px e temas claro/escuro afetados, mantendo a matriz existente (FR-056/SC-008; T026/T046) (missing).
- [X] T061 [QA] Criar estados de fixture “período vazio com contas” e “tudo em dia”, capturar em 1440/1024/390 light/dark e corrigir `10-dashboard-empty`, que hoje renderiza onboarding (T003/T030; SC-011) (partial).
- [X] T062 [FE] Ajustar o skeleton para reservar as dimensões finais de hero/atenção/gráfico/movimentações e adicionar teste de variação ≤2 px e matriz de blocos ≤4 em todos os estados (FR-012/FR-025; US1 AC10; T017/T035) (partial).
- [X] T063 [FE] Exibir o vencimento explícito da fatura no item de atenção (data + dias) e testar 7 dias/hoje/vencida (FR-036; US3 AC8; SC-015) (partial).
- [X] T064 [BE] Cobrir fatura com saldo em aberto zero em `DashboardIT`, garantindo que `nextInvoice` não a inclua (FR-036; T006; SC-015) (missing).
- [X] T065 [FE] Mapear `/invoices/:id` para o grupo “Contas e cartões” no drawer mobile e testar o deep link `/invoices/inv-open` com o grupo/contexto ativo (FR-006; US2 AC2; T021) (partial).
- [X] T066 [BE] Tornar `coverageReason` e `freshnessReason` obrigatórios (nullable) no OpenAPI e regenerar `client/src/lib/api/schema.d.ts` (FR-048; `contracts/dashboard-summary.md`; T008) (partial).
- [X] T067 [DOC] Completar `evidence/before.md`/`after.md` com pelo menos 12 capturas comparáveis em 1440/1024/390 light/dark, hashes e classificação explícita da ausência de capturas “antes” em 1440/1024, sem inventar imagens (SC-011; T003/T047) (partial).
- [X] T068 [DOC] Registrar em `evidence/validation.md` o protocolo/resultado ou a classificação pós-entrega de SC-001/SC-013/SC-014 (T053) (partial).
- [X] T069 [DOC] Corrigir o delta 24→26 em `route-inventory.md` usando a lista `INV-017` (24 rotas, sem `*`) e o router atual (26 com `*` e `/settings/integration/connect`), explicitando a convenção de contagem (T001) (partial).
- [X] T070 [FE] Preservar os filtros aplicáveis do Dashboard nos links de ação de atenção (ex.: transações) e testar um link filtrado de ponta a ponta (FR-036; US3 AC7) (partial).
- [X] T071 [FE] Explicar no hero/atenção o que continua válido em cobertura parcial/desconhecida e frescor ausente, mantendo ações distintas, com teste de copy (FR-029–FR-034; US1 AC3–AC5) (partial).
- [X] T072 [FE] Derivar o namespace da ocultação do usuário autenticado (`namespaceForUser`) em vez do namespace ativo e testar dois usuários sem compartilhar preferência (FR-049; `contracts/value-visibility.md`; data-model) (partial).
- [X] T073 [FE] Reduzir a lista curta de movimentações para 5–6 itens conforme o plano, mantendo “Ver todas”, e ajustar os testes (FR-019; plan §7) (partial).
- [X] T074 [FE] Substituir o overline “Visão geral” do Dashboard por “Início” (ou removê-lo) para refletir os cinco grupos, e atualizar a captura correspondente (FR-001/FR-002/FR-023) (partial).
- [X] T075 [DOC] Registrar justificativa explícita no plano ou em `evidence/validation.md` para `grid-cols-1` em `ConnectionsList` e o guard null-safe em `InvoiceQueryService.toView`, ou revertê-los com solução equivalente que preserve os gates (FR-059; Constitution XV) (unrequested).

---

## Phase 10: Convergence

- [X] T076 [FE] Reservar no skeleton as dimensões verticais finais de hero/atenção/gráfico/movimentações nos breakpoints 1280×900 e 390×844 e adicionar teste E2E de deslocamento vertical das bordas ≤2 px, além da paridade horizontal já coberta (FR-025; US1 AC10; T062) (partial).
- [X] T077 [QA] Ampliar a varredura de ocultação para abrir tooltip da série, drawer real de categoria/drill e tabelas, incluindo o estado “sem conta elegível”; remover o literal “R$ 0,00” da explicação desse estado para que nenhum montante permaneça no texto (FR-051/SC-006; T059) (partial).
- [X] T078 [FE] Remover `integrationsIncomplete` do bloco “Precisa de atenção” e cobrir usuário só com contas manuais e sem integração, garantindo que configuração de integração não seja tratada como pendência acionável (FR-036/FR-037; US3 AC5) (contradicts).
- [X] T079 [FE] Mapear `/invoices/:id` para o item “Cartões” ativo (`aria-current="page"`) no shell, mantendo o grupo “Contas e cartões”, e adicionar teste unit/E2E do deep link de fatura (US2 AC2; FR-006) (partial).
- [X] T080 [QA] Criar estados de fixture para referência desatualizada e cobertura parcial/desconhecida e capturá-los em 1440/1024/390 light/dark, atualizando a evidência consolidada (SC-011; T067) (partial).
- [X] T081 [DOC] Atualizar as referências residuais de navegação/settings em `docs/screens.md` e `docs/features.md` para os cinco grupos, o rótulo “Instituições conectadas” e a matriz de settings atual (Constitution XV; T054) (partial).

---

## Phase 11: Convergence

- [X] T082 **CRITICAL** [DOC] Criar `docs/adr/0009-navigation-dashboard-simplification.md` registrando contexto, decisão, alternativas e consequências das escolhas da F03 (cinco grupos, contrato aditivo `balanceQuality`/`nextInvoice`, gráfico único/lazy e escopo da ocultação), referenciando-o no `plan.md`/Constitution Check e em `evidence/validation.md` (Constitution XV) (contradicts).
