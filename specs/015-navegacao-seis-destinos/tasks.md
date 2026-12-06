# Tarefas — Navegação em seis destinos

Base: [especificação](spec.md), [plano](plan.md) e [contrato da interface](contracts/interface.md). Os caminhos partem da raiz do repositório. Os IDs US1–US3 correspondem às histórias da especificação. Cada marca [P] indica trabalho em arquivos independentes dentro da fase, após seus pré-requisitos.

## Fase 1 — Linha de base

- [X] T001 Registrar em `specs/015-navegacao-seis-destinos/evidence/antes.md` os destinos atuais, passos até cada área, termos técnicos na primeira dobra e valores do recorte sintético usado na comparação. Capturar as telas afetadas nos tamanhos e temas do quickstart.

## Fase 2 — Fundamentos de navegação

- [X] T002 Definir o catálogo plano NAVIGATION_ITEMS, pertencimento das rotas legadas e propagação de month em `client/src/components/layout/navigation.ts`. Migrar o consumo do catálogo em `client/src/components/layout/AppShell.tsx` no mesmo incremento para manter o cliente compilável.
- [X] T003 [P] Estender `client/src/components/ui/tabs.tsx` com apresentação acessível para NavLink, seleção pela URL e foco visível, preservando os painéis locais e atalhos de teclado já utilizados.
- [X] T004 Preparar em `client/src/app/__tests__/router.test.tsx` os casos tabelados para todos os caminhos do contrato, incluindo parâmetros concretos, busca e destino pai. Verificar também rota pública, rota desconhecida e acesso privado com sessão expirada.

## Fase 3 — US1 · Navegar e retomar favoritos (P1)

**Aceite independente.** Entrar em cada destino de rotina, seguir favoritos de cartões, contas fixas, metas e patrimônio, recarregar e voltar. O conteúdo, mês e indicação de área devem corresponder à matriz.

- [X] T005 [P] [US1] Atualizar `client/src/components/layout/__tests__/AppShell.test.tsx` para ordem fixa, cinco links, Configurações pelo avatar, seleção de destino em subrota e controles de sessão e máscara.
- [X] T006 [US1] Implementar lateral a partir de 768 px e barra inferior abaixo desse limite em `client/src/components/layout/AppShell.tsx`. Remover o acionador do drawer mobile, reservar espaço inferior e manter o avatar acessível.
- [X] T007 [P] [US1] Extrair seção de cartões de `client/src/features/cards/pages/CardsPage.tsx` e compô-la em `client/src/features/accounts/pages/AccountsPage.tsx` sob a âncora cartoes. Preservar os estados independentes, ações, totais e foco após a entrada por âncora.
- [X] T008 [US1] Agrupar rotas de Planejamento e Investimentos em `client/src/app/router.tsx` usando os links de abas e as páginas existentes. Integrar Patrimônio à navegação de `client/src/features/investments/pages/InvestmentsPage.tsx`, preservando tab, histórico e Aportes. Implementar o alias /cards com replace, busca e âncora mantendo os detalhes específicos. Preservar a ligação de `client/src/features/dashboard/components/DashboardAttention.tsx` à fila atual.
- [X] T009 [US1] Validar direto, recarga e Voltar em `client/e2e/navigation.spec.ts` e `client/e2e/month-navigation.spec.ts`, incluindo /cards?month=2026-11, fatura por ID, favoritos das abas e card de atenção. Atualizar as expectativas da navegação antiga em testes afetados.

## Fase 4 — US2 · Administrar pelo avatar (P2)

**Aceite independente.** Usar o avatar ou um favorito para abrir Configurações, entrar em cada seção e retomar o fluxo de conexão ou regras no endereço correspondente.

- [X] T010 [P] [US2] Cobrir em `client/e2e/integration-onboarding.spec.ts` a entrada pelo avatar, link salvo de conexão, retorno e sessão expirada no fluxo.
- [X] T011 [US2] Compor as cinco seções ancoradas em `client/src/features/settings/pages/SettingsPage.tsx` reaproveitando os blocos de instituições, categorias e regras, preferências, privacidade e conta. Preservar validação, ações e estados de cada formulário.
- [X] T012 [US2] Integrar a página ao `client/src/features/settings/pages/SettingsLayout.tsx`, a `client/src/features/settings/components/SettingsNav.tsx` e a `client/src/app/router.tsx`. Resolver /settings como índice e os endereços antigos no contexto da seção correta. Manter a etapa connect com seus parâmetros de retorno.
- [X] T013 [US2] Estender `client/e2e/navigation.spec.ts` e os casos de `client/src/app/__tests__/router.test.tsx` para as cinco seções, regras, foco no alvo, favoritos e histórico.

