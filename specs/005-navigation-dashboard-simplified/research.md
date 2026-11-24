# Research: Navegação e Dashboard simplificados

**Feature**: `005-navigation-dashboard-simplified`
**Date**: 2026-11-23
**Baseline**: `specs/002-baseline-inventory/baseline/` (snapshot `a6eef76`, 2026-11-22)
**Current HEAD inspected**: `3e2c633` (F01/F02 aplicadas)

**Unknowns**: nenhum `NEEDS CLARIFICATION` permanece. As três clarificações registradas no
`spec.md` estão refletidas nas decisões 1, 2 e 7.

## Escopo da pesquisa

As decisões abaixo foram tomadas depois de inspecionar `navigation.ts`, `AppShell.tsx`,
`layouts.tsx`, `router.tsx`, `DashboardPage.tsx`, `DashboardOverview.tsx`,
`DashboardAttention.tsx`, `TimeSeriesChart.tsx`, `CategoryChart.tsx`, `query-keys.ts`,
`DashboardController`, `ReportingService`, `DashboardSummaryView`, `SyncController`,
`ConnectionQualityService`, `CardOverviewService`, `InvoiceQueryService` e `QueryBudgetIT`.
Também foram conferidos os testes `Dashboard.test.tsx`, `dashboard.spec.ts`,
`financial-regression.spec.ts`, `a11y-app.spec.ts`, `AppShell.test.tsx`, `DashboardIT`,
`FinalDashboardIT` e o harness `screenshots/`.

## Decisão 1 — O resumo do Dashboard agrega confiança e fatura próxima

**Decisão**: estender de forma aditiva `GET /api/v1/dashboard/summary` com:

- `balanceQuality`: cobertura e frescor **independentes**, calculados para as conexões que
  contribuem para as contas incluídas no filtro atual, com contagens de conexões e contas manuais;
- `nextInvoice`: a fatura não paga com saldo em aberto e vencimento em até 7 dias ou já vencida,
  com `invoiceId`, cartão, vencimento, saldo e indicador de atraso; `null` quando não aplicável.

O endpoint continua com os totais atuais (`currentBalance`, `periodResult`, `income`, `expenses`,
`cardOutstandingBalance`, pendências e sincronização). Não há novo endpoint de resumo e não há
recálculo no cliente.

**Rationale**:

- A primeira dobra precisa de saldo, resultado, cobertura/frescor e fatura próxima; obter isso em
  uma única resposta reduz chamadas independentes e evita divergência de filtro.
- `DashboardSummary` já é a fonte autoritativa dos totais e já recebe os filtros de conta/período.
- `ConnectionQualityService.summaries` e `InternalMatchService.countPending` já existem; a
  agregação reutiliza a semântica da F01 sem redefinir frescor/cobertura.
- A fatura próxima precisa da semântica de ciclo/vencimento de `invoices`; o resumo apenas compõe
  uma leitura, sem duplicar regra financeira.
- `QueryBudgetIT` já protege o endpoint com limite de 80 consultas; a extensão será medida e, se
  necessário, implementada com consulta em lote.

**Alternativas consideradas**:

- **Usar `/sync/status` no frontend**: rejeitado para cobertura filtrada, porque o status atual é
  global e não mapeia contas filtradas; também exigiria lógica de agregação no cliente.
- **Usar `/cards/overview` no Dashboard**: rejeitado como dependência principal da primeira dobra,
  porque adiciona uma chamada independente e não resolve cobertura; a semântica de fatura pode ser
  reutilizada internamente pelo backend.
- **Novo `/dashboard/overview`**: rejeitado por duplicar o resumo e criar um segundo contrato
  concorrente; a extensão aditiva é compatível com o cliente atual.

## Decisão 2 — Contador de Reconciliação vem do status de sincronização

**Decisão**: adicionar `pendingInternalMatches` a `GET /api/v1/sync/status` e usar a query
`syncStatus` já existente/cacheada no `AuthenticatedLayout` para passar
`actionCounts={{ '/reconciliation': pendingInternalMatches }}` ao `AppShell`.

**Rationale**:

- `SyncStatus` já é usado pelo Dashboard, Integração e painel de sincronização; a query tem
  `staleTime` de 30 s e não exige endpoint novo.
- O contador fica disponível em qualquer página autenticada, não só no Dashboard, como pede a
  navegação.
- `InternalMatchService.countPending(userId)` já é a fonte do resumo; a extensão é uma leitura
  escopada por usuário.
- Zero não renderiza badge; erro/ausência também não bloqueia a navegação.

**Alternativas consideradas**:

