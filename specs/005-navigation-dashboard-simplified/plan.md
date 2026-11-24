# Implementation Plan: Navegação e Dashboard simplificados

**Branch**: `005-navigation-dashboard-simplified` | **Date**: 2026-11-23 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/005-navigation-dashboard-simplified/spec.md`

**Baseline**: snapshot de 2026-11-22 (`a6eef76310483596b8be504a909191811ec31b50`), com delta de F01/F02 conferido no HEAD `3e2c633b66626dc62f728274a5ef28a260447e51`.

## Summary

Reorganizar os 13 destinos atuais em cinco grupos de rotina/administração e reconstruir a
primeira dobra do Dashboard em torno de **saldo em contas**, composição do resultado, atenção
acionável, um único gráfico e últimas movimentações. A implementação reutiliza o endpoint de
resumo, categorias, série temporal, `/reports/entries`, os drawers existentes, as fixtures
sintéticas e o harness visual.

A principal mudança de contrato é **aditiva** no resumo do Dashboard: qualidade/cobertura e
frescor do saldo para as conexões que contribuem para o filtro atual, além da próxima fatura
próxima do vencimento. O frontend não recalcula totais financeiros nem cria um segundo resumo.
Filtros permanecem serializados na URL, as query keys permanecem estáveis e a ocultação de valores
é implementada no Dashboard com proteção de texto visível, gráficos, tooltips, tabelas, regiões
vivas e nomes acessíveis.

## Technical Context

**Language/Version**: TypeScript 6.0.3 + React 19.3 no cliente; Java 25 + Spring Boot 4.1.2 no
servidor.

**Primary Dependencies**: React Router 8.5, TanStack Query 5.104, Vite 8.3, Tailwind 4.3,
Playwright 1.63, Vitest/Testing Library/axe; Spring MVC, Spring Data JPA, Flyway 13,
PostgreSQL, Testcontainers, JUnit 5, ArchUnit.

**Storage**: PostgreSQL para dados financeiros; nenhuma migration prevista. A única persistência
nova no cliente é um booleano local (`Ocultar valores`) namespaced por usuário; filtros continuam
na URL. Nenhum valor financeiro é persistido no navegador.

**Testing**: `cd client && npm run verify && npm run format:check`; Vitest + Testing Library +
axe; Playwright (`npm run test:e2e`); harness de screenshots (`npm run screenshots -- --grep
"10-dashboard|10-navigation"`); `npm run openapi:check`. Backend: `cd server && ./mvnw verify`, incluindo
`DashboardIT`, `FinalDashboardIT`, `QueryBudgetIT`, `ModuleBoundaryTest` e testes de isolamento.

**Target Platform**: aplicação web responsiva self-hosted/LAN, navegadores modernos; desktop,
tablet e mobile; temas claro/escuro.

**Project Type**: aplicação web com cliente React e servidor Spring Boot no mesmo repositório.

**Performance Goals**: o resumo do Dashboard deve continuar dentro do orçamento existente de
`QueryBudgetIT` (`< 80` consultas); o hero deve renderizar antes do gráfico e das movimentações;
apenas as consultas do gráfico ativo devem ser disparadas; abrir um drawer não pode refazer o
resumo; nenhum salto de layout relevante entre skeleton e conteúdo em 1280×900 e 390×844.

**Constraints**: preservar todas as URLs, deep links, filtros e contratos existentes; alteração
OpenAPI apenas aditiva e sincronizada com `schema.d.ts`; nenhuma regra financeira nova; nenhum
card aninhado; uma única CTA primária; uma única visualização de gráfico por vez; não redesenhar
páginas fora de Dashboard/navegação; G5–G10 da baseline.

**Scale/Scope**: 13 destinos, 26 entradas de rota atuais (24 no snapshot `INV-017`), 5 grupos, 1 Dashboard com 5 estados principais
(carregando, erro, vazio, parcial/desatualizado, com dados), capturas F03 em 1440/1024/390
light/dark (matriz existente mantida para as demais páginas) e 2 temas. O Dashboard
continua consumindo no máximo um gráfico por vez, com detalhes sob demanda.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio / gate | Status | Evidência / decisão |
| --- | --- | --- |
| I. Integridade Financeira | PASS | Saldo, resultado e dívida continuam vindo do backend; cobertura e frescor são qualificadores, não novos totais. Nenhum cálculo monetário novo no cliente. |
| II. Não Duplicação Econômica | PASS | Compra no cartão continua contada uma vez; pagamento de fatura/transferência/aporte não viram receita/despesa. A UI não cria totais paralelos. |
| III. Isolamento por Usuário | PASS | Qualidade, fatura e contadores são escopados por `userId`; testes de dois usuários serão preservados/ampliados. |
| IV. Proteção Criptográfica e Segredos | PASS | Nenhum segredo/PII novo. O boolean de ocultação não contém valor financeiro. |
| V. Arquitetura Modular | PASS | Alterações em `application` de reporting/connections/invoices; controllers permanecem finos. Novas leituras usam serviços/portas de aplicação; `ModuleBoundaryTest` deve passar. |
| VI. Persistência Imutável e Evolutiva | PASS | Nenhuma migration; nenhum dado novo persistido no servidor. |
| VII. Contrato OpenAPI | PASS | Extensão aditiva de `DashboardSummary` e `SyncStatus`; `openapi.yaml`, `schema.d.ts` e `openapi:check` atualizados juntos. |
| VIII. Reuso e Evolução Incremental | PASS | Reutiliza summary, categories, timeseries, entries, sync status, drawers, query keys e harness; não reescreve fila, sync, faturas ou reconciliação. |
| IX. Integração Bancária com Semântica de Atualização | PASS | Reutiliza qualidade/frescor/cobertura da F01; não redefine timestamps nem contata a Pluggy. |
| X. Automação Explicável, Auditável e Reversível | PASS | Nenhuma automação nova; nenhum dado financeiro é alterado. |
| XI. Backend como Autoridade de Cálculo | PASS | Frontend apenas formata e organiza; cobertura/frescor/fatura são decididas no backend. |
| XII. UX, Acessibilidade e Baixa Carga Cognitiva | PASS | Cinco grupos, até quatro blocos, um gráfico, uma CTA primária, sem cards aninhados, WCAG 2.1 AA e ocultação acessível. |
| XIII. Testes como Parte da Implementação | PASS | Testes de componente, E2E, axe, teclado, filtros, QueryBudgetIT, isolamento e screenshots antes/depois. |
| XIV. Observabilidade sem Vazamento | PASS | Nenhum log/telemetria nova com valores, descrições ou PII. |
| XV. Documentação, ADRs e Evidência | PASS | `research.md`, `data-model.md`, contratos, quickstart, `docs/adr/0009-navigation-dashboard-simplification.md` e evidência visual datada; baseline histórica não é reescrita. |
| Stack e restrições adicionais | PASS | React/TypeScript/Vite/Tailwind e Java/Spring/PostgreSQL/Flyway preservados; nenhuma operação de pagamento ou recomendação de investimento. |
| Portões de qualidade | PASS | Plano inclui `./mvnw verify`, `npm run verify`, `format:check`, `test:e2e`, `openapi:check`, screenshots e axe; falhas preexistentes `KF-001`–`KF-003` permanecem fora do escopo. |

**Constitution Check pós-design**: PASS — o desenho mantém o backend como autoridade, adiciona
somente leitura e metadados de confiança, não cria migration e preserva os contratos/rotas
existentes. Não há violação que exija `Complexity Tracking`.

## Project Structure

### Documentation (this feature)

```text
specs/005-navigation-dashboard-simplified/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── dashboard-summary.md
│   ├── navigation-shell.md
│   ├── dashboard-filters.md
│   └── value-visibility.md
├── checklists/
│   └── requirements.md
└── tasks.md              # criado depois por /speckit.tasks
```

### Source Code (repository root)

```text
client/
├── src/
│   ├── app/
│   │   ├── layouts.tsx                 # action counts da navegação
│   │   └── router.tsx                 # sem novas rotas; URLs preservadas
│   ├── components/layout/
│   │   ├── AppShell.tsx               # grupos, drawer mobile, contadores
│   │   └── navigation.ts              # 5 grupos / 13 destinos
│   ├── features/dashboard/
│   │   ├── pages/DashboardPage.tsx    # orquestração, filtros, estados
│   │   ├── components/
│   │   │   ├── DashboardHero.tsx      # substitui DashboardOverview
│   │   │   ├── DashboardAttention.tsx
│   │   │   ├── DashboardPrimaryChart.tsx
│   │   │   ├── DashboardMovements.tsx
│   │   │   ├── DashboardStates.tsx
│   │   │   ├── DashboardFilters.tsx
│   │   │   ├── DashboardCategoryDrawer.tsx
│   │   │   ├── DashboardDrillDownDrawer.tsx
│   │   │   ├── CategoryChart.tsx
│   │   │   └── TimeSeriesChart.tsx
│   │   ├── visibility/                # contexto, máscara e MoneyText
│   │   ├── api.ts
│   │   └── __tests__/
│   ├── lib/
│   │   ├── api/schema.d.ts            # gerado
│   │   ├── query-keys.ts              # chaves estáveis
│   │   └── invalidation.ts            # syncStatus no dashboard
│   └── screenshots/
│       ├── captures.ts                # capturas de nav mobile/valores ocultos
│       └── mockApi.ts                 # novos campos sintéticos
├── e2e/
│   ├── dashboard.spec.ts
│   ├── a11y-app.spec.ts
│   └── auditRoutes.ts                 # sem remoção de rotas
└── package.json