## Fase 5 — US3 · Entender a atualização e agir (P2)

**Aceite independente.** Com relógio fixo, reproduzir em ambas as telas os casos de US3. Conferir o texto, o banco aberto, a ação e a volta do foco.

- [X] T014 [P] [US3] Migrar os testes de `client/src/features/dashboard/__tests__/DashboardFreshnessBadge.test.tsx` para `client/src/components/__tests__/DataFreshnessBadge.test.tsx`. Cobrir 36 h exatas e 36 h + 1 ms, virada de dia, múltiplos bancos, prioridade e desempate, data inválida/futura, reconexão, parcial, pendente, erro, vazio, carregamento e contas manuais.
- [X] T015 [US3] Generalizar `client/src/features/dashboard/components/DashboardFreshnessBadge.tsx` em `client/src/components/DataFreshnessBadge.tsx`. Derivar texto, tom e alvo dos dados de qualidade conforme o contrato. Usar distância exata entre instantes, data civil local e nomes de exibição.
- [X] T016 [US3] Aplicar o selo em `client/src/features/dashboard/pages/DashboardPage.tsx` e `client/src/features/accounts/pages/AccountsPage.tsx`. Respeitar a seleção e retirar as legendas técnicas da primeira dobra, conservando detalhes por conta e os totais autoritativos. Cobrir exclusão de banco fora do recorte em `client/src/features/accounts/__tests__/AccountsPage.test.tsx`.
- [X] T017 [US3] Completar o percurso no `client/src/features/integration/components/ConnectionQualityDrawer.tsx`: abrir o banco identificado, expor origem, tentativa, sucesso local e produtos, dar acesso à ação e devolver foco ao fechar. Validar com `client/src/features/integration/__tests__/ConnectionQualityDrawer.test.tsx`.
- [X] T018 [P] [US3] Consolidar os seis rótulos de FR-007 em `client/src/lib/labels.ts` e `client/src/features/integration/syncLabels.ts`. Localizar ocorrências visíveis em `client/src/features/` e aplicar os rótulos a páginas, avisos, controles e nomes acessíveis nos contextos de transferências, recorrências, faturas, dados compartilhados, corretora e reservas.

## Fase 6 — Validação transversal

- [X] T019 Cobrir os percursos com teclado, foco, axe e screenshots em `client/e2e/a11y-app.spec.ts` e `client/e2e/responsive-app.spec.ts` nos temas e larguras do quickstart, incluindo 320 px, a transição 767/768, máscara ativa e acesso à última ação da página.
- [X] T020 Exercitar troca de sessão com dois titulares em `client/e2e/isolation.spec.ts` e comparar valores, seleção e faturas com a linha de base em `client/e2e/financial-regression.spec.ts`. Conferir o texto dos seis contextos de FR-007.
- [X] T021 Atualizar `docs/features.md` e `docs/screens.md` com os seis destinos, os caminhos antigos e a fila transitória. Conferir a documentação contra a tabela de rotas.
- [X] T022 Executar os gates do [quickstart](quickstart.md), aplicar `docs/review-checklist.md` e registrar em `specs/015-navegacao-seis-destinos/evidence/depois.md` os comandos, resultados, contagens comparáveis, capturas e eventuais falhas conhecidas. Verificar SC-001 a SC-004 antes de encerrar a implementação.

## Dependências e entrega incremental

T001 precede as mudanças visuais. T002 e T003 fornecem a base para US1 e US2. T004 fixa a matriz a validar nas duas histórias. O primeiro incremento demonstrável é US1 (T005–T009). US2 pode começar com seus formulários após os fundamentos, coordenando as edições do roteador e dos testes compartilhados com US1. US3 depende do selo entregue pela F10. Integrá-lo em Contas depois de T007. A validação transversal exige as três histórias.

| História | Exemplo de paralelismo |
| --- | --- |
| US1 | T005 no teste da casca e T007 na seção de cartões |
| US2 | T010 no fluxo de conexão e T011 na composição das seções |
| US3 | T014 nos testes do selo e a centralização de rótulos de T018. Coordenar a adoção dos textos nos consumidores com T016 e T017. |

## Rastreabilidade

| Requisitos | Tarefas de entrega e verificação |
| --- | --- |
| FR-001, FR-004 | T002, T004–T009, T012–T013, T019 |
| FR-002, FR-003 | T003–T004, T007–T009, T020 |
| FR-005 | T010–T013 |
| FR-006 | T014–T017 |
| FR-007 | T018, T020 |
| FR-008 | T003–T006, T013–T017, T019–T020 |
