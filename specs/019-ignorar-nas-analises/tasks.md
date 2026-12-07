# Tarefas — Ignorar nas análises

**F15 · 019-ignorar-nas-analises** · [Especificação](spec.md) · [Plano](plan.md) · [Contrato](contracts/api.md) · [Validação](quickstart.md)

As tarefas abaixo são previstas para a implementação. Caminhos iniciados por `transactions/`, `reporting/`, `budgets/` e `privacy/` são relativos a `server/src/main/java/com/deltafinance/`. Os demais caminhos partem da raiz do repositório. O marcador `[P]` identifica trabalho que pode avançar em arquivos distintos depois dos pré-requisitos da fase.

## Fase 1 — Preparação e contrato

- [X] T001 [P] Registrar o fluxo atual, passos, destinos de navegação, conceitos técnicos visíveis e valores sintéticos do cenário R$ 80 + R$ 20 em `specs/019-ignorar-nas-analises/evidence/antes.md`.
- [X] T002 Aplicar o recorte de `specs/019-ignorar-nas-analises/contracts/api.md` em `specs/001-finance/contracts/openapi.yaml`, incluindo seletores, respostas individuais, grupos de exclusão e variantes de lote. Gerar `client/src/lib/api/schema.d.ts` com `npm run openapi:types` no cliente e validar o contrato.

## Fase 2 — Fundação de dados

- [X] T003 [P] Cobrir em `server/src/test/java/com/deltafinance/integration/MigrationIT.java` banco vazio e upgrade de V035 com transações, correções, prévias e lotes aplicados legados. Verificar default, índice parcial e rejeição das combinações de alvo/categoria inválidas.
- [X] T004 Criar `server/src/main/resources/db/migration/V036__transaction_excluded_from_analysis.sql` após conferir a versão livre. Adicionar `excluded_from_analysis boolean not null default false` e índice parcial em `(user_id) WHERE excluded_from_analysis`. Ampliar `transaction_correction_field_ck` e `categorization_batch_mode_ck`. Para SET_EXCLUDED exigir alvo booleano, categoria e regra ausentes. Para modos legados preservar categoria e alvo nulo. Acrescentar estado anterior anulável nos itens conforme `data-model.md`.
- [X] T005 Mapear a marca em `transactions/domain/Transaction.java`, `transactions/application/TransactionView.java` e `transactions/application/TransactionViewAssembler.java`. Garantir o booleano nas leituras em lote, listagem, detalhe e respostas de criação ou correção. Ajustar os construtores e fixtures usados por esses caminhos.

## Fase 3 — US1 · marcar e incluir uma transação (P1, MVP)

**Objetivo** — Corrigir o resultado pessoal com uma ação reversível. **Teste independente** — Marcar a compra de R$ 80, conferir a queda para R$ 20 nos indicadores e voltar ao total de R$ 100 pelo detalhe, mantendo integral a fatura de R$ 100.

- [X] T006 [P] [US1] Cobrir em `server/src/test/java/com/deltafinance/integration/TransactionCorrectionIT.java` PATCH em lançamento manual/importado, mesmo estado, PATCH misto, 404 alheio, duas reimportações e uma única correção por transição.
- [X] T007 [P] [US1] Cobrir em `server/src/test/java/com/deltafinance/integration/TransactionSummaryIT.java` e `server/src/test/java/com/deltafinance/integration/BudgetRecalculationIT.java` receitas, despesas, pendentes, categoria, série, composição, saldo e revisão entre as três leituras do MVP. Incluir reembolso marcado e compra marcada com crédito vinculado de outro mês.
- [X] T008 [P] [US1] Cobrir em `server/src/test/java/com/deltafinance/integration/InvoiceIT.java` compras em ciclo aberto/pago, parcelas em vencimentos distintos, detalhe integral da fatura, todas as compras ignoradas, ausência de despesa oficial substituta e pagamento na conta pagadora.
- [X] T009 [US1] Aceitar a escolha em `transactions/api/TransactionCorrectionRequest.java` e gravá-la em `transactions/application/TransactionCorrectionService.java` pelo PATCH de `transactions/api/ManualTransactionController.java`. Uma mudança real grava campo editado e correção cifrada em transação atômica. Preservar validação de campos financeiros do PATCH misto e disparar eventos financeiros somente quando couber. Confirmar que `transactions/application/TransactionImportService.java` preserva o estado local no upsert.
- [X] T010 [US1] Implementar `IGNORED_BY_USER` na montagem de entradas e exclusões em `reporting/application/ReportEntryAssembler.java` e `reporting/application/SpendingExclusion.java`. Aplicar à origem e ao espelho/parcelas na competência, antes de agregação, tetos de crédito e rateio. Impedir que um reembolso da origem ignorada reduza outra despesa e preservar a verificação de existência das compras para a fatura oficial.
- [X] T011 [US1] Integrar os caminhos diretos de receitas, pendentes, categorias e série em `reporting/application/ReportingService.java` e `reporting/application/TransactionSummaryService.java` à mesma classificação. Garantir revisão opaca sensível à mudança em `reporting/application/SpendingProjectionService.java` e recarga da composição desatualizada em `budgets/application/BudgetEntriesService.java`.
- [X] T012 [P] [US1] Incluir a flag no cabeçalho, SELECT e mapeamento do dataset em `privacy/application/ExportDatasetCatalog.java`. Validar CSV, JSONL e histórico de correções dos dois titulares em `server/src/test/java/com/deltafinance/integration/ExportIT.java`.
- [X] T013 [P] [US1] Integrar a correção individual em `client/src/lib/api/domains/transactions.ts`, `client/src/features/transactions/components/TransactionRow.tsx` e `client/src/features/transactions/components/TransactionDetailDrawer.tsx`. Oferecer ação inversa, indicador “Ignorada”, foco, estado em andamento e erro. Reusar `client/src/lib/invalidation.ts` após sucesso para atualizar lista, detalhe, resumo, Dashboard e Orçamento.
- [X] T014 [US1] Exercitar menu da linha e detalhe em `client/src/features/transactions/__tests__/TransactionRow.test.tsx` e `client/src/features/transactions/__tests__/TransactionDetailDrawer.test.tsx`. Validar pela interface a alternância e as invariantes do MVP em `client/e2e/financial-regression.spec.ts`.

