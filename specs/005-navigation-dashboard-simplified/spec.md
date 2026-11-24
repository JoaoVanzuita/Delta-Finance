# Feature Specification: Navegação e Dashboard simplificados

**Feature Branch**: `005-navigation-dashboard-simplified`

**Created**: 2026-11-23

**Status**: Draft

**Input**: Criar a Feature F03 — Navegação e Dashboard simplificados. Reduzir carga cognitiva, melhorar a hierarquia da navegação e permitir entender rapidamente posição financeira e ações relevantes, sem redesenhar as demais páginas nem alterar regras financeiras.

## Contexto e baseline de referência

Esta especificação parte do snapshot de **2026-11-22** (commit
`a6eef76310483596b8be504a909191811ec31b50`) do pacote
`specs/002-baseline-inventory/baseline/`. A baseline é usada como referência datada; o código, o
contrato OpenAPI e os testes da branch corrente foram conferidos antes de registrar as decisões de
reuso, conforme `G8` e `G9`.

A branch corrente (`feature/roadmap-f03-dashboard-navigation`, HEAD
`3e2c633b66626dc62f728274a5ef28a260447e51`, de **2026-11-23**) já contém as Features F01
(qualidade, frescor e cobertura) e F02 (jornada de instituições conectadas). O delta em relação ao
snapshot está registrado nos fatos confirmados abaixo; a evidência histórica de 2026-11-22 não é
reescrita.

### IDs de baseline pertinentes

| ID | Relação com a F03 | Como a F03 usa |
| --- | --- | --- |
| `INV-017` | Frontend: rotas, layouts, navegação e proteção de sessão; 24 rotas e 19 chunks lazy. | A F03 reorganiza apenas a apresentação dos destinos existentes e preserva todas as rotas e o comportamento de sessão. |
| `INV-023` | Frontend dashboard: resumo, gráficos, filtros, movimentos e drawers de drill-down. | A F03 evolui a hierarquia do Dashboard reutilizando as chamadas, os filtros na URL, os drawers e o drill-down existentes. |
| `INV-029` | Frontend settings: shell e preferências. | A F03 mantém as páginas administrativas acessíveis no grupo de Configurações e preserva a navegação secundária de settings. |
| `INV-031` | Contrato OpenAPI 3.1 com 64 paths e 87 operações no snapshot. | A F03 só estende o contrato se o resumo precisar expor cobertura e frescor agregados; nenhuma operação existente muda de semântica. O contrato corrente tem 65 paths e 88 operações após F01/F02. |
| `INV-035` | Testes frontend: 43 arquivos e 197 declarações no snapshot. | A F03 preserva a suíte e adiciona testes de interação, acessibilidade, filtros e privacidade. |
| `INV-036` | Testes E2E Playwright: 15 specs e 27 rotas de auditoria. | A F03 preserva as rotas auditadas e adiciona cenários de navegação, deep link, Dashboard e ocultação de valores. |
| `INV-037` | Harness visual determinístico com 59 entradas e 230 variantes e fixtures sintéticas. | A F03 reutiliza o harness e as fixtures para comparação antes/depois; nenhuma captura é inventada ou produzida fora do fluxo existente. |
| `VIS-004` | `/dashboard`, desktop claro, estado normal: a referência do card “Saldo em contas” quebra em várias linhas e “desatualizado” fica isolado. | A referência e o estado de frescor devem permanecer visíveis no novo hero, sem texto órfão e sem esconder a confiança do saldo. A reprodução antes da mudança é obrigatória. |
| `QA-002` | `npm run verify`: 210 testes frontend aprovados no snapshot. | A F03 não pode reduzir contagens nem introduzir falhas; os testes novos se somam à suíte. |
| `QA-004` | `npm run test:e2e`: 91 execuções aprovadas no snapshot. | A F03 preserva os fluxos atuais e amplia a cobertura de Dashboard/navegação. |
| `QA-005` | `npm run openapi:check`: contrato e `schema.d.ts` sincronizados. | Toda extensão de contrato exigida pela cobertura e frescor agregados deve manter o check limpo (`G7`). |
| `QA-013` | `npm run screenshots`: 230/230 capturas na segunda execução; 229/230 idênticas (`RISK-013`). | A F03 usa o mesmo harness para o antes/depois e aceita a limitação conhecida do spinner de login. |
| `QA-001` | `./mvnw verify`: 352 aprovados, 3 falhas preexistentes em `InvoiceIT` (`KF-001`–`KF-003`). | A F03 não corrige nem agrava essas falhas; qualquer mudança de backend deve passar os demais testes e não introduzir novas falhas. |

### Guardrails aplicados

| Guardrail | Aplicação na F03 |
| --- | --- |
| `G5` | Saldo, resultado, atenção, filtros, cobertura e contadores são sempre escopados pelo usuário autenticado. Nenhuma agregação, fixture ou captura cruza titulares. |
| `G6` | Nenhum valor financeiro real, PII, token, Item ID integral ou payload bancário em código, teste, log, screenshot ou baseline. As fixtures sintéticas existentes são reutilizadas. |
| `G7` | Se o resumo precisar de campos agregados de cobertura e frescor, atualizar `specs/001-finance/contracts/openapi.yaml`, regenerar `client/src/lib/api/schema.d.ts` e manter `npm run openapi:check` limpo. Nenhuma operação existente muda de contrato. |
| `G8` | Antes de substituir a hierarquia atual, citar `INV-023`, os componentes e chamadas existentes e os testes que comprovam o comportamento. A F03 reutiliza summary, categories, timeseries, entries, sync status, drawers e query keys. |
| `G9` | O snapshot é datado. Os deltas de F01/F02 e desta feature são registrados com commit/data; a baseline de 2026-11-22 permanece intacta. |
| `G10` | A comparação visual usa o harness determinístico, fixtures sintéticas, manifesto sanitizado e curadoria existente. A matriz completa continua fora do Git. |

### Fatos confirmados na branch corrente

