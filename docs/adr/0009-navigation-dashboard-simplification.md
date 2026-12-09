# ADR-0009 — Navegação e Dashboard simplificados (F03)

**Status**: aceito; a navegação (cinco destinos de rotina) foi substituída em parte pela feature 026 (`specs/026-shell-4-destinos`)
**Data**: 2026-11-24
**Contexto**: F03 (`specs/005-navigation-dashboard-simplified`), FR-001–FR-062, SC-001–SC-016,
guardrails `G5`–`G10`.

## Contexto

O Dashboard acumulava quatro cards de totais, uma faixa de aportes, dois gráficos e um bloco de
atenção permanente. A navegação misturava rotina e administração: “Categorias” e “Reconciliação”
dividiam “Organizar”, enquanto o saldo não era o número-âncora da primeira dobra. A F03 precisava
reduzir a carga cognitiva sem remover URLs, filtros, drill-down, semântica financeira ou cobertura
de testes. Também era necessário expor confiança do saldo (frescor e cobertura) e a próxima fatura
sem criar um segundo resumo ou recalcular totais no cliente.

## Decisão

1. **Cinco grupos, treze destinos e URLs imutáveis**
   - Grupos: Início; Movimentações; Contas e cartões; Planejamento; Configurações.
   - `Configurações` é o último grupo, com `kind: 'admin'` e separação visual secundária.
   - Faturas permanecem no contexto do cartão; `/invoices/:id` abre o grupo “Contas e cartões” com
     “Cartões” ativo, sem criar destino de menu.
   - Mobile usa drawer com grupos expansíveis e o grupo atual aberto; tablet usa rail com tooltip.
   - Nenhuma rota foi adicionada, removida ou renomeada.

2. **Contrato de leitura aditivo**
   - `DashboardSummary` ganha `balanceQuality` (cobertura/frescor independentes das conexões que
     compõem o saldo filtrado) e `nextInvoice` (fatura não paga, saldo > 0, vencimento em até 7
     dias ou vencida).
   - `SyncStatus` ganha `pendingInternalMatches` para o contador global de Reconciliação.
   - A extensão é aditiva: campos e cálculos existentes permanecem; o backend continua a autoridade
     de cálculo e o frontend apenas formata/organiza.
   - `QueryBudgetIT` mantém `/dashboard/summary` abaixo de 80 consultas, usando leituras em lote.

3. **Primeira dobra Hierárquica**
   - `DashboardHero` usa o saldo em contas como número-âncora, com legenda do recorte, referência e
     frescor juntos (VIS-004), cobertura separada com ações próprias e composição compacta do
     resultado em `dl`.
   - A dívida de cartões permanece secundária; aportes, investimentos, patrimônio e metas saem da
     primeira dobra.
   - Ausência de conta elegível mostra estado de ausência, não `R$ 0,00` artificial.
   - “Precisa de atenção” contém apenas itens acionáveis, uma ação por item, e vira uma linha
     compacta “Tudo em dia” quando vazio. “Sem categoria” permanece no gráfico/tabela.

4. **Um gráfico principal, consultas lazy**
   - `DashboardPrimaryChart` alterna Evolução/Despesas/Receitas e monta apenas o painel ativo.
   - `summary` é a primeira leitura; `recent` só habilita após sucesso; `drill` só com drawer
     aberto. Abrir drawer não refaz o resumo.
   - `CategoryChart` não repete o total do período no cabeçalho nem no centro do donut.
   - Filtros permanecem na URL e o drill preserva o bucket/categoria selecionado.

5. **Ocultação local de valores**
   - `ValueVisibilityProvider`, `MoneyText` e `useValueVisibility` mascaram texto, gráficos,
     tooltips, tabelas, drawers, `aria-label`, `title` e região viva.
   - Persiste apenas o booleano, namespaced por usuário autenticado; sem valores financeiros, URL ou
     servidor. Alternar não dispara consulta.
   - O controle Eye/EyeOff fica no `PageHeader.actions`, com `aria-pressed`, rótulo explícito e alvo
     de 44 px.

6. **Escopo, evidência e testes**
   - Nenhuma migration e nenhuma alteração de regra financeira, sinal, moeda ou arredondamento.
   - Páginas fora de Dashboard/navegação não foram redesenhadas; ajustes fora do escopo receberam
     justificativa em `evidence/validation.md`.
   - OpenAPI e `schema.d.ts` foram atualizados juntos; screenshots antes/depois e hashes ficam em
     `specs/005-navigation-dashboard-simplified/evidence/`.
   - Gates: `npm run verify`, `format:check`, Playwright/axe, screenshots e `./mvnw verify`, com
     `KF-001`–`KF-003` mantidas como falhas preexistentes.

## Alternativas rejeitadas

- **Novo endpoint `/dashboard/overview`**: duplicaria o resumo e criaria dois contratos concorrentes.
- **Calcular cobertura/frescor no frontend via `/sync/status`**: o status é global e não mapeia as
  contas filtradas; a agregação ficaria no cliente, contra a autoridade do backend.
- **Manter quatro cards e dois gráficos**: não resolve a hierarquia, a carga cognitiva e o
  orçamento de consultas.
- **Ocultação global em todas as páginas**: amplia o escopo para telas não especificadas na F03.
- **CSS blur/`aria-hidden` para ocultar valores**: manteria o montante no DOM acessível.
- **Renomear rotas ou remover faturas do contexto do cartão**: quebraria deep links e contratos.

## Consequências

- A primeira dobra fica limitada a até quatro blocos primários; o saldo passa a ser a âncora.
- O contrato OpenAPI cresce de forma compatível; consumidores antigos podem ignorar os campos novos.
- O resumo ganha duas leituras adicionais em lote, cobertas por `QueryBudgetIT` e testes de
  isolamento entre usuários.
- A navegação mobile ganha grupos expansíveis e o contexto de fatura mantém “Cartões” ativo.
- A ocultação exige que todo novo valor monetário do Dashboard use o formatador/`MoneyText`; a
  varredura E2E cobre texto, atributos acessíveis, SVG, tabela, tooltip, drawer e região viva.
- Não há migration, rollback de dados ou alteração de cálculo financeiro. O rollback funcional é
  reverter a UI/contrato aditivo mantendo as URLs e o backend estável.

## Compatibilidade e rollback

- URLs, filtros, `GET /dashboard/summary` (campos existentes), `/reports/entries` e drawers
  preservados.
- `balanceQuality`/`nextInvoice`/`pendingInternalMatches` são campos aditivos; `openapi:check`
  permanece limpo.
- Reverter a F03 não exige migração; basta restaurar a hierarquia/consultas e manter os campos
  aditivos ignorados.

## Nota de substituição (feature 026, 09/12/2026)

A decisão 1 (cinco grupos de rotina) foi substituída: a navegação tem **quatro destinos** — Início,
Extrato (`/transactions`), Planejar (`/budgets`) e Patrimônio (`/wealth`) — com "+" central no celular e
"Novo" na lateral do desktop. Contas e cartões, Investimentos, Contas fixas e Metas passam a seções de
Planejar e Patrimônio; Configurações, tema e "Ocultar valores" ficam no menu do avatar. As URLs
continuam imutáveis. O restante desta ADR (Dashboard, cobertura e frescor) segue vigente até as
features 029–034.