## Fase 4 — US2 · localizar e explicar as ignoradas (P2)

**Objetivo** — Conferir as movimentações fora do resultado. **Teste independente** — Partir de duas marcadas em páginas distintas, filtrar, pesquisar e confirmar “2 ignoradas” no recorte completo.

- [X] T015 [P] [US2] Cobrir em `server/src/test/java/com/deltafinance/integration/TransactionSearchIT.java` e `server/src/test/java/com/deltafinance/integration/TransactionSummaryIT.java` marca ausente/true/false, busca com e sem termo, conta, categoria, toConfirm, paginação, combinação com pendente/transferência/FX e parcela em outro mês. Verificar lista, grupos de exclusão e série na janela toda.
- [X] T016 [P] [US2] Cobrir URL, voltar, meses, vazio e singular/plural em `client/src/features/transactions/__tests__/filters.test.ts` e `client/src/features/transactions/__tests__/TransactionTotalsBar.test.tsx`. Usar total de origens retornado pelo servidor mesmo quando a página contém menos linhas.
- [X] T017 [US2] Propagar o seletor entre `transactions/api/TransactionController.java`, `transactions/application/SearchCriteria.java`, `transactions/application/TransactionQueryService.java`, `transactions/application/TransactionSearchQueryService.java` e `reporting/api/TransactionSummaryController.java`. Aplicar antes da paginação em lista simples e busca indexada, respeitando titular, recorte e cursor.
- [X] T018 [US2] Mapear o motivo em `reporting/application/TransactionSummaryExclusionView.java` e `reporting/application/TransactionSummaryService.java`. Contar origens distintas, com precedência para a marca e `amount=null`. Fazer os seletores valerem também nas composições do resumo e nas barras dos 12 meses.
- [X] T019 [US2] Ligar o filtro e o chip a `client/src/features/transactions/filters.ts`, `client/src/features/transactions/components/TransactionFiltersDrawer.tsx`, `client/src/features/transactions/pages/TransactionsPage.tsx` e `client/src/lib/api/domains/transactions.ts`. Sincronizar lista, resumo e URL, reiniciando paginação e seleção ao mudar o filtro.
- [X] T020 [US2] Exibir “1 ignorada” ou “N ignoradas” em `client/src/features/transactions/components/TransactionTotalsBar.tsx` e o motivo textual em `client/src/features/budgets/components/BudgetEntriesDrawer.tsx` e `client/src/features/dashboard/components/DashboardDrillDownDrawer.tsx`. Validar busca, recarga e contagem em `client/e2e/transactions-totals.spec.ts`.

## Fase 5 — US3 · ignorar, incluir e desfazer em lote (P3)

**Objetivo** — Corrigir várias escolhas com prévia verificável. **Teste independente** — Aplicar um estado a uma seleção mista, modificar um item posteriormente e conferir no undo a restauração e o motivo de cada item pulado.