| Fato | Evidência atual | Implicação para a F03 |
| --- | --- | --- |
| A navegação já tem cinco grupos e 13 destinos, mas a semântica ainda não é a da F03. | `client/src/components/layout/navigation.ts`: “Visão geral”, “Meu dinheiro”, “Planejar”, “Organizar”, “Configurações”. `AppShell.test.tsx` fixa os cinco rótulos atuais. | A F03 deve evoluir os grupos para a hierarquia de rotina × administração, sem criar destinos, remover URLs ou duplicar páginas. |
| O AppShell já oferece sidebar no desktop, rail com tooltip no tablet e drawer no mobile. | `AppShell.tsx`; teste de drawer, Escape, retorno de foco e fechamento ao navegar. | Reutilizar o shell e os padrões de foco; a mudança é de agrupamento, rótulos e prioridade visual. |
| O suporte a contadores de ação já existe, mas não é alimentado pela navegação autenticada. | `AppShell.actionCounts`; `AuthenticatedLayout` renderiza `<AppShell>` sem contadores. | A F03 deve ligar contadores somente a pendências reais, sem badge de zero. |
| O Dashboard atual chama summary, categorias (despesa e receita), série temporal, entradas recentes, contas, categorias, status de sync e conexões. | `DashboardPage.tsx`; `dashboard/api.ts`; query keys `dashboardSummary`, `dashboardCategories`, `dashboardTimeseries`, `dashboardEntries`, `accounts`, `categories`, `syncStatus`, `connections`. | Reutilizar as chamadas; não criar um segundo resumo nem recalcular totais no cliente. |
| A primeira dobra atual tem mais de quatro blocos primários. | Hero “Resultado do período”, quatro cards (Receitas, Despesas, Saldo em contas, Saldo devedor de cartões), faixa de aportes, bloco de atenção, dois gráficos e últimas movimentações. | A F03 precisa eleger o saldo como âncora, compactar o resultado, remover a faixa de investimentos da primeira dobra e exibir um gráfico por vez. |
| Os filtros já vivem na URL e sobrevivem a recarregar, voltar e avançar. | `filtersFromSearchParams`/`searchParamsFromFilters`; parâmetros `period`, `from`, `to`, `accountId`, `categoryId`, `type`, `origin`, `minAmount`, `maxAmount`; teste E2E de URL e `goBack`. | Preservar exatamente o contrato de filtros e a fonte de verdade da URL. |
| O drill-down já usa `reports/entries` com cursor e mantém o contexto por drawer. | `DashboardCategoryDrawer`, `DashboardDrillDownDrawer`, `drillQuery`; `INV-023`; testes do Dashboard. | Manter drawer, cursor e filtros; abrir drawer não pode refazer todas as consultas do resumo. |
| `VIS-004` foi reproduzido no código atual e reconfirmado pelo harness em 2026-11-23. | `DashboardStates.tsx` (`BalanceReference`) renderiza a referência e o badge no rodapé do card “Saldo em contas”; em `xl:grid-cols-4` a nota estreita quebra e “desatualizado” fica isolado. `npm run screenshots -- --grep "10-dashboard"` gerou 17/17 capturas de Dashboard, incluindo `10-dashboard.png` e `10-dashboard--390-light.png`, com o mesmo defeito. | Corrigir no novo hero, mantendo a referência e o estado de frescor legíveis em 1280 e 390; a comparação antes/depois usa o mesmo harness. |
| O resumo atual separa saldo, resultado, receitas, despesas e dívida de cartões, mas não expõe cobertura agregada; o status consolidado já tem qualidade geral e por conexão. | `DashboardSummaryView`/OpenAPI `DashboardSummary`: `currentBalance`, `currentBalanceReferenceAt`, `income`, `expenses`, `periodResult`, `cardOutstandingBalance`, `lastSuccessfulSyncAt`; `/sync/status` expõe `overallQuality` (contagens por estado) e `/connections/{id}/quality` expõe `coverageState`/`coverageSummary` (F01). | O hero usa `currentBalanceReferenceAt` para frescor e o estado de qualidade das conexões que contribuem para o saldo para cobertura. Se o recorte filtrado não puder ser determinado, exibe cobertura desconhecida; nunca presume cobertura total. |
| O saldo atual tem composição definida e a marcação de investimento não o altera. | `ReportingService.currentBalance`: contas `ACTIVE`, BRL, tipos `BANK`/`CASH`/`WALLET`; `AccountDetailPage` informa que a marcação de fronteira de investimento “não altera o saldo”; reservas são metadados separados e não são somadas ao `currentBalance`. | O hero reutiliza o agregado sem criar nova regra; a legenda deve explicar o recorte e a fronteira de investimento. |
| O resultado do período já tem semântica de relatório, distinta de fluxo de caixa. | `ReportQueryResolver`: semana segunda–domingo, mês/ano calendário, `from`/`to` até 366 dias, fuso `America/Sao_Paulo`; `ReportEntryAssembler`: apenas `POSTED`/`RECONCILED`, datas `postedOn`/`occurredOn`, transferências e aportes de investimento fora, compras de cartão como itens de fatura e reembolsos vinculados reduzindo despesa. | Preservar a semântica e explicar no Dashboard que o resultado não é fluxo de caixa; nenhum total é recalculado no cliente. |
| Não existe controle de ocultação de valores. | Busca por “ocultar valores”, preferência de privacidade e máscara monetária não encontra componente/contexto; só existem tema e cor de destaque em Preferências. | A F03 precisa introduzir a ocultação no Dashboard e garantir que gráficos, tabelas, tooltips e nomes acessíveis também sejam mascarados. |
| O bloco de atenção atual não lê vencimento de fatura nem volume de “sem categoria”. | `DashboardAttention` usa `pendingCount`, `pendingInternalMatches` e `/sync/status`; `/cards/overview` expõe `nextDueDate`/`nextDueInvoice`; `/dashboard/categories` expõe “Sem categoria” com `transactionCount`. | A F03 inclui fatura próxima como atenção e mantém “sem categoria” como informação secundária, sem criar limiar novo nem inventar alerta. |
| O Dashboard já tem testes de interação, acessibilidade e regressão financeira. | `Dashboard.test.tsx` (14 casos), `dashboard.spec.ts`, `financial-regression.spec.ts`, `a11y-app.spec.ts`; `INV-035`, `INV-036`. | Preservar os totais e os fluxos cobertos; atualizar expectativas somente quando a nova hierarquia for intencional e documentada. |
| O harness cobre Dashboard em desktop, desktop-wide, tablet, mobile-sm, mobile e dark, além de loading, empty, error, income categories e drilldown. | `visual/manifest.json` `CAP-029`–`CAP-045`; `evidence/visual/matrix.md`. | Reutilizar as entradas para antes/depois; adicionar somente estados/rotas afetados, sem ampliar a matriz para páginas fora do escopo. |

### Lacunas confirmadas

| Lacuna | Efeito atual | O que a F03 deve entregar |
| --- | --- | --- |
| A navegação mistura rotina e administração. | “Categorias” e “Reconciliação” dividem o grupo “Organizar”; a rotina diária não tem hierarquia clara e as tarefas técnicas ficam no mesmo nível. | Cinco grupos com prioridade de rotina: Início, Movimentações, Contas e cartões, Planejamento e Configurações. |
| O saldo não é a âncora da primeira dobra. | O maior número é o resultado do período; o saldo aparece em um card secundário e a referência quebra (`VIS-004`). | Hero com saldo em contas, referência/frescor e composição compacta do resultado. |
| A primeira dobra acumula cards e dois gráficos. | Receitas, despesas, saldo, dívida, aportes, atenção, evolução e categorias competem pela atenção. | No máximo quatro blocos primários e um único gráfico visível por vez. |
| A faixa de aportes coloca investimentos no mesmo nível do caixa. | “Aportes no período” aparece logo abaixo dos indicadores de caixa. | Posições de investimento, patrimônio e metas saem da primeira dobra e ficam disponíveis sob demanda; a conta de caixa marcada como fronteira de investimento continua no saldo em contas. |
| Atenção mistura pendências reais com um painel permanente de sincronização e um alerta de sucesso, e não sinaliza fatura próxima. | O bloco ocupa espaço mesmo quando não há ação, pode exibir alerta sem ação e não usa o vencimento de fatura já disponível em `/cards/overview`. | Bloco somente com pendências acionáveis, incluindo fatura próxima; sem ação, um estado compacto de “em dia”; “sem categoria” fica secundária no gráfico/tabela. |
| Não há ocultação de valores. | Qualquer pessoa ao lado da tela vê saldo, resultado, gráficos e tooltips. | Controle de ocultação que protege todos os valores monetários, inclusive acessibilidade. |
| A cobertura agregada não é exibida junto do saldo. | Frescor fica em uma nota de card e cobertura detalhada exige abrir a integração. | Estados de cobertura e frescor junto ao saldo quando afetar a confiança, com ação de revisão. |

### Rastreabilidade com a Fase 03 do roadmap

| Item do roadmap | Cobertura nesta especificação |
| --- | --- |
| `F03-FE-01`–`F03-FE-03` (agrupar, preservar URLs, reduzir destinos com peso idêntico) | FR-001–FR-007, FR-009, FR-059; SC-003, SC-004 |
| `F03-FE-04` (contador apenas com ação real; sem badge de zero) | FR-008; SC-004, SC-013 |
| `F03-FE-05` (rail com tooltip; drawer no mobile) | FR-007, FR-010; SC-008, SC-009 |
| `F03-FE-06` (Reconciliação pelo contador e por transações) | FR-008–FR-010, FR-036; SC-004, SC-013 |
| `F03-FE-07` (Categorias gerenciáveis e correção na transação) | FR-009, FR-011 |
| `F03.2` (hero de saldo, resultado compacto, atenção, um gráfico, movimentações) | FR-012–FR-028; SC-001, SC-002, SC-010 |
| `F03.3` (simplificação visual, sem cards aninhados nem totais repetidos) | FR-016–FR-023, FR-046; SC-005, SC-010 |
| `F03-BE-01`–`F03-BE-03` (resumo agregado, cobertura sem recalcular pipeline, orçamento de queries) | FR-014, FR-026, FR-029–FR-033, FR-048; SC-007, SC-012 |
| `F03-FE-08`–`F03-FE-11` (hero primeiro, detalhes lazy, filtros/query keys estáveis, skeletons) | FR-025, FR-026, FR-040–FR-044; SC-003 |
| `F03.5` (ocultação também em gráficos e labels acessíveis) | FR-049–FR-055; SC-006, SC-014 |
| `F03.6` (screenshots, estados, filtros, teclado, axe) | FR-056–FR-062; SC-008, SC-011, SC-012 |

### Terminologia