- **Novo endpoint de contadores**: rejeitado por criar superfície extra para um único número.
- **Buscar `/dashboard/summary` no shell**: rejeitado por ser pesado e acoplar a navegação ao
  relatório completo.
- **Contador apenas no Dashboard**: rejeitado porque a navegação deve refletir a pendência em
  qualquer contexto.

## Decisão 3 — Cinco grupos, rotina antes de administração

**Decisão**:

1. **Início**: Dashboard.
2. **Movimentações**: Transações, Reconciliação.
3. **Contas e cartões**: Contas, Cartões.
4. **Planejamento**: Metas, Investimentos, Patrimônio.
5. **Configurações**: Instituições conectadas, Categorias, Preferências, Privacidade, Conta.

Nenhuma URL muda; Faturas continuam no contexto do cartão. O grupo Configurações recebe
tratamento visual secundário, sem CTA/badge promocional.

**Rationale**:

- A navegação atual já tem cinco grupos, mas “Categorias” e “Reconciliação” dividem “Organizar” e
  a rotina não tem prioridade clara.
- A proposta do roadmap F03.1 é explícita; a F03 apenas a implementa sobre os 13 destinos
  existentes.
- Orçamentos/Recorrências não existem; não criar destinos vazios.

**Alternativas consideradas**:

- Manter os rótulos atuais: rejeitado por não separar rotina de administração.
- Adicionar Orçamentos/Recorrências “em breve”: rejeitado por antecipar F06/F07 e criar falsas
  expectativas.

## Decisão 4 — Mobile com grupos expansíveis; desktop/tablet completos

**Decisão**: no drawer mobile, cada grupo é uma seção expansível com o grupo da rota atual aberto
por padrão; os demais podem ser abertos em até duas interações. No desktop, sidebar com todos os
grupos; no tablet, rail com tooltip. O drawer existente continua com foco, Escape e retorno ao
gatilho.

**Rationale**:

- Evita uma lista longa de 13 destinos com peso idêntico no mobile sem remover acesso.
- Mantém o comportamento de rail já testado.
- `aria-expanded` e `details`/botões fornecem semântica e teclado.

**Alternativas consideradas**:

- Mostrar todos os 13 no mobile: rejeitado por carga cognitiva.
- Menu mobile separado com menos destinos: rejeitado por duplicar arquitetura de informação.

## Decisão 5 — Primeira dobra e orquestração de consultas

**Decisão**:

- Ordem da primeira dobra: **hero (saldo + composição do resultado)**, **atenção acionável**,
  **um gráfico**, **últimas movimentações**.
- `summary` é a primeira consulta; `recent` só habilita após sucesso do summary; o detalhe do
  gráfico ativo é lazy; drawers de drill-down só consultam quando abertos.
- Remover `connectionsApi.connections` do Dashboard; o estado vazio usa
  `balanceQuality.connectionCount`/`manualAccountCount` e contas já carregadas.
- O único gráfico tem três abas de visualização (Evolução, Despesas, Receitas), mas apenas uma
  consulta/gráfico é montado por vez.
- Sem contas/conexões: onboarding é o único bloco e nenhum zero artificial é exibido.
- Sem movimentações: o saldo continua; a composição do resultado mostra “Sem movimentações no
  período”, não `R$ 0,00`.

**Rationale**:

- O Dashboard atual dispara summary, duas categorias, série, entries, contas, categorias, sync e
  connections em paralelo e renderiza dois gráficos; isso contraria a primeira dobra e o
  orçamento de consultas.
- Carregar o summary primeiro permite hero/atenção antes do gráfico e das movimentações.
- A query key estável evita refetch ao alternar abas/drawers.

**Alternativas consideradas**:

- Um endpoint único com summary + categorias + série + entries: rejeitado por payload grande,
  cache diferente e baixa coesão.
- Manter todas as queries em paralelo: rejeitado por competir com a primeira pintura.

## Decisão 6 — Um gráfico principal, sem total duplicado

**Decisão**: criar `DashboardPrimaryChart` com abas “Evolução”, “Despesas”, “Receitas”. Apenas o
painel ativo monta `TimeSeriesChart` ou `CategoryChart`. `CategoryChart` deixa de exibir o bloco
“Total de … no período” e o total no centro do donut; o total oficial fica na composição do
resultado do hero. A tabela acessível e o top 8 + “Outras N categorias” permanecem.

**Rationale**:

- Atende “um único gráfico principal visível por vez”.
- Remove a duplicação de receita/despesa em hero, cards, donut e tabela.
- Mantém a análise por categoria e o drill-down.

**Alternativas consideradas**:

- Manter dois gráficos: rejeitado pela carga cognitiva.
- Mostrar o total no donut: rejeitado por duplicar o total do hero; a tabela detalha os valores.

