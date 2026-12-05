# Tarefas · F09 · Mês como unidade

O [plano](plan.md) e o [contrato de navegação](contracts/navigation.md) orientam estas tarefas de implementação futura. Os caminhos partem da raiz do repositório. Para os testes de regressão, demonstrar o cenário antes da alteração e repetir depois.

## Fase 1 · Preparação

- [X] T001 Registrar em `specs/013-mes-como-unidade/evidence/simplicidade.md` os passos atuais para consultar o mês anterior nas quatro telas, os destinos do menu e os termos técnicos na primeira dobra. Usar as telas e a base F08 presentes no checkout e identificar a revisão medida.

## Fase 2 · Base compartilhada

- [X] T002 [P] Cobrir a matriz de precedência de datas, mês e modos, datas parciais ou inválidas, mês em São Paulo na virada UTC, anos bissextos, extremos e histórico push/replace em `client/src/lib/month/__tests__/useMonthParam.test.tsx`.
- [X] T003 [P] Cobrir anterior, próximo, salto de mês e ano, confirmação, cancelamento, foco e nomes acessíveis em `client/src/components/ui/__tests__/month-stepper.test.tsx`.
- [X] T004 Implementar a leitura e a escrita da referência em `client/src/lib/month/useMonthParam.ts` com o domínio “`YYYY-MM`, ano 0001–9999 e mês 01–12”. Reutilizar e, se necessário, corrigir o deslocamento em `client/src/lib/format/index.ts`; compartilhar os limites de `client/src/features/recurring/labels.ts`. Validar datas civis, respeitar limites parciais e preservar parâmetros repetidos e históricos conforme o contrato.
- [X] T005 Implementar o controle em `client/src/components/ui/month-stepper.tsx` com mês controlado pela página, setas de uma ação, botão central, confirmação e cancelamento, foco restaurado e alvos móveis de 44 px. Desabilitar a seta que ultrapassaria os extremos representáveis e validar T002–T003.

## Fase 3 · US1 · Consultar um mês nas telas mensais (P1, MVP)

**Aceite independente** · Abrir Dashboard, Orçamento e agenda diretamente. Conferir seleção, limites do mês, meses vazios, modos avançados do Dashboard e retorno pelo histórico.

- [X] T006 [P] [US1] Adicionar a `client/src/features/dashboard/__tests__/Dashboard.test.tsx` casos de mês padrão e explícito, semana/ano, datas parciais, intervalo inválido e `accountId` repetido. Conferir argumentos de consultas, estado vazio e link de atenção para Transações.
- [X] T007 [P] [US1] Verificar em `client/src/features/budgets/__tests__/BudgetsPage.test.tsx` o salto por ano, troca com composição ou editor aberto, limpeza dos parâmetros do mês anterior e restauração do detalhe por Voltar.
- [X] T008 [P] [US1] Exercitar em `client/e2e/recurring-agenda.spec.ts` a entrada por URL, a troca de mês com filtros de conta/categoria presentes e a restauração do mês ao recarregar. Conferir limites inclusivos e chave do mês da agenda e do resumo.
- [X] T009 [P] [US1] Substituir o controle local em `client/src/features/budgets/pages/BudgetsPage.tsx`, usar a referência validada nas consultas e unificar a limpeza do estado da composição em setas e escolha direta.
- [X] T010 [P] [US1] Substituir o mês em estado local pelo mês do endereço em `client/src/features/recurring/pages/RecurringPage.tsx`. Aplicar a mesma janela à agenda e ao resumo, preservar conta e categoria durante a troca e manter a ação explícita de limpar filtros.
- [X] T011 [US1] Integrar o seletor em `client/src/features/dashboard/pages/DashboardPage.tsx` e `client/src/features/dashboard/components/DashboardFilters.tsx`. Mover semana, ano e intervalo a “Mais filtros”. Separar estado visível de critérios efetivos para resumo, categorias, série, entradas, composição, estado vazio e atalhos. Manter revisão, filtros múltiplos e navegação do mês anterior.

## Fase 4 · US2 · Buscar no mês, em intervalo ou no histórico (P1)

**Aceite independente** · Abrir Transações por URL com compras sintéticas em meses diferentes. Comparar lista, resumo e prévia, alternar período pelo chip e pela série e restaurar a busca pelo histórico.