| Termo no produto | Significado | Evitar |
| --- | --- | --- |
| Saldo em contas | Soma dos saldos atuais de contas ativas em BRL dos tipos BANK, CASH e WALLET, com data de referência. Inclui a conta marcada como fronteira de investimento, pois a marcação não altera o saldo. Não inclui cartões, dívida, posições de investimento, patrimônio, metas ou reservas separadas somadas por fora. | Chamar de “saldo total”, “patrimônio” ou “dinheiro livre” sem explicar o recorte; excluir a fronteira de investimento sem mudar a regra. |
| Período do Dashboard | Semana segunda–domingo, mês/ano calendário ou intervalo personalizado de até 366 dias, no fuso `America/Sao_Paulo`. O saldo é posição atual; o resultado é do período. | Usar o período do resultado como data do saldo ou vice-versa. |
| Receitas | Entradas efetivadas/reconciliadas no período, excluindo transferências entre contas próprias, aportes de investimento e créditos em cartão; proventos classificados como receita entram. | Somar aportes, transferências ou entradas de cartão. |
| Despesas | Saídas efetivadas/reconciliadas e compras de cartão do período, excluindo pagamento de fatura, transferências, aplicações e `PENDING`; reembolsos/estornos vinculados reduzem a despesa. | Contar a compra no cartão e o pagamento da fatura como duas despesas. |
| Resultado do período | Receitas menos despesas efetivas do período; não é fluxo de caixa nem variação de saldo. Compra no cartão conta uma vez na data da compra; pagamento de fatura não é nova despesa. | Chamar de “fluxo de caixa” ou “sobra de caixa”. |
| Referência do saldo | Data/hora dos saldos que compõem o saldo em contas. | Usar a hora da requisição ou a data do período como se fossem a referência do saldo. |
| Frescor | Idade da referência do saldo em relação ao momento da consulta, segundo a semântica existente. | Dizer “atualizado agora” ou “tempo real”. |
| Cobertura | Produtos/recursos disponíveis e importados para as conexões que compõem o resumo. | Converter cobertura parcial/desconhecida em zero ou “sem dados”. |
| Cobertura parcial/desconhecida | Alguma conta ou produto elegível não pôde ser confirmado/importado; o saldo conhecido é incompleto e não pode ser apresentado como total. | Dizer “saldo total” ou “saldo completo” quando falta cobertura. |
| Desatualizado | O saldo conhecido está completo para o que foi confirmado, mas a referência é mais antiga que o limite de frescor. | Chamar de “parcial” apenas porque a data está velha. |
| Precisa de atenção | Pendências reais que exigem uma ação da pessoa: consentimento/autorização, dado parcial, fatura com saldo em aberto e vencimento em até 7 dias ou vencida, transações pendentes e reconciliação aguardando confirmação. | Alertas informativos sem ação, sucesso permanente ou aviso genérico de “erro”. |
| Informação secundária | Dado útil que não exige decisão imediata, como a distribuição de “Sem categoria” no gráfico/tabela de categorias. | Transformar em alerta de “Precisa de atenção” sem limiar validado. |
| Ocultar valores | Preferência de exibição que substitui valores monetários por máscara em toda a superfície do Dashboard. | Esconder apenas o texto visível e deixar valores em tooltip, tabela ou nome acessível. |
| Primeira dobra | Área visível sem rolagem em 1280×900 e 390×844, excluindo cabeçalho, navegação e barra de filtros. | Contar blocos que só aparecem após rolagem. |
| Bloco primário | Seção com título próprio que carrega um total financeiro, alerta acionável ou gráfico. | Contar filtros, cabeçalho, rodapé ou chips como bloco primário. |

## Clarifications

### Session 2026-11-23

- Q: O roadmap inclui “fatura próxima” e “transações sem categoria em volume relevante” em “Precisa de atenção”, mas o resumo atual só expõe transações pendentes, conciliação e estado de sincronização; quais desses sinais devem entrar na F03? → A: Incluir apenas fatura próxima (saldo em aberto > 0 e vencimento em até 7 dias ou já vencida); “sem categoria” permanece no gráfico/tabela de categorias como informação secundária, sem limiar novo nesta feature.
- Q: Como o saldo deve se apresentar quando a cobertura é parcial/desconhecida e/ou a referência está velha? → A: Cobertura e frescor são estados independentes no hero. Cobertura parcial/desconhecida qualifica o total como incompleto e nunca é exibida como “saldo total”; desatualizado qualifica um total conhecido como velho. Os dois estados podem coexistir, cada um com rótulo, explicação e ação próprios.
- Q: Qual deve ser a definição do saldo-âncora da F03, considerando que o agregado atual inclui a fronteira de investimento e não soma reservas separadas? → A: Reutilizar exatamente o `currentBalance` atual: contas ativas em BRL dos tipos BANK, CASH e WALLET, incluindo a conta marcada como fronteira de investimento; cartões, posições de investimento, patrimônio, metas e reservas separadas não entram. Rótulo preciso (“Saldo em contas”) e legenda curta, sem alterar regra financeira.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Entender a posição financeira na primeira dobra (Priority: P1)

A pessoa abre o Dashboard para saber como está financeiramente hoje. Sem rolar, ela identifica o
saldo em contas, o resultado do período com receitas e despesas, se o saldo está
desatualizado ou com cobertura parcial e quais pendências realmente exigem ação. Um único gráfico
e uma lista curta de movimentações completam a leitura.

**Why this priority**: É o valor central da F03. A rotina diária começa pelo saldo e pelo resultado;
se esses números não estiverem claros e confiáveis, as demais áreas perdem prioridade.

**Independent Test**: Abrir o Dashboard com as fixtures sintéticas em 1280×900 e 390×844 e verificar
que saldo, resultado, período, referência, frescor, cobertura e atenção acionável são identificáveis sem rolagem,
com no máximo quatro blocos primários e um gráfico visível.

**Acceptance Scenarios**:

1. **Given** existem contas e movimentações no período, **When** a pessoa abre `/dashboard` em
   1280×900, **Then** o saldo em contas é o número-âncora, o resultado do período aparece
   em composição compacta com receitas, despesas e resultado líquido, e a referência do saldo está
   visível junto do valor.
2. **Given** o saldo tem referência fresca e cobertura completa, **When** a primeira dobra é exibida,
   **Then** o estado de frescor é compacto e não usa alerta; nenhuma ação de revisão é sugerida sem
   necessidade.
3. **Given** a referência do saldo tem mais de 24 horas e a cobertura é completa, **When** a pessoa
   vê o saldo, **Then** o total conhecido permanece visível com o selo “Desatualizado” e uma ação
   para verificar os dados disponíveis; ele não é rotulado como parcial.
4. **Given** a cobertura é parcial ou desconhecida, **When** a pessoa vê o saldo, **Then** o hero
   qualifica o valor como “Saldo parcial”/“Cobertura parcial” ou “não informada”, explica o que falta
   e oferece uma ação para revisar conexões/cobertura; o valor não é apresentado como total.
5. **Given** a referência está velha e a cobertura é parcial, **When** a pessoa vê o saldo,
   **Then** os dois estados aparecem de forma independente, com rótulos e ações distintos, sem
   fundir “parcial” e “desatualizado”.
6. **Given** a pessoa usa 390×844, **When** o Dashboard carrega, **Then** a hierarquia se mantém, não
   há rolagem horizontal e a referência com o estado de frescor não fica órfã nem truncada.
7. **Given** existem pendências reais, **When** a primeira dobra é exibida, **Then** “Precisa de
   atenção” mostra somente itens acionáveis e cada item tem uma única ação.
8. **Given** não há pendências reais, **When** o Dashboard carrega, **Then** não existe um bloco
   permanente de atenção nem alerta de sucesso ocupando espaço; há apenas uma linha compacta de
   status.
9. **Given** existem investimentos, patrimônio ou metas, **When** a primeira dobra é exibida,
   **Then** nenhum valor dessas áreas aparece acima do gráfico principal nem compete com o saldo de
   caixa.
10. **Given** o resumo está carregando, **When** o esqueleto é exibido, **Then** ele preserva a
    estrutura final (hero, composição, atenção, gráfico) e não desloca o layout ao concluir.
11. **Given** a consulta de série temporal ou categorias falha, **When** o resumo está disponível,
    **Then** saldo, resultado e referência continuam válidos e a falha secundária é explícita e
    acionável.

---

### User Story 2 - Navegar por grupos que refletem a rotina (Priority: P1)

A pessoa precisa alternar entre a visão geral, as movimentações, as contas/cartões, o planejamento e
as configurações. Ela encontra cinco grupos compreensíveis, com a rotina primeiro e a administração
depois, mantendo os mesmos endereços e a possibilidade de favoritar ou compartilhar links.

**Why this priority**: A navegação é o mapa do produto. Agrupar corretamente reduz decisões por tela
e evita que tarefas administrativas disputem atenção com a rotina.

**Independent Test**: Percorrer os 13 destinos atuais em desktop, tablet e mobile, abrir deep links
diretos e confirmar que cada URL continua renderizando a mesma área, com o grupo e o item ativo
corretos.

**Acceptance Scenarios**:

1. **Given** a pessoa está autenticada, **When** a navegação é exibida, **Then** existem exatamente
   cinco grupos: Início, Movimentações, Contas e cartões, Planejamento e Configurações, nessa ordem.
2. **Given** a pessoa acessa `/transactions`, `/reconciliation`, `/cards/acc-card`,
   `/invoices/inv-open`, `/investments?tab=contributions`, `/wealth`, `/goals`,
   `/settings/integration`, `/settings/preferences`, `/settings/privacy` ou `/account` diretamente,
   **Then** a rota renderiza a mesma área e o item correspondente aparece ativo no grupo correto.