## Decisão 7 — Ocultação de valores no Dashboard com formatação centralizada

**Decisão**: implementar `ValueVisibilityProvider` no Dashboard, com estado local namespaced por
usuário, `MoneyText` e um formatador de visibilidade. O botão Eye/EyeOff fica no
`PageHeader.actions`, com `aria-pressed`, sem refetch. A máscara cobre:

- hero, composição do resultado, dívida de cartões, atenção e chips de valor;
- eixos compactos, tooltips, botões de ponto, `aria-label` do SVG, tabelas e centro do donut;
- movimentações, drawers de categoria/drill-down e descrições;
- região viva e nomes acessíveis (“Valor oculto”).

Nenhum valor permanece em texto, `title`, `aria-label`, tabela, SVG `<text>`, tooltip ou região
viva. Percentuais, contagens, datas e estados de cobertura/frescor podem permanecer se não
permitirem reconstruir o montante.

**Rationale**:

- CSS blur/`aria-hidden` isolado vazaria o valor no DOM/aria.
- Uma preferência global exigiria redesenhar outras páginas; a F03 restringe ao Dashboard.
- A persistência local é coerente com o padrão de tema e não grava dados financeiros.

**Alternativas consideradas**:

- Ocultação global em todas as telas: fora do escopo da F03; registrada como assunção.
- Ocultar apenas texto visível: rejeitado por vazar em tooltip/tabela/aria.

## Decisão 8 — Filtros na URL permanecem a fonte de verdade

**Decisão**: manter `filtersFromSearchParams`/`searchParamsFromFilters` e todos os parâmetros
(`period`, `from`, `to`, `accountId`, `categoryId`, `type`, `origin`, `minAmount`, `maxAmount`;
drill-down `direction`). Nenhum filtro aplicado vive apenas em estado local. `applyFilters` usa
`setSearchParams(..., { replace: false })`; recarregar/voltar/avançar/copiar URL restaura o
recorte. Extrair os helpers puros para um módulo testável, sem mudar o contrato.

**Rationale**:

- Já é um ponto forte da baseline (`INV-023`, `dashboard.spec.ts`).
- A nova hierarquia não pode quebrar deep links nem o botão voltar.
- Chaves de consulta continuam `dashboardSummaryFor`, `dashboardCategoriesFor`,
  `dashboardTimeseriesFor`, `dashboardEntriesFor`; alternar abas/drawers não troca a chave do
  resumo.

**Alternativas consideradas**:

- Guardar filtros em `sessionStorage`/estado global: rejeitado por quebrar compartilhamento e
  back/forward.
- Renomear parâmetros: rejeitado por quebrar links existentes.

## Decisão 9 — `VIS-004` é corrigido no novo hero, com evidência antes/depois

**Decisão**: mover a referência do saldo e o selo de frescor para o hero, em uma linha controlada.
O selo “Desatualizado”/“Ausente” não pode ficar órfão em linha separada no desktop. A cobertura
parcial/desconhecida tem rótulo próprio, distinto do frescor.

**Rationale**:

- `VIS-004` foi reproduzido no código atual (`BalanceReference` dentro do grid de 4 cards) e
  reconfirmado pelo harness em 2026-11-23 (17/17 capturas de Dashboard).
- A hierarquia nova não pode perder a informação de confiança nem repetir o defeito.
- A comparação antes/depois deve usar o mesmo harness.

**Alternativas consideradas**:

- Manter o card “Saldo em contas” e só reduzir a nota: rejeitado por manter a competição de quatro
  cards e não resolver a hierarquia.
- Esconder o selo de frescor: rejeitado por violar a confiança do saldo.

## Decisão 10 — Evidência visual e testes

**Decisão**:

- Reutilizar o harness `screenshots` com `--grep "10-dashboard"` e adicionar apenas:
  - uma captura mobile-only de navegação com o drawer aberto;
  - uma captura de Dashboard com valores ocultos.
- Adicionar `viewports?: ViewportId[]` ao `Capture` se necessário para a captura mobile-only.
- Não reescrever `specs/002-baseline-inventory/baseline/`; registrar hashes/delta em artefato da
  F03 (`quickstart.md`/evidência da implementação).
- Testes de componente/E2E/axe e `QueryBudgetIT` conforme o plano.

**Rationale**:

- G10 exige fixtures sintéticas e curadoria; não inventar screenshots.
- A matriz completa já cobre Dashboard em 5 viewports/light/dark e estados.
- O harness é determinístico e reutilizável.

**Alternativas consideradas**:

- Capturar manualmente: rejeitado por não ser reprodutível.
- Refazer a matriz inteira: rejeitado por escopo; apenas telas/estados afetados.