- [X] T012 [P] [US2] Testar em `client/src/features/transactions/__tests__/filters.test.ts` a interpretação e a serialização de mês, intervalo inclusive parcial e `range=all`, com busca e categoria. Verificar que datas derivadas do mês não geram chips nem aumentam o contador de filtros avançados.
- [X] T013 [P] [US2] Acrescentar a `client/src/features/transactions/__tests__/Transactions.test.tsx` testes de limites iguais na lista, resumo e lote por filtro, debounce durante troca ou Voltar, reinício de página/seleção e abertura por `transactionId` com `returnTo` fora do mês.
- [X] T014 [P] [US2] Cobrir em `client/src/features/transactions/__tests__/TransactionFiltersDrawer.test.tsx` o intervalo livre, as datas inconsistentes, o modo histórico e o cancelamento de rascunhos. Cobrir em `client/src/features/transactions/__tests__/TransactionMonthBars.test.tsx` o mês selecionado pela barra.
- [X] T015 [US2] Adaptar `client/src/features/transactions/filters.ts` para representar referência e modo da URL, derivar critérios efetivos, tratar `range=all` e distinguir filtros exibidos de limites implícitos. Enviar à API somente campos do contrato HTTP.
- [X] T016 [US2] Concentrar datas em “Mais filtros” em `client/src/features/transactions/components/TransactionFiltersDrawer.tsx` e `client/src/features/transactions/pages/TransactionsPage.tsx`. Oferecer “Todo o histórico” e alternar entre seletor e chip removível. Preservar o mês de retorno e ajustar textos de busca ao escopo ativo.
- [X] T017 [US2] Conectar busca, lista paginada, resumo, prévia e aplicação de lote por filtro em `client/src/features/transactions/pages/TransactionsPage.tsx` ao mesmo recorte. Incluir as datas efetivas nas chaves e na assinatura de seleção, reiniciar paginação/lote ao trocar período, impedir que debounce sobrescreva Voltar e manter os links de detalhe e retorno.
- [X] T018 [US2] Fazer a escolha de uma barra gravar o mês canônico, preservando termo e categoria, em `client/src/features/transactions/components/TransactionMonthBars.tsx`, `client/src/features/transactions/components/TransactionTotalsBar.tsx` e `client/src/features/transactions/pages/TransactionsPage.tsx`. Conservar a janela de 12 meses da série e o aviso do resumo em histórico completo.
- [X] T019 [US2] Validar no navegador os três modos de período em `client/e2e/transactions-totals.spec.ts` e ajustar os cenários legados em `client/e2e/transactions-search.spec.ts`. Usar registros antes, dentro e depois dos limites, testar resposta parcial e verificar as datas das requisições.

## Fase 5 · US3 · Preservar o mês entre destinos (P2)

**Aceite independente** · Partir de uma URL com mês explícito, abrir os cinco destinos no menu desktop e móvel, recarregar, voltar e avançar. Conferir o endereço e o destaque da rota em cada passo.

- [X] T020 [P] [US3] Testar os destinos e o matching por caminho em `client/src/components/layout/__tests__/AppShell.test.tsx`, incluindo contexto de faturas, destinos fora da lista e origem com mês inválido ou intervalo legado.
- [X] T021 [P] [US3] Escrever o percurso dos cinco destinos, nova aba autenticada, reload e Voltar/Avançar em `client/e2e/month-navigation.spec.ts`. Asserir que só `month` segue no menu e verificar o conteúdo nas telas mensais quando as histórias estiverem integradas.
- [X] T022 [US3] Implementar a composição dos destinos em `client/src/components/layout/navigation.ts` e aplicá-la ao link comum em `client/src/components/layout/AppShell.tsx`. Preservar as comparações de rota por pathname, o grupo ativo de faturas e as URLs dos destinos fora da F09.
- [X] T023 [US3] Validar links preexistentes por intervalo, detalhe por ID e retorno à composição em `client/e2e/month-navigation.spec.ts` e `client/e2e/budgets.spec.ts`, inclusive com mês da transação diferente do mês da lista. Verificar o caso de outro titular e o fluxo da sessão expirada.

## Fase 6 · Validação integrada e documentação

- [X] T024 [P] Conferir no percurso de `client/e2e/financial-regression.spec.ts` o valor de uma categoria no total de Transações, Dashboard, Orçamento e composição sob a mesma revisão e recorte. Incluir meses adjacentes para detectar vazamento de datas e validar a classificação retornada pelo backend.
- [ ] T025 [P] Executar a matriz visual e de acessibilidade do `specs/013-mes-como-unidade/quickstart.md`. Usar Playwright e axe nos quatro breakpoints e dois temas com máscara, e validar teclado e leitor de tela manualmente. Registrar capturas e resultados, incluindo erro, vazio, dados atrasados e atualização pendente, em `specs/013-mes-como-unidade/evidence/acessibilidade.md`.
- [X] T026 [P] Documentar o mês civil compartilhado, precedências e consequências em `docs/adr/0018-mes-como-unidade.md` (usar o próximo número livre se ocupado na integração). Atualizar `docs/features.md` e `docs/screens.md` com os fluxos efetivamente entregues.
- [X] T027 Repetir as medições de T001 em `specs/013-mes-como-unidade/evidence/simplicidade.md` e comparar com SC-001 a SC-004. Registrar os resultados de verify, format, OpenAPI, Playwright e regressão Maven em `specs/013-mes-como-unidade/evidence/validacao.md`. Aplicar `docs/review-checklist.md` e registrar qualquer falha preexistente separadamente.

## Dependências e execução paralela

Após T001, executar T002 e T003 em paralelo. Em seguida, executar T004 e T005 nessa ordem. Depois da base, as três histórias podem avançar por área. Os testes de cada história precedem a mudança de comportamento.

| História | Exemplo de execução paralela | Ponto de integração |
| --- | --- | --- |
| US1 | T006, T007 e T008 em suítes diferentes. T009 e T010 em telas distintas. | T011 conclui a cobertura das três telas do MVP. |
| US2 | T012, T013 e T014 em arquivos de teste distintos. | T015 antecede as ligações da página. T016 a T018 compartilham a página e devem ser sequenciais. T019 valida o conjunto. |
| US3 | T020 e T021 cobrem componente e navegador em arquivos distintos. | T022 habilita o transporte no menu. T023 e as asserções de conteúdo de T021 exigem US1 e US2 integradas. |

## Estratégia de entrega

Entregar US1 como MVP verificável pelas URLs diretas. US2 acrescenta a consulta mensal à lista e conserva as exceções avançadas. US3 conecta os destinos pelo menu. Concluir T024–T027 após a integração das três histórias. A revisão do checklist de requisitos documenta a qualidade da especificação. Cada tarefa acima só recebe marca de conclusão após execução e validação.