3. **Given** a pessoa usa 1280 px, **When** a sidebar é exibida, **Then** os cinco grupos e seus
   rótulos são legíveis e a área atual é destacada sem depender apenas de cor.
4. **Given** a pessoa usa 768 px, **When** a navegação é exibida, **Then** o rail mantém os ícones
   com tooltip e o destino atual identificável.
5. **Given** a pessoa usa 390 px, **When** abre o drawer, **Then** vê os cinco grupos, o grupo atual
   expandido e os demais acessíveis em até duas interações, com alvos de toque de pelo menos 44 px.
6. **Given** existe contagem de reconciliação ou transações pendentes maior que zero, **When** a
   navegação é exibida, **Then** o contador aparece no destino correspondente com nome acessível; se
   a contagem for zero, nenhum badge é renderizado.
7. **Given** a pessoa usa teclado, **When** percorre a navegação e abre/fecha o drawer, **Then** o
   foco é visível, previsível e retorna ao gatilho ao fechar com Escape.
8. **Given** a pessoa está em uma página administrativa, **When** compara com a rotina, **Then** o
   grupo Configurações é o último e não recebe destaque primário, badge ou CTA concorrente.
9. **Given** a pessoa quer reconciliar movimentos, **When** usa o contador do Dashboard ou a
   navegação, **Then** chega a `/reconciliation` sem perder o contador nem o contexto.
10. **Given** a pessoa quer corrigir uma categoria, **When** abre uma transação, **Then** a correção
    continua disponível na própria transação e a gestão de categorias continua acessível em
    Configurações.

---

### User Story 3 - Agir somente no que precisa de atenção (Priority: P2)

A pessoa vê no Dashboard apenas pendências que exigem uma decisão: consentimento ou autorização
expirada, dado parcial, fatura próxima, transações pendentes relevantes e reconciliação aguardando
confirmação. Cada item leva ao lugar certo com uma ação clara; quando está tudo em dia, o Dashboard
não reserva um bloco permanente para isso.

**Why this priority**: Alertas sem ação e painéis permanentes ensinam a pessoa a ignorar o aviso. A
F03 precisa recuperar a confiança no bloco de atenção depois da primeira dobra.

**Independent Test**: Simular cada estado de atenção isoladamente e combinados, verificar ação,
contagem, destino, mensagem e ausência do bloco quando não há pendência.

**Acceptance Scenarios**:

1. **Given** existem transações pendentes e movimentos internos aguardando confirmação, **When** a
   pessoa vê “Precisa de atenção”, **Then** cada item mostra a contagem, o valor pendente quando
   aplicável e uma única ação para revisar.
2. **Given** uma conexão exige renovação de consentimento ou correção de credencial, **When** a
   pessoa vê o item, **Then** a mensagem diz qual é o próximo passo e leva à revisão da integração,
   sem instruir a trocar credenciais quando a falha é temporária.
3. **Given** o provedor falhou temporariamente, **When** a pessoa vê o estado, **Then** é informada de
   que os dados anteriores continuam disponíveis e uma nova tentativa ocorrerá, sem ação falsa.
4. **Given** o status de sincronização não pôde ser consultado, **When** a pessoa vê o Dashboard,
   **Then** o saldo e o resultado continuam visíveis, o aviso é explícito e há ação de tentar
   novamente.
5. **Given** não há pendências e a sincronização está em dia, **When** o Dashboard carrega,
   **Then** não há alerta de sucesso em card, nenhuma ação de revisão e nenhum bloco de atenção
   contando como primário.
6. **Given** há mais de três conexões com ação necessária, **When** o bloco é exibido, **Then** as
   três primeiras são listadas, o restante é resumido e existe um único caminho para revisar todas.
7. **Given** a pessoa chega ao Dashboard por link filtrado, **When** uma pendência é acionada,
   **Then** o destino preserva o contexto aplicável e não perde os filtros válidos.
8. **Given** existe uma fatura com saldo em aberto maior que zero e vencimento em até 7 dias (ou já
   vencida), **When** a pessoa vê “Precisa de atenção”, **Then** a fatura aparece com o cartão, o
   vencimento e uma única ação para revisar; se não houver fatura nessa condição, nenhum item é
   inventado.
9. **Given** existem muitos lançamentos sem categoria, **When** a pessoa vê a primeira dobra,
   **Then** eles não ocupam “Precisa de atenção” nesta feature; a informação continua no gráfico e na
   tabela de categorias.

---

### User Story 4 - Explorar detalhes sob demanda (Priority: P2)

A pessoa quer trocar entre evolução e categorias, abrir um drill-down, conferir a tabela acessível ou
refinar por conta, categoria, tipo, origem e valor. Esses detalhes continuam disponíveis, mas não
ocupam a primeira dobra nem criam um segundo gráfico concorrente.

**Why this priority**: A simplificação não pode custar capacidade analítica. Filtros na URL e
drill-down são pontos fortes da baseline e precisam sobreviver intactos.

**Independent Test**: Alternar o gráfico, abrir drawers de categoria, período e movimentações,
aplicar filtros avançados, recarregar, voltar/avançar e copiar a URL; verificar que os mesmos dados e
filtros são restaurados.

**Acceptance Scenarios**:

1. **Given** o Dashboard tem dados, **When** a primeira dobra é exibida, **Then** há um único gráfico
   principal visível e um controle de alternância entre evolução e distribuição por categoria.
2. **Given** a pessoa escolhe “Despesas” no gráfico de categorias, **When** alterna para “Receitas”,
   **Then** vê a distribuição de receitas sem sair do Dashboard e sem abrir um segundo gráfico.
3. **Given** a pessoa seleciona uma categoria ou um ponto da série, **When** o drawer abre, **Then** o
   detalhamento usa `reports/entries` com os mesmos filtros e cursor, e fechar o drawer preserva o
   estado anterior.
4. **Given** a pessoa abre “Filtros”, **When** aplica conta, categoria, tipo, origem ou faixa,
   **Then** a URL é atualizada, chips ativos aparecem e o resumo, o gráfico e as movimentações usam o
   mesmo recorte.
5. **Given** a pessoa recarrega, usa voltar/avançar ou copia a URL filtrada, **When** a página abre,
   **Then** período, intervalo, contas, categoria, tipo, origem e faixa são restaurados exatamente.
6. **Given** a pessoa abre as tabelas acessíveis da evolução ou das categorias, **When** percorre os
   dados, **Then** encontra a alternativa textual completa sem perder o gráfico principal.
7. **Given** a pessoa abre o drawer “Ver todas” das movimentações, **When** ele carrega, **Then** o
   hero e o resumo não são refeitos desnecessariamente e as consultas mantêm chaves estáveis.
8. **Given** a pessoa limpa os filtros, **When** o Dashboard volta ao período padrão, **Then** a URL
   reflete o estado e os totais oficiais continuam vindo do backend, sem recálculo no cliente.
9. **Given** o período não tem movimentações, **When** o estado vazio aparece, **Then** ele distingue
   “sem dados no período” de “sem resultado para estes filtros” e oferece a ação adequada.

---

### User Story 5 - Ocultar valores com segurança (Priority: P2)

A pessoa está em um ambiente compartilhado e quer esconder os valores financeiros. Um único controle
mascara saldo, resultado, receitas, despesas, pendências, gráficos, tabelas, tooltips e anúncios de
leitor de tela. A preferência permanece ao navegar e pode ser desfeita sem recarregar a página.

**Why this priority**: A ocultação é uma proteção de privacidade imediata. Se ela vazar por tooltip,
tabela ou `aria-label`, dá falsa sensação de segurança.

**Independent Test**: Ativar a ocultação com dados, atenção, gráfico, tabela e drawer abertos;
inspecionar texto visível, dicas, tabelas e nomes acessíveis; recarregar e desativar.

**Acceptance Scenarios**:

1. **Given** o Dashboard tem valores visíveis, **When** a pessoa ativa “Ocultar valores”, **Then**
   todos os valores monetários do Dashboard são substituídos por uma máscara consistente, sem
   alterar os dados, os filtros ou os totais oficiais.
2. **Given** a ocultação está ativa, **When** a pessoa abre tooltip, tabela, drawer ou alterna o
   gráfico, **Then** os valores continuam mascarados e nenhum valor aparece por texto, dica visual ou
   nome acessível.
3. **Given** a ocultação está ativa e a região viva anuncia uma atualização, **When** o leitor de tela
   lê o anúncio, **Then** ele informa que os valores estão ocultos e não pronuncia montantes.
4. **Given** a pessoa ativa a ocultação, **When** recarrega ou navega para outra área e volta,
   **Then** a preferência é restaurada para o mesmo usuário naquele navegador, sem gravar valores ou
   dados financeiros.