server/
├── src/main/java/com/deltafinance/
│   ├── reporting/
│   │   ├── api/DashboardController.java
│   │   ├── application/DashboardSummaryView.java
│   │   └── application/ReportingService.java
│   ├── connections/
│   │   ├── api/SyncController.java
│   │   └── api/SyncStatusResponse.java
│   └── invoices/application/           # consulta de fatura próxima
└── src/test/java/com/deltafinance/
    ├── integration/DashboardIT.java
    ├── integration/FinalDashboardIT.java
    ├── integration/QueryBudgetIT.java
    └── architecture/ModuleBoundaryTest.java

specs/001-finance/contracts/openapi.yaml
```

**Structure Decision**: manter o monorepo existente `client/` + `server/`. O plano não cria
módulos de produto novos; a extensão de leitura fica nas camadas `application/api` já existentes.
O Dashboard continua uma feature frontend única, com componentes extraídos apenas quando reduzem
responsabilidade (hero, gráfico principal, atenção e visibilidade).

## Detailed Changes by Component

### 1. Navegação e shell

- `client/src/components/layout/navigation.ts`
  - Substituir os cinco rótulos atuais por: **Início**, **Movimentações**, **Contas e cartões**,
    **Planejamento**, **Configurações**.
  - Destinos: Dashboard; Transações + Reconciliação; Contas + Cartões; Metas + Investimentos +
    Patrimônio; Instituições conectadas + Categorias + Preferências + Privacidade + Conta.
  - Adicionar `kind?: 'routine' | 'admin'` ao grupo para separar visualmente Configurações.
  - Manter `NavigationItem.to` e `end`; nenhuma URL nova/removida.
- `AppShell.tsx`
  - Reutilizar sidebar/rail/drawer. No desktop, mostrar grupos e separar Configurações com
    `border-t`, sem CTA/badge promocional.
  - No mobile, transformar os grupos em seções expansíveis (`<details>`/botão com
    `aria-expanded`), abrindo o grupo da rota atual; os demais ficam acessíveis em até duas
    interações. No tablet, manter rail + tooltip.
  - Manter `aria-current` do `NavLink`, foco visível, Escape e retorno de foco.
  - Contadores: manter `actionCounts`; renderizar apenas `count > 0`; nome acessível.
- `layouts.tsx`
  - `AuthenticatedLayout` passa a consultar `syncStatus` (query key existente, cache 30 s) e
    passar `actionCounts={{ '/reconciliation': pendingInternalMatches }}`.
  - Erro/ausência do status: contador zero, sem badge; não bloquear a página.
- `contracts/navigation-shell.md` documenta grupos, destinos, contadores e comportamento responsivo.

### 2. Contrato de leitura do Dashboard

- `DashboardSummaryView` ganha dois campos aditivos:
  - `balanceQuality` — cobertura e frescor **independentes** para as conexões/contas incluídas no
    filtro atual, com contagens de conexões e contas manuais.
  - `nextInvoice` — próxima fatura com saldo em aberto e vencimento em até 7 dias ou vencida;
    `null` quando não aplicável. Inclui `invoiceId`, `cardAccountId`, `cardLabel`, `dueDate`,
    `outstanding`, `status`, `overdue` e `daysUntilDue`.
- `ReportingService` compõe os campos sem alterar os totais existentes:
  - cobertura: `ConnectionQualityService.summaries(...)` para os `connectionIds` das contas que
    efetivamente compõem `currentBalance` (ACTIVE, BRL, BANK/CASH/WALLET) e respeitam o filtro;
    agregação determinística `ERROR > PARTIAL > UNKNOWN > COMPLETE`; `NOT_APPLICABLE` quando só há
    contas manuais/sem conexões. Conexões só de cartão não qualificam o saldo.
  - frescor: referência do saldo + estado de qualidade (`POSSIBLY_OUTDATED`/`UNKNOWN`) das
    conexões contribuintes; motivo vem do backend, sem inferência pela hora da requisição.
  - fatura: consulta única e escopada por usuário/cartões filtrados, reutilizando a semântica de
    ciclo/vencimento de `invoices`; sem N+1.
  - Nenhum cálculo financeiro novo; `QueryBudgetIT` deve continuar `< 80` consultas.
- `SyncStatusResponse` ganha `pendingInternalMatches` (inteiro) para o contador global de
  Reconciliação; `SyncController` usa `InternalMatchService.countPending(userId)`.
- `contracts/dashboard-summary.md` descreve os campos, enums, nulabilidade, exemplo e regras de
  isolamento/performance.

### 3. DashboardPage e estados

- Manter `filtersFromSearchParams`/`searchParamsFromFilters` como fonte de verdade; extrair para
  helpers puros testáveis se necessário, sem mudar os nomes dos parâmetros.
- Ordem de consultas:
  1. `summary` (sempre) — primeira chamada e primeira pintura;
  2. `syncStatus` (detalhes de conexão; pode chegar depois do hero) e `accounts`/`categories`
     (filtros/chips) em paralelo;
  3. somente a consulta do gráfico ativo (`timeseries` ou `categories` de uma direção);
  4. `recent` habilitada após sucesso do summary;
  5. `drill` apenas com drawer aberto.
- Remover `connectionsApi.connections` do Dashboard: o estado vazio usa
  `balanceQuality.connectionCount`/`manualAccountCount` e as contas do summary.
- `refresh()` invalida summary, categorias, série, entradas e sync status; não invalida consultas
  de outras páginas.
- `invalidation.ts`: incluir `syncStatus` em `invalidateDashboard` (contador de Reconciliação).
- Estados:
  - sem contas/conexões: apenas `DashboardEmptyOnboarding` (uma CTA primária), sem hero zerado;
  - sem movimentações no período: hero mantém o saldo e a composição do resultado mostra
    “Sem movimentações no período”, não `R$ 0,00` artificial; ações de período anterior/limpar
    filtros. `emptyPeriod` deve ser derivado do summary e das entradas recentes, não de uma query
    de categorias que pode estar lazy/ausente;
  - filtros sem resultado: hero qualificado pelo recorte, resultado “Sem resultado para estes
    filtros”, ação de limpar;
  - erro de summary: `DashboardError` com retry, sem valores/zero;
  - falha secundária: `DashboardPartialError` sem esconder saldo/resultado válidos;
  - loading: skeleton com as mesmas dimensões de hero/composição/atenção/gráfico/movimentações.
- Adicionar `data-dashboard-block` apenas aos blocos primários (hero, atenção quando acionável,
  gráfico, movimentações) para medir “até 4” em E2E; filtros/status compacto não recebem o marcador.
- `DashboardLiveRegion` usa o formatador de visibilidade: com valores ocultos anuncia
  “Dashboard atualizado. Valores ocultos.”.

### 4. Hero e composição do resultado

- Substituir `DashboardOverview` por `DashboardHero`:
  - `h2` “Saldo em contas” com valor-âncora, referência, frescor e cobertura;
  - `h3` “Resultado do período” com receitas, despesas e resultado líquido em um único `dl`
    (sem cards aninhados), período explícito e nota “não é fluxo de caixa”;
  - legenda/disclosure “O que entra neste saldo?” com BANK/CASH/WALLET ativas em BRL, inclusão da
    conta marcada como fronteira de investimento e exclusão de cartões/posições/patrimônio/metas/
    reservas separadas;
  - linha secundária de dívida de cartões com link para `/cards`, sem virar segundo número-âncora;
  - remover a faixa “Aportes no período” da primeira dobra; investimentos/patrimônio/metas ficam
    no grupo Planejamento.
- `DashboardStates.BalanceReference` deixa de ser uma nota de card e vira o bloco de
  frescor/cobertura do hero:
  - referência + selo “Desatualizado” na mesma linha/quebra controlada (resolve `VIS-004`);
  - cobertura separada: “Cobertura completa”, “Cobertura parcial”, “Cobertura desconhecida” ou
    “Dados manuais”;
  - ações distintas: “Verificar dados” (frescor) e “Revisar cobertura” (parcial/desconhecida);
  - nunca rotular cobertura parcial como “Saldo total”.
- Testes de hero: `VIS-004` sem badge órfão em 1280/390 e nas capturas 1440/1024/390; cobertura e frescor independentes;
  resultado não é fluxo de caixa; nenhum valor de investimentos na primeira dobra.

### 5. Atenção acionável

- `DashboardAttention` passa a derivar uma lista tipada de itens:
  - transações pendentes (contagem e valores pendentes);
  - movimentos internos aguardando confirmação;
  - fatura próxima/vencida (`summary.nextInvoice`);
  - conexões com ação/cobertura parcial, com nomes quando `syncStatus` estiver disponível e
    contagem genérica do summary como fallback;
  - falha temporária do provedor com ação “Ver conexões”/“Tentar novamente”;
  - status de sincronização indisponível com retry.
- Cada item tem **uma** ação; remover o link global “Abrir transações” que duplicava o item.
- Sem itens: renderizar somente uma linha compacta “Tudo em dia · última sincronização …”, sem
  `Alert` de sucesso em card, sem heading e sem contar como bloco primário.
- “Sem categoria” não entra na atenção; continua no gráfico/tabela de categorias.
- Valores usam `MoneyText` e são mascarados pela visibilidade.

### 6. Gráfico principal único

- Novo `DashboardPrimaryChart` com tabs “Evolução”, “Despesas”, “Receitas” (um único painel
  visível). Apenas o gráfico ativo é montado; os demais painéis não renderizam conteúdo.
- `timeseriesQuery` só é habilitada em “Evolução”; categorias de despesa/receita só na aba
  correspondente. Trocar de aba não refaz o summary nem o gráfico anterior em cache.
- `TimeSeriesChart` mantém séries, tooltip por teclado e tabela; não muda a semântica.
- `CategoryChart`:
  - remove o bloco “Total de despesas/receitas no período” e o total no centro do donut, que
    repetiam o total do hero;
  - o centro do donut mostra o rótulo da direção, não um segundo número-âncora;
  - mantém top 8 + “Outras N categorias”, lista e tabela acessível;
  - `aria-label` sem montante para não duplicar totais nem vazar valores ocultos.
- As tabelas continuam em `<details>` e são alternativas acessíveis; usar divisores/bordas
  simples em vez de card dentro de card.

### 7. Movimentos e drawers

- `DashboardMovements` mantém a lista curta (5–6 itens), “Ver todas” no drawer e os mesmos filtros;
  remove qualquer subtítulo que repita filtros.
- `DashboardCategoryDrawer` e `DashboardDrillDownDrawer` usam `MoneyText`/formatador de
  visibilidade; descrições/aria são mascarados quando oculto.
- `DrillDown` passa a carregar dados estruturados (categoria/período, valor, participação,
  contagem) em vez de uma descrição já formatada com `formatMoney`, para que a troca de
  visibilidade atualize o drawer aberto.
- Abrir drawer não refaz summary/categorias/série; `drillQuery` continua `enabled` apenas com
  drawer aberto e mantém cursor/filtros.

### 8. Ocultação de valores

- Criar `client/src/features/dashboard/visibility/`:
  - contexto/provider com `hidden`, `toggle`, `formatMoney`, `formatCompact` e rótulo acessível;
  - persistência local namespaced por usuário (`namespaceForUser`), sem valores, sem URL, sem
    rede;
  - `MoneyText`: texto visível mascarado (`R$ ••••`) + nome acessível “Valor oculto”;
  - hook `useValueVisibility` para strings de `aria-label`, tooltip, tabela, região viva e
    descrições.
- Aplicar em: `DashboardHero`, `DashboardAttention`, `DashboardMovements`, `DashboardFilters`
  (chips min/max), `DashboardCategoryDrawer`, `DashboardDrillDownDrawer`, `CategoryChart` e
  `TimeSeriesChart`.
- `TimeSeriesChart`: eixos compactos, tooltip, botões de ponto (`aria-label`), tabela e
  `aria-label` do SVG usam o formatador oculto. `CategoryChart`: valores da lista/tabela,
  centro do donut e `aria-label` são mascarados/omitidos.
- Toggle no `PageHeader.actions`: `IconButton` Eye/EyeOff, `aria-pressed`, label
  “Ocultar valores”/“Mostrar valores”, 44 px, sem refetch.
- Nenhum valor pode permanecer em `textContent`, `aria-label`, `title`, tabela, SVG `<text>`,
  tooltip ou região viva quando o modo estiver ativo.

### 9. Backend, contrato e performance

- Alterações Java:
  - `DashboardSummaryView`: adicionar `DashboardBalanceQualityView` e
    `DashboardInvoiceAttentionView` (records de aplicação).
  - `ReportingService`: compor qualidade/cobertura/frescor e fatura próxima; injetar
    `ConnectionQualityService`/`Clock` e uma leitura de faturas por cartão; não duplicar regras de
    ciclo/vencimento.
  - `ConnectionQualityService`: expor `summariesFor(userId, connectionIds)` para leitura filtrada por IDs de conexão
    sem quebrar o `overall` atual.
  - `invoices`: método de aplicação para a próxima fatura devida por cartões filtrados, com uma
    consulta; reutilizar `InvoiceView`/`outstanding` e a semântica de status.
  - `SyncStatusResponse`/`SyncController`: `pendingInternalMatches`.
- OpenAPI:
  - `DashboardSummary` required + `balanceQuality`/`nextInvoice`;
  - schemas `DashboardBalanceQuality`, `DashboardInvoiceAttention`;
  - `SyncStatus.pendingInternalMatches`;
  - regenerar `client/src/lib/api/schema.d.ts`; `npm run openapi:check` limpo.
- `QueryBudgetIT`:
  - manter `< 80` para `/dashboard/summary`;
  - adicionar caso com cobertura e fatura próximas no mesmo fixture;
  - se a leitura de fatura/qualidade elevar o total, otimizar com consulta em lote, não relaxar o
    limite sem justificativa.
- Nenhuma migration; nenhum endpoint novo; nenhuma alteração de cálculo financeiro.

## Test Strategy and Visual Evidence

- **Unit/component (Vitest + RTL + axe)**
  - Navegação: 5 grupos/13 links, ação zero sem badge, contador de reconciliação, deep links,
    drawer mobile expansível, Escape/foco, tooltip do rail.
  - Hero: saldo/legenda, composição sem duplicação, cobertura × frescor independentes (matriz SC-007),
    `VIS-004`, sem faixa de investimentos, dívida de cartão secundária.
  - Atenção: fatura 7 dias/vencida/zerada, sem “sem categoria”, sem bloco vazio, uma ação por
    item, fallback de sync status.
  - Gráfico: um único gráfico, abas, categorias sem total repetido, tabela, drilldown, lazy query.
  - Visibilidade: todos os valores/aria/tooltips/tabelas/regiões vivas mascarados; persistência;
    toggle sem refetch; drawer aberto.
  - Estados: loading/empty/empty period/error/partial; skeleton sem shift.
- **E2E (Playwright)**
  - primeira dobra em 1280×900/390×844 com `data-dashboard-block` ≤ 4;
  - deep link filtrado, reload, back/forward;
  - navegação mobile, contador, axe e teclado;
  - valor oculto em texto e atributos acessíveis;
  - regressão financeira existente (`financial-regression.spec.ts`).
- **Screenshots (harness existente)**
  - antes: `npm run screenshots -- --grep "10-dashboard|10-navigation"` (17 capturas de Dashboard
    já executadas em 2026-11-23) e capturas de navegação existentes;
  - depois: mesmas entradas + estados novos de navegação mobile e valores ocultos, em
    1440/1024/390 light/dark;
  - adicionar `viewports?: ViewportId[]` ao `Capture` do harness apenas se necessário para uma
    captura mobile-only; não inventar imagem manual;
  - não reescrever `specs/002-baseline-inventory/baseline`; registrar hashes/delta no artefato da
    F03.
- **Backend**
  - `DashboardIT`/`FinalDashboardIT`: novos campos, cobertura/frescor, fatura, filtros e
    isolamento entre usuários.
  - `QueryBudgetIT`: resumo < 80.
  - `ModuleBoundaryTest`, `IsolationIT`, `MigrationIT` (sem migration) e `./mvnw verify`.
- **Gates**: `npm run verify`, `npm run format:check`, `npm run test:e2e`, `npm run openapi:check`,
  `./mvnw verify`, screenshots e `axe`; nenhuma falha nova além de `KF-001`–`KF-003`.

## Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| A extensão do summary elevar consultas acima de 80 | Regressão de performance | Consultas em lote; reutilizar `ConnectionQualityService.summaries`; uma consulta de fatura; `QueryBudgetIT` bloqueia. |
| Cobertura agregada não corresponder ao filtro de contas | Saldo qualificado incorretamente | Usar `connectionIdsByAccount` do `ResolvedReportQuery`; se não houver recorte determinável, `coverageState=UNKNOWN`; testes com filtros. |
| Fatura próxima duplicar regra de ciclo/vencimento | Alerta errado | Reutilizar a semântica de `invoices`/`CardOverviewService`; testar limites 7 dias, hoje, vencida e paga. |
| Ocultação vazar por tooltip/aria/SVG | Privacidade falsa | Formatação centralizada + `MoneyText`; varredura de texto e atributos acessíveis; testes de drawer/gráfico/tabela. |
| Navegação mobile colapsada esconder destino | Perda de acesso | Grupo ativo aberto; todos acessíveis em até duas interações; teste de teclado/deep link. |
| Contador global de Reconciliação exigir consulta em todas as páginas | Custo/ruído | Usar cache existente de `syncStatus` (30 s), erro silencioso, sem refetch por rota; medir orçamento. |
| Contrato aditivo quebrar stubs/fixtures | Testes falham em cascata | Atualizar `mockApi`, `Dashboard.test`, E2E e `schema.d.ts` na mesma mudança; `openapi:check`. |
| Refatoração do hero perder `VIS-004` | Regressão visual | Captura antes/depois e asserção de referência+selo na mesma linha em 1280/390 e 1440/1024/390. |
| Gráfico lazy causar flicker/salto | Percepção de lentidão | Skeletons com dimensões finais; cache por query key; apenas gráfico ativo montado. |
| Remover `connections` query mudar estado vazio | Onboarding incorreto | Derivar de `balanceQuality`/accounts; testes sem contas, só manuais e só importadas. |
| Ajustes de labels quebrarem testes financeiros existentes | Falsa regressão | Atualizar apenas expectativas intencionais; manter `financial-regression.spec.ts` e totais. |

## Complexity Tracking

Nenhuma violação constitucional. Não há necessidade de justificar complexidade adicional; a
solução reutiliza a arquitetura e o contrato existentes com extensão aditiva de leitura.

## Phase 0 / Phase 1 Outputs

- `research.md`: decisões e alternativas (resumo agregado, contadores, navegação mobile, gráfico
  único, visibilidade, filtros e evidência).
- `data-model.md`: view models, enums, estado de consulta, relação filtros→queries e preferência
  local.
- `contracts/dashboard-summary.md`, `contracts/navigation-shell.md`,
  `contracts/dashboard-filters.md`, `contracts/value-visibility.md`.
- `quickstart.md`: comandos e roteiro de validação ponta a ponta.
- `docs/adr/0009-navigation-dashboard-simplification.md`: decisões, alternativas e consequências da F03.

## Post-Design Constitution Check

Reavaliado após o desenho: **PASS**. O plano não adiciona cálculo financeiro no cliente, não
remove rotas, não cria migration, mantém o contrato aditivo e cobre os gates de acessibilidade,
isolamento, performance e evidência visual.