- [X] T021 [P] [US3] Cobrir em `server/src/test/java/com/deltafinance/integration/CategorizationBatchIT.java` seleção de IDs, todos os resultados com exceções, candidatos já no alvo, 404 do novo modo, prévia vencida/obsoleta, falha parcial, retry e undo em até 24 h com edição posterior. Executar também prévia, apply e undo dos modos de categoria.
- [X] T022 [P] [US3] Especificar as interações de ignorar e incluir sem categoria em `client/src/features/transactions/__tests__/BatchToolbar.test.tsx` e `client/src/features/transactions/__tests__/BatchPreviewDialog.test.tsx`, inclusive item já no alvo, expiração e resultado parcial.
- [X] T023 [US3] Mapear SET_EXCLUDED, alvo e snapshot em `transactions/domain/BatchMode.java`, `transactions/domain/CategorizationBatch.java` e `transactions/domain/CategorizationBatchItem.java`. Adaptar `transactions/api/CategoryBatchPreviewRequest.java` e `transactions/api/CategoryBatchView.java` ao discriminador, aos dois tipos de seleção e aos valores nulos dos registros legados.
- [X] T024 [US3] Em `transactions/application/CategoryBatchService.java`, validar seletores e escopo, congelar o conjunto da lista, considerar exclusões explícitas e manter cobertura/limite de busca. Separar alvo e filtro de estado. Registrar estado anterior de todo candidato, resultado já no alvo e contagens. Preservar categorias, overrides e prévias anteriores.
- [X] T025 [US3] Em `transactions/application/CategoryBatchService.java` e `transactions/application/TransactionCorrectionService.java`, aplicar e desfazer somente as transições elegíveis com verificação de versão, persistência do resultado e histórico BATCH/BATCH_UNDO por item. Preservar retry parcial, idempotência, prazos e alterações posteriores. Confirmar invalidação da revisão das composições afetadas.
- [X] T026 [US3] Estender `client/src/lib/api/domains/categorization.ts`, `client/src/features/transactions/components/BatchToolbar.tsx` e `client/src/features/transactions/components/BatchPreviewDialog.tsx` para prévia, aplicação e desfazer dos dois alvos. Em `client/src/features/transactions/pages/TransactionsPage.tsx`, transmitir o recorte completo e suas exceções, exibir contagens e invalidar consultas após apply/undo.
- [X] T027 [US3] Validar em `client/e2e/categorization.spec.ts` seleção entre páginas, exceção manual, estados iniciais mistos, confirmação e reversão. Conferir os totais após cada operação e o fluxo de categoria no mesmo build.

## Fase 6 — Validação transversal e documentação

- [X] T028 [P] Verificar rotação do histórico e exclusão de conta nos cenários de F15 em `server/src/test/java/com/deltafinance/integration/KeyRotationIT.java` e `server/src/test/java/com/deltafinance/integration/AccountLifecycleIT.java`. Exercitar dois titulares e conferir o isolamento da marca, correções e itens de lote.
- [X] T029 [P] Verificar custo de consulta no recorte com parcelas e exclusões em `server/src/test/java/com/deltafinance/integration/QueryBudgetIT.java`. Validar a série de 12 meses e o teto de varredura da F08 sem consulta adicional por linha para buscar a marca.
- [X] T030 [P] Exercitar o roteiro em `client/e2e/a11y-app.spec.ts` com teclado e axe, 320/375/768/1280 px, dois temas e máscara. Registrar passos, conceitos visíveis, número de destinos e capturas sintéticas de antes/depois em `specs/019-ignorar-nas-analises/evidence/depois.md`.
- [X] T031 [P] Documentar a regra e seus motivos em `docs/features.md`, `docs/screens.md` e `docs/adr/0020-ignorar-nas-analises.md`. Conferir o número disponível e registrar o tratamento de espelhos, recorte só da conta pagadora e reembolso vinculado.
- [X] T032 Executar os comandos de `specs/019-ignorar-nas-analises/quickstart.md`, os gates locais de pre-commit/pre-push e `docs/review-checklist.md`. Registrar resultados, revisão do contrato/tipos, baseline de falhas e evidência das invariantes em `specs/019-ignorar-nas-analises/evidence/verificacao.md`.

## Dependências e execução incremental

Preparação → fundação → US1 (MVP) → US2 → US3 → fechamento. O serviço de correção e a projeção da US1 servem às três histórias. O modo “todos os resultados” da US3 depende da semântica de filtros da US2. Os testes de lote por IDs podem ser preparados com transações previamente marcadas.

| História | Trabalho paralelo possível |
| --- | --- |
| US1 | T006, T007 e T008 cobrem superfícies financeiras distintas. Após definir o contrato e o modelo, T012 e T013 podem avançar em paralelo à escrita e à projeção. |
| US2 | T015 e T016 fixam casos de API e apresentação. Com o contrato estável, T019 pode avançar junto com T017. |
| US3 | T021 e T022 fixam comportamentos independentes de backend e interface. T026 pode avançar com as respostas de contrato durante o desenvolvimento de T024–T025. |

**Rastreabilidade.** FR-001 a FR-003, FR-006 e FR-008 concentram-se na US1. FR-004 e FR-005 são verificadas na US2. FR-007 e a atualização após apply/undo são verificadas na US3. FR-009 atravessa as três histórias e a validação de privacidade. Entregar primeiro a ação individual após seu teste independente e validar cada incremento pelo roteiro correspondente.