5. **Given** a ocultação está ativa, **When** a pessoa desativa, **Then** os valores voltam sem
   recarregar a página e sem nova chamada de dados.
6. **Given** a pessoa usa teclado ou leitor de tela, **When** aciona o controle, **Then** ele tem
   rótulo, estado pressionado, alvo de toque de pelo menos 44 px e foco visível.
7. **Given** uma referência de saldo está desatualizada, **When** os valores estão ocultos,
   **Then** o aviso de cobertura ou frescor continua visível, pois protege a confiança e não revela
   montante.

---

### Edge Cases

- O saldo em contas é zero porque não há contas elegíveis: o Dashboard mostra estado de ausência ou
  onboarding, não um “R$ 0,00” que sugira conta existente com saldo zerado.
- Não há referência de saldo (`currentBalanceReferenceAt` ausente): a referência aparece como “não
  informada” e o estado de confiança é explícito; nunca é substituída pela data da requisição.
- A cobertura agregada é desconhecida ou parcial: o saldo é qualificado como incompleto, com
  explicação do que falta; não vira “em dia”, “sem dados”, zero ou “saldo total”.
- A referência está velha, mas a cobertura é completa: o saldo é “desatualizado”, não “parcial”.
- Cobertura parcial e referência velha ocorrem juntas: os dois estados aparecem separados, cada um
  com sua ação, sem um substituir o outro.
- Há filtro de conta ativo: o saldo e o resultado deixam claro que representam o recorte selecionado,
  sem sugerir que é o total de todas as contas.
- O período selecionado é personalizado e ultrapassa 366 dias: a validação existente permanece e o
  Dashboard não aplica um recorte silencioso.
- Há lançamentos `PENDING` no período: eles não entram em receitas, despesas ou resultado, e a
  pendência aparece fora dos totais.
- Há transferência entre contas próprias ou pagamento de fatura: nenhum dos dois vira receita ou
  despesa; o pagamento de fatura não repete o consumo já contado na compra.
- Uma compra de cartão é parcelada ou aparece em fatura: ela conta uma única vez no período da
  compra/parcela, e o pagamento da fatura não a duplica.
- Um reembolso ou estorno não tem vínculo com a compra: ele não vira receita nem reduz a despesa
  silenciosamente; o estado é explicitado quando aplicável.
- O filtro de período é alterado sem mudar a conta: o saldo em contas continua sendo a posição atual,
  enquanto o resultado muda para o novo período.
- Há mais de oito categorias: o gráfico mantém “Outras N categorias” e a tabela acessível contém a
  lista completa.
- A série temporal tem mais de 120 pontos: a visualização agrega para leitura, mas a tabela mantém
  todos os períodos e a nota de agregação continua visível.
- Uma conta ou categoria não pôde ser carregada: os totais continuam corretos e os rótulos genéricos
  aparecem com aviso de cobertura de nomes.
- Uma moeda não suportada participa do recorte: o resumo sinaliza que parte dos dados não compõe o
  total em BRL; nenhuma conversão é inferida.
- Uma fatura está próxima do vencimento: ela aparece em “Precisa de atenção” com ação, mas não se
  torna um segundo número-âncora ao lado do saldo.
- Uma fatura tem vencimento desconhecido ou saldo zerado: ela não entra como “fatura próxima”; nenhum
  alerta é inventado.
- Há muitos lançamentos sem categoria: eles permanecem no gráfico/tabela de categorias como
  informação secundária e não viram alerta de atenção nesta feature.
- Uma conexão com ação necessária tem nome muito longo: o nome é truncado visualmente e permanece
  completo em nome acessível/detalhe.
- Há muitas pendências: a lista é resumida, a contagem total permanece acessível e existe um caminho
  único para revisar todas.
- O drawer está aberto quando a ocultação é alternada: os valores do drawer são mascarados
  imediatamente, sem fechar o drawer nem perder o contexto.
- A pessoa usa apenas teclado no gráfico: pontos, séries, tabela alternativa e drill-down continuam
  operáveis e anunciados.
- A sessão expira: a navegação e o Dashboard seguem o comportamento atual, sem deixar valores
  ocultos em cache de tela ou estado compartilhado.
- O tema escuro é usado no Dashboard: contraste, foco, cores de receita/despesa e gráficos continuam
  legíveis, e o estado oculto também funciona.
- Uma rota antiga é aberta diretamente: continua funcionando; se alguma migração for inevitável, há
  redirect e teste explícito. A F03 não prevê renomear rotas.

## Requirements *(mandatory)*

### Functional Requirements

**Navegação e arquitetura da informação**

- **FR-001**: A navegação autenticada DEVE apresentar exatamente cinco grupos, nesta ordem: Início,
  Movimentações, Contas e cartões, Planejamento e Configurações.
- **FR-002**: Os destinos DEVEM ser agrupados por intenção: Dashboard em Início; Transações e
  Reconciliação em Movimentações; Contas e Cartões em Contas e cartões; Metas, Investimentos e
  Patrimônio em Planejamento; Instituições conectadas, Categorias, Preferências, Privacidade e Conta
  em Configurações. Faturas permanecem no contexto do cartão.
- **FR-003**: A navegação NÃO DEVE criar destinos para funcionalidades inexistentes. Orçamentos e
  Recorrências só podem aparecer quando existirem como capacidade real; a F03 não antecipa F06/F07.
- **FR-004**: Cada destino atual DEVE continuar acessível e manter sua URL exata, incluindo
  `/dashboard`, `/accounts`, `/accounts/new`, `/accounts/:id`, `/accounts/:id/edit`, `/cards`,
  `/cards/:accountId`, `/cards/:accountId/invoices`, `/invoices/:id`, `/transactions`,
  `/transactions/new`, `/categories`, `/reconciliation`, `/investments`, `/wealth`, `/goals`,
  `/settings` (redirecionando para `/settings/preferences`), `/settings/preferences`,
  `/settings/integration`, `/settings/integration/connect`, `/settings/privacy` e `/account`.
- **FR-005**: Rotas e deep links DEVEM continuar funcionando sem renomeação. Se alguma migração for
  inevitável, ela DEVE ter redirect explícito, teste de contrato e atualização da documentação; a
  F03 não pode remover ou ocultar uma URL existente.
- **FR-006**: O item ativo DEVE ser identificado por posição, contraste e estado anunciado a
  tecnologias assistivas, sem depender exclusivamente de cor. O grupo correspondente DEVE estar
  expandido no mobile.
- **FR-007**: O desktop DEVE manter sidebar com os cinco grupos legíveis; o tablet (768 px) DEVE
  manter rail de ícones com tooltip; o mobile (390 px) DEVE usar drawer com o grupo atual expandido e
  os demais acessíveis em até duas interações.
- **FR-008**: Contadores DEVEM aparecer somente quando houver ação necessária real e contagem maior
  que zero. Zero NÃO DEVE renderizar badge. Cada contador DEVE ter nome acessível que explique a ação,
  e a contagem de reconciliação DEVE corresponder aos movimentos internos pendentes.
- **FR-009**: O grupo Configurações DEVE ser o último, sem destaque primário, badge promocional ou
  CTA concorrente com a rotina. A navegação secundária de settings e a gestão de categorias DEVEM
  permanecer acessíveis.
- **FR-010**: A navegação DEVE ser operável por teclado, com foco visível e previsível, fechamento do
  drawer por Escape e retorno de foco ao gatilho.
- **FR-011**: A correção de categoria dentro da transação existente DEVE continuar disponível; a F03
  não pode exigir que a pessoa saia da transação para categorizá-la.

**Hierarquia do Dashboard**

- **FR-012**: A primeira dobra DEVE conter no máximo quatro blocos primários em 1280×900 e 390×844,
  contando hero, atenção, gráfico e movimentações quando iniciados antes da rolagem. Cabeçalho,
  filtros, chips, rodapé e status compacto não contam como bloco primário.
- **FR-013**: O número-âncora do hero DEVE ser o saldo em contas, com rótulo e legenda que expliquem
  que ele soma contas ativas em BRL dos tipos BANK, CASH e WALLET, incluindo a conta marcada como
  fronteira de investimento, e que não inclui cartões, dívida, posições de investimento, patrimônio,
  metas ou reservas separadas somadas por fora. O saldo DEVE ser exibido em BRL. Quando houver filtro
  de conta ativo, o rótulo DEVE deixar claro que o valor representa o recorte selecionado.
- **FR-014**: O hero DEVE mostrar a referência do saldo, o estado de frescor e o estado de cobertura
  como informações distintas, de modo que a confiança do número seja compreensível sem abrir
  Configurações. Cobertura e frescor NÃO DEVEM ser fundidos em um único rótulo.
- **FR-015**: O resultado do período DEVE aparecer em uma composição compacta com receitas, despesas
  e resultado líquido, com o intervalo de datas explícito. Saldo e resultado DEVEM ter bases
  temporais distintas e inequívocas. O período DEVE seguir semana segunda–domingo, mês/ano
  calendário ou intervalo personalizado de até 366 dias, no fuso `America/Sao_Paulo`. O resultado
  DEVE ser receitas menos despesas de entradas efetivadas/reconciliadas; `PENDING`, transferências
  entre contas próprias, pagamento de fatura, aportes/resgates de investimento e moeda estrangeira
  NÃO DEVEM compor receitas/despesas. Compra no cartão DEVE contar uma vez na data da compra;
  reembolso/estorno vinculado DEVE reduzir a despesa. A interface DEVE deixar claro que o resultado
  não é fluxo de caixa.
- **FR-016**: Cada um dos totais receitas, despesas e resultado líquido DEVE aparecer uma única vez
  como número-âncora na primeira dobra. Séries, tabelas, drill-down e movimentações podem derivar
  esses valores para análise, mas não podem repeti-los em cards redundantes.
- **FR-017**: O Dashboard DEVE exibir um único gráfico principal por vez, com alternância explícita
  entre evolução do período e distribuição por categoria. O gráfico de categorias DEVE permitir
  despesas e receitas sem abrir um segundo gráfico concorrente.
- **FR-018**: O gráfico de categorias NÃO DEVE repetir o total de despesas/receitas como segundo
  número-âncora; ele apresenta a distribuição e os valores por categoria, com participação quando
  útil. Isso complementa FR-016 e não cria um segundo número-âncora.
- **FR-019**: As últimas movimentações DEVEM aparecer em lista curta, com descrição, categoria,
  conta/cartão, data e valor com sinal, e um caminho “Ver todas” que abre o drawer existente.
- **FR-020**: Posições de investimento, patrimônio e metas NÃO DEVEM aparecer na primeira dobra nem
  acima do gráfico principal. Se houver resumo secundário, ele aparece depois dos blocos primários e
  sob demanda, sem valores que competam visualmente com o saldo de caixa. A conta de caixa marcada
  como fronteira de investimento continua fazendo parte do saldo em contas, conforme FR-013.
- **FR-021**: A dívida de cartões DEVE permanecer separada do saldo em contas. Ela pode aparecer
  como informação secundária ou item acionável de atenção, mas não como um segundo número-âncora
  equivalente ao saldo de caixa.
- **FR-022**: O Dashboard NÃO DEVE usar cards aninhados. A hierarquia DEVE ser feita com seções,
  títulos, divisores, listas e tabelas; superfícies elevadas não podem conter novas superfícies
  elevadas.
- **FR-023**: O Dashboard NÃO DEVE exibir subtítulos que apenas repitam o nome da área, o filtro ou o
  período já visível. Toda legenda DEVE acrescentar contexto financeiro, temporal ou de cobertura.
- **FR-024**: O Dashboard NÃO DEVE exibir mais de uma CTA primária na mesma tela. Em estado normal de
  leitura, “Atualizar dados” permanece ação secundária; em estado vazio, a CTA de onboarding da F02
  pode ser a única primária.
- **FR-025**: O carregamento DEVE preservar a estrutura final do hero, composição, atenção, gráfico e
  movimentações, sem salto de layout; as bordas dos blocos de skeleton e conteúdo final DEVEM variar
  no máximo 2 px em 1280×900 e 390×844. O hero e o resumo DEVEM carregar antes de detalhes
  secundários.
- **FR-026**: Consultas de detalhes, categorias secundárias, tabelas e drawers DEVEM ser lazy quando
  fora da seleção/da viewport, mantendo chaves de consulta estáveis e evitando refetch total ao abrir
  um drawer.
- **FR-027**: O estado de erro do resumo DEVE impedir a exibição de valores parciais como se fossem
  totais, oferecer nova tentativa e nunca transformar falha em zero. Falhas secundárias DEVEM ser
  explícitas sem esconder o resumo válido.
- **FR-028**: O estado vazio DEVE distinguir “sem movimentações no período”, “sem resultado para os
  filtros” e “sem contas/dados importados”, com ação adequada para limpar filtros, abrir período
  anterior ou iniciar a conexão/onboarding.

**Cobertura, frescor e confiança**

- **FR-029**: O hero DEVE representar cobertura e frescor como estados independentes. Cobertura
  parcial ou desconhecida DEVE qualificar o saldo como incompleto e impedir que ele seja rotulado
  como “saldo total” ou “saldo completo”. Frescor vencido DEVE qualificar o total conhecido como
  “desatualizado”, sem chamá-lo de parcial. Os dois estados PODEM coexistir.
- **FR-030**: Quando a cobertura for completa e a referência estiver fresca, o estado DEVE ser
  compacto (por exemplo, “Cobertura completa” e “Atualizado em …”) e não pode usar alerta, badge de
  erro ou ação de revisão desnecessária.
- **FR-031**: O frescor DEVE usar a referência e a semântica fornecidas pelo backend. O estado
  “desatualizado” DEVE ser acionado quando a referência exceder o limite vigente ou quando a
  qualidade das conexões que contribuem para o saldo indicar `POSSIBLY_OUTDATED`/`UNKNOWN` por
  frescor, com o motivo vindo do backend. O frontend NÃO DEVE inferir atualização a partir da hora da
  requisição, do carregamento da tela ou do período selecionado.
- **FR-032**: Cobertura parcial ou desconhecida NÃO DEVE ser convertida em zero, “sem dados”, “em
  dia” ou cobertura total. O estado desconhecido DEVE ser explicitado como “não informado” e o total
  conhecido NÃO DEVE ser apresentado como completo.
- **FR-033**: A cobertura agregada DEVE vir do estado de qualidade das conexões que contribuem para
  os saldos incluídos no filtro atual. Se esse recorte não puder ser determinado, a interface DEVE
  exibir cobertura desconhecida e oferecer caminho para a qualidade das conexões; a F03 não pode
  inventar cobertura nem recalcular o pipeline do provedor.
- **FR-034**: Cada estado DEVE oferecer uma ação real e própria: cobertura parcial/desconhecida leva
  a revisar conexões/cobertura; referência desatualizada ou ausente leva a verificar dados
  disponíveis/integração. O aviso DEVE explicar o que continua válido. Não são permitidos alertas sem
  ação.
- **FR-035**: A referência do saldo e o estado de frescor DEVEM permanecer juntos e legíveis em 1280
  px e 390 px. O badge “desatualizado”/“ausente” NÃO DEVE ficar órfão em uma linha separada no
  desktop; isso resolve `VIS-004` sem remover a informação de confiança. A qualificação de cobertura
  parcial/desconhecida DEVE ser visualmente distinta do selo de frescor, sem sugerir que o saldo está
  completo.
- **FR-036**: O bloco “Precisa de atenção” DEVE conter somente pendências acionáveis e distinguir
  ação necessária, falha temporária, cobertura parcial que exija ação e status indisponível. Cada
  item DEVE ter um único próximo passo. Uma fatura com saldo em aberto maior que zero e vencimento em
  até 7 dias corridos (ou já vencida) DEVE aparecer como atenção, com ação para revisar o
  cartão/fatura. “Sem categoria” NÃO DEVE entrar nesse bloco nesta feature, pois não há limiar
  validado; permanece como informação secundária no gráfico/tabela de categorias. A qualificação de
  cobertura no hero e o item de atenção DEVEM ser complementares, sem duplicar o mesmo alerta em dois
  itens do bloco.
- **FR-037**: Quando não houver pendência acionável, o Dashboard NÃO DEVE renderizar um bloco
  permanente de atenção nem um alerta de sucesso em card. Um status compacto de “em dia” é
  suficiente e não conta como bloco primário.
- **FR-038**: Uma falha temporária do provedor NÃO DEVE instruir a pessoa a trocar credenciais nem
  apagar dados. Ela DEVE informar que os dados anteriores continuam disponíveis e que haverá nova
  tentativa, preservando a semântica existente de sync.
- **FR-039**: A falha ao consultar o status de sincronização NÃO DEVE esconder saldo, resultado ou
  movimentações. O aviso DEVE ser explícito e oferecer nova tentativa.

**Filtros, drill-down e preservação de contrato**

- **FR-040**: Todos os filtros atuais DEVEM permanecer na URL e restauráveis: `period`, `from`, `to`,
  `accountId` (repetido), `categoryId`, `type`, `origin`, `minAmount` e `maxAmount`. O drill-down pode
  acrescentar `direction`, `from` e `to` sem perder o recorte principal.
- **FR-041**: Recarregar, voltar/avançar, copiar link ou abrir um deep link filtrado DEVE restaurar o
  mesmo estado. Filtros aplicados NÃO DEVEM viver apenas em estado local do componente.
- **FR-042**: O período e o intervalo DEVEM permanecer visíveis; conta, categoria, tipo, origem e
  faixa DEVEM continuar sob demanda em drawer, com chips de filtros ativos e ação de limpar.
- **FR-043**: Aplicar ou remover filtros DEVE atualizar o resumo, o gráfico e as movimentações de
  forma consistente, sem recálculo de totais no cliente. Os totais exibidos DEVEM continuar
  rastreáveis às entradas que os compõem.
- **FR-044**: Abrir drawers de categoria, período ou movimentações NÃO DEVE refazer o resumo nem
  perder o contexto. O drill-down DEVE manter cursor, filtros e ordenação existentes.
- **FR-045**: Valores de filtro inválidos DEVEM cair em um estado seguro e explicável sem descartar
  silenciosamente os parâmetros válidos; o comportamento atual de período padrão pode ser mantido.
  Os casos de `from > to`, intervalo maior que 366 dias e período inválido DEVEM ser testados.

- **FR-046**: O Dashboard NÃO DEVE duplicar receita/despesa em blocos sem valor analítico. A mesma
  movimentação pode aparecer em lista, tabela e drill-down por finalidade analítica, mas não como
  totais repetidos sem função. Este requisito consolida FR-016 e FR-018.
- **FR-047**: A F03 NÃO DEVE alterar regras financeiras, sinais, moedas, arredondamentos, saldos,
  faturas, investimentos, patrimônio ou metas. O frontend continua apresentando valores decididos pelo
  backend e não recalcula totais autoritativos.
- **FR-048**: Se o resumo precisar expor cobertura e frescor agregados, a extensão DEVE ser aditiva,
  compatível com consumidores atuais, coberta por OpenAPI e `schema.d.ts`, e não pode recalcular o
  pipeline Pluggy nem criar um segundo endpoint de resumo concorrente.

**Ocultação de valores e privacidade**

- **FR-049**: O Dashboard DEVE oferecer um controle “Ocultar valores” acessível no cabeçalho, com
  estado ligado/desligado explícito. A preferência DEVE ser local ao navegador/usuário, sem gravar
  valores financeiros e sem colocar o estado de ocultação na URL.
- **FR-050**: Com a ocultação ativa, todos os valores monetários do Dashboard DEVEM ser mascarados de
  forma consistente: saldo, resultado, receitas, despesas, dívida de cartões, pendências, chips de
  valor, gráficos, eixos, tooltips, tabelas, drawers e últimas movimentações.
- **FR-051**: A ocultação DEVE proteger também nomes acessíveis, textos alternativos, regiões vivas,
  dicas de ferramenta e conteúdo de tabelas. Nenhum valor monetário real pode ser anunciado por leitor
  de tela ou permanecer em atributo acessível quando o modo estiver ativo.
- **FR-052**: Indicadores não monetários, como percentuais, contagens, datas, rótulos de categoria e
  estados de frescor e cobertura, PODEM permanecer visíveis, desde que não permitam reconstruir um
  montante oculto.
- **FR-053**: Alternar a ocultação NÃO DEVE refazer consultas, alterar filtros, mudar a URL ou
  recarregar a página. Desativar o modo DEVE restaurar os valores imediatamente.
- **FR-054**: O controle de ocultação DEVE ser operável por teclado, ter rótulo e estado acessíveis,
  alvo de toque de pelo menos 44 px no mobile e não pode se tornar uma segunda CTA primária.
- **FR-055**: A ocultação DEVE continuar funcionando em loading, erro, vazio, drawers abertos, troca
  de gráfico e tema escuro, sem quebrar estados ou revelar valores por transição.

**Acessibilidade, responsividade e não regressão**

- **FR-056**: Dashboard e navegação DEVEM atender WCAG 2.1 AA, operar por teclado e leitor de tela,
  não depender exclusivamente de cor e manter alvos de toque de pelo menos 44 px no mobile.
- **FR-057**: Gráficos DEVEM manter alternativa textual/tabular completa, navegação por pontos e
  anúncio de valores; quando a ocultação estiver ativa, a alternativa também deve ser mascarada.
- **FR-058**: Em 360, 390, 768, 1024, 1280 e 1440 px, Dashboard e navegação NÃO DEVEM apresentar rolagem
  horizontal, sobreposição ou truncamento que esconda ação, valor ou estado essencial.
- **FR-059**: A F03 NÃO DEVE redesenhar páginas fora do Dashboard e da navegação. Contas, cartões,
  faturas, transações, categorias, reconciliação, investimentos, patrimônio, metas e settings mantêm
  sua estrutura e comportamento, salvo ajustes estritamente necessários de link/agrupamento.
- **FR-060**: A F03 DEVE preservar isolamento por usuário (`G5`) e não pode introduzir consulta,
  cache, fixture ou captura que cruze titulares.
- **FR-061**: A F03 DEVE preservar o harness visual, as fixtures sintéticas e o manifesto (`G10`).
  Capturas antes/depois DEVEM ser geradas pelo fluxo existente para as rotas/estados afetados; não é
  permitido inventar ou editar screenshots manualmente.
- **FR-062**: A entrega DEVE manter `QA-002`–`QA-005` e `QA-013` sem redução de cobertura ou novas
  falhas; testes atualizados por mudança intencional de hierarquia DEVEM ser justificados no plano e
  nas tarefas.

**Hierarquia de informação**

| Primeira dobra | Sob demanda |
| --- | --- |
| Hero: saldo em contas, referência, cobertura e frescor | Qualidade/cobertura por conexão e detalhes do que falta |
| Composição do resultado: receitas, despesas e líquido | Tabela completa da evolução e visão por categoria |
| Atenção acionável, incluindo fatura em até 7 dias | Histórico de pendências e ações por conexão |
| Um gráfico: evolução ou categorias | Alternância de gráfico, drill-down e tabelas acessíveis |
| Lista curta de últimas movimentações | Drawer “Ver todas” e detalhamento por entrada |
| Nenhum valor de posições de investimento, patrimônio ou metas | Grupo Planejamento e resumos secundários |

**Contrato de URL preservado**

| Parâmetro | Significado | Regra |
| --- | --- | --- |
| `period` | `WEEK`, `MONTH` ou `YEAR` | Padrão `MONTH`; período visível; não pode ser substituído por estado local. |
| `from`, `to` | Intervalo personalizado | Sobrepõe os limites do período; máximo de 366 dias; erro explicável. |
| `accountId` | Conta/cartão selecionado, repetível | Aplicado a resumo, gráficos, movimentações e drill-down; chips/drawer. |
| `categoryId` | Categoria, inclusive “Sem categoria” | Aplicado ao recorte; chips/drawer. |
| `type` | Tipo de transação | Aplicado ao recorte; chips/drawer. |
| `origin` | `MANUAL` ou `IMPORTED` | Aplicado ao recorte; chips/drawer. |
| `minAmount`, `maxAmount` | Faixa de valor | Aplicada ao recorte; chips/drawer. |
| `direction`, `from`, `to` (drill-down) | Direção e janela do detalhamento | Mantidos no drawer sem perder o recorte principal. |

**Cobertura da ocultação de valores**

| Superfície | Comportamento com “Ocultar valores” ativo |
| --- | --- |
| Hero, composição do resultado, atenção e chips de valor | Máscara consistente; nenhum montante visível. |
| Eixos, tooltips, legendas e nomes acessíveis do gráfico | Máscara também no texto visual e no anúncio acessível. |
| Categorias, donut, lista e tabela acessível | Máscara em valores e rótulos que contenham montantes; percentuais/contagens podem permanecer. |
| Movimentações, drawers e tabelas de drill-down | Máscara imediata, inclusive com drawer aberto. |
| Região viva, `aria-label`, texto alternativo e dicas | Anunciar “valores ocultos”, nunca o montante real. |
| Datas, contagens, percentuais e estados de cobertura e frescor | Podem permanecer se não permitirem reconstruir um montante. |
| URL e filtros | Parâmetros preservados; valores monetários em chips são mascarados. |
| Demais páginas autenticadas | Fora do escopo da F03; comportamento atual preservado. |

### Key Entities *(include if data involved)*

- **Grupo de navegação**: agrupamento nomeado de destinos com ordem, prioridade e comportamento
  responsivo. Contém itens com rótulo, URL, ícone, estado ativo e contador opcional.
- **Destino de navegação**: rota existente do produto, com URL estável, rótulo, ícone e associação a
  um grupo. Pode ter contador apenas quando houver ação real.
- **Estado do Dashboard**: combinação de filtros na URL (`period`, intervalo, contas, categoria,
  tipo, origem, faixa), período resolvido e estado de carregamento/erro/vazio/parcial.
- **Resumo financeiro do Dashboard**: saldo em contas, referência do saldo, estado de
  frescor e cobertura, resultado do período, receitas, despesas, dívida de cartões e pendências.
  Valores são autoritativos do backend.
- **Pendência acionável**: item de atenção com tipo, contagem, valor quando aplicável, mensagem e um
  único próximo passo (revisar transações, reconciliar, revisar integração ou tentar novamente).
- **Gráfico principal**: visualização única selecionada entre evolução do período e distribuição por
  categoria (despesas ou receitas), com tabela acessível e drill-down associado.
- **Drill-down**: drawer que lista as entradas que compõem um total, mantendo filtros, cursor e
  contexto do Dashboard.
- **Preferência de ocultação de valores**: estado local por usuário/navegador que decide se valores
  monetários do Dashboard são mascarados. Não contém valores financeiros e não é enviada ao servidor.
- **Evidência visual antes/depois**: capturas determinísticas do harness para Dashboard e navegação
  nos viewports/estados afetados, com hash e comparação registrados.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Pelo menos 95% das pessoas em teste identificam, em até 20 segundos e sem rolar, o
  saldo em contas, o resultado do período, o intervalo de datas e os estados de frescor e cobertura em
  1280×900 e 390×844.
- **SC-002**: 100% dos estados testados do Dashboard (com dados, com atenção, desatualizado, parcial,
  vazio, carregando e erro) apresentam no máximo quatro blocos primários iniciados na primeira dobra
  em 1280×900 e 390×844.
- **SC-003**: 100% das rotas e deep links existentes continuam resolvendo para a mesma área, e 100%
  dos filtros atuais sobrevivem a recarregar, voltar/avançar e cópia de URL; nenhuma URL é removida
  ou renomeada.
- **SC-004**: A navegação apresenta exatamente cinco grupos e 13 destinos existentes; 100% dos
  destinos são alcançáveis em desktop, tablet e mobile; nenhum badge com contagem zero é renderizado.
- **SC-005**: 100% dos estados do Dashboard exibem um único gráfico principal visível por vez e
  oferecem alternância entre evolução e categorias; 0 cards aninhados são encontrados na auditoria
  visual e estrutural dos viewports afetados.
- **SC-006**: Uma varredura automatizada do Dashboard com a ocultação ativa encontra 0 valores
  monetários em texto visível, nomes acessíveis, dicas, tabelas, gráficos ou regiões vivas; a mesma
  varredura com a ocultação desativada encontra os valores esperados.
- **SC-007**: 100% dos estados de cobertura parcial/desconhecida qualificam o saldo como incompleto e
  nunca o rotulam como “total”; 100% dos estados apenas desatualizados mantêm o total conhecido e
  exibem “Desatualizado” sem chamá-lo de parcial; quando os dois ocorrem, ambos aparecem com ações
  distintas; 0 estados frescos e completos exibem alerta desnecessário.
- **SC-008**: 100% dos testes automatizados de acessibilidade passam nos seis viewports
  (360, 390, 768, 1024, 1280 e 1440 px) e nos temas claro/escuro afetados, sem regressão de
  teclado, foco, contraste ou alvo de toque.
- **SC-009**: Nenhuma tela ou viewport afetado apresenta rolagem horizontal ou overflow em 360, 390,
  768, 1024, 1280 e 1440 px; o Dashboard e a navegação permanecem legíveis em zoom de 200%.
- **SC-010**: Cada um dos totais receitas, despesas e resultado líquido aparece no máximo uma vez como
  número-âncora na primeira dobra; 0 repetições de totais sem finalidade analítica são encontradas na
  revisão visual.
- **SC-011**: A comparação antes/depois é registrada com pelo menos 12 capturas do harness para
  Dashboard e navegação em **1440, 1024 e 390 px**, temas **claro e escuro**, incluindo estados
  afetados (atenção, desatualizado, parcial, vazio/erro, conforme aplicável), drawer mobile e valores
  ocultos, com hashes e nenhum dado real.
- **SC-012**: A suíte frontend mantém ou supera as contagens da baseline (`QA-002`: 210 testes), a
  suíte E2E mantém ou supera 91 execuções (`QA-004`), o contrato permanece sincronizado (`QA-005`) e
  nenhuma falha nova é introduzida além das preexistentes `KF-001`–`KF-003`.
- **SC-013**: Pelo menos 90% das pessoas em teste encontram Reconciliação pela navegação ou pelo
  contador do Dashboard na primeira tentativa e identificam corretamente a ação de cada pendência.
- **SC-014**: Pelo menos 90% das pessoas em teste ativam a ocultação e confirmam que nenhum valor
  permanece visível em gráfico, tooltip, tabela ou leitor de tela na primeira tentativa.
- **SC-015**: 100% das faturas com saldo em aberto maior que zero e vencimento em até 7 dias (ou
  vencidas) aparecem em “Precisa de atenção” com uma única ação; 0 itens de “sem categoria” entram
  nesse bloco sem um limiar validado.
- **SC-016**: 100% dos cenários de resultado mantêm `PENDING`, transferências entre contas próprias,
  pagamento de fatura e aportes/resgates de investimento fora de receitas/despesas; compras de cartão
  contam uma única vez; reembolsos/estornos vinculados reduzem a despesa; nenhum total autoritativo é
  recalculado no cliente.

## Assumptions

- “Primeira dobra” é medida em 1280×900 e 390×844, excluindo cabeçalho global, navegação e barra de
  filtros. Em telas menores, o critério continua sendo “até quatro blocos primários iniciados antes
  da rolagem”.
- O frescor reutiliza a semântica da F01 e a referência do saldo. O limite inicial de 24 horas para a
  referência é um sinal complementar; quando a qualidade da conexão indicar `POSSIBLY_OUTDATED` ou
  `UNKNOWN`, esse estado prevalece. A F03 não redefine o conceito nem infere atualização pela hora da
  requisição.
- A cobertura agregada reutiliza a qualidade das conexões que contribuem para o saldo. Se o recorte
  por filtro não puder ser determinado, a F03 exibe “desconhecida” e não presume cobertura total nem
  cria um pipeline paralelo.
- A ocultação de valores é uma preferência do Dashboard, persistida apenas no navegador por usuário,
  coerente com o padrão de tema. Estendê-la globalmente a todas as telas autenticadas é escopo futuro
  e não faz parte da F03.
- A navegação continuará sendo a única fonte de destinos; não haverá menu duplicado, segunda sidebar
  ou atalhos que criem uma arquitetura de informação concorrente.
- Orçamentos e Recorrências ainda não existem como funcionalidades de usuário; os grupos não exibem
  destinos vazios nem “em breve”.
- Os 13 destinos atuais permanecem os mesmos. A F03 muda agrupamento, rótulos, prioridade e
  comportamento responsivo, não o conjunto de páginas.
- A CTA de onboarding da F02 no Dashboard vazio continua sendo a única ação primária desse estado.
  Em Dashboard com dados, a leitura é a tarefa principal e não há CTA primária concorrente.
- O backend continua sendo a autoridade de cálculo. Nenhum total, sinal, moeda ou arredondamento é
  recalculado no frontend para viabilizar a nova hierarquia.
- A comparação visual usa o harness existente e fixtures sintéticas; a matriz completa continua fora
  do Git e nenhuma captura é produzida manualmente.
- O público-alvo usa a interface web responsiva em português; aplicativo nativo, notificações e
  compartilhamento de tela não fazem parte do escopo.
- A F03 não corrige as falhas preexistentes de `InvoiceIT` (`RISK-010`) nem a variação de frame do
  spinner de login (`RISK-013`); elas permanecem registradas na baseline.

## Out of Scope

- Redesenho de Contas, Cartões, Faturas, Transações, Categorias, Reconciliação, Investimentos,
  Patrimônio, Metas, Privacidade ou Preferências, exceto os ajustes de link/agrupamento necessários
  para a navegação.
- Criação de Orçamentos, Recorrências, busca global ou categorização em lote (F04/F06/F07).
- Alteração de regras financeiras, saldos, faturas, investimentos, patrimônio, metas, câmbio ou
  relatórios.
- Um segundo endpoint de resumo ou recálculo do pipeline Pluggy para alimentar o Dashboard.
- Ocultação global de valores em todas as telas autenticadas, exportação, impressão ou aplicativo
  nativo.
- Renomeação ou remoção de rotas, mudança de contrato incompatível ou migração de deep links sem
  redirect/teste.
- Novos temas, redesign visual de toda a aplicação, novos componentes de navegação paralelos ou
  substituição do AppShell.
- Correção das falhas preexistentes de backend, dos riscos `RISK-010`/`RISK-013` ou de exceções de
  tema escuro fora das rotas afetadas.
- Promessa de atualização bancária em tempo real, cobertura total ou saldo “disponível para gastar”
  além do recorte financeiro existente.
