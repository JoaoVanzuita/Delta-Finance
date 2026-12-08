# Tarefas — Simplificações e remoções de baixo risco

**F21 · 023-simplificacoes** · [Especificação](spec.md) · [Plano](plan.md) · [Pesquisa](research.md) · [Modelo](data-model.md) · [Contrato](contracts/api.md) · [Validação](quickstart.md)

Os caminhos partem da raiz do repositório. Cada área começa com testes que reproduzem a diferença entre o comportamento atual e o especificado. As fases seguem a ordem de risco da especificação (FR-015) e cada uma é um commit próprio, reversível isoladamente. Marcar as tarefas após execução e verificação.

**Ordem de publicação:** T001–T006 → US3 → US2 → US7 → US6 → US5 → US4 → US1 → US8 → release.

## Fase 1 — Contrato e linha de base

- [X] T001 Completar `specs/023-simplificacoes/evidence/baseline.md` com os números observados dos três recortes fixos (todas as contas no mês corrente, uma conta corrente no mês corrente, uma categoria no trimestre) e a contagem de passos de cada uma das oito áreas.
- [X] T002 Incorporar ao contrato `specs/001-finance/contracts/openapi.yaml` o campo `Invoice.totalSource` (enum `PROVIDER_BILL` ou `LOCAL_ITEMS`, obrigatório), a semântica de `Invoice.total`, o código de erro `INVOICE_MANAGED_BY_PROVIDER` e `deprecated: true` com nota de substituição em `POST /invoices/{id}/reconcile-provider`, `PUT /accounts/{id}/reserved-balance-treatment`, `GET /budgets/months/{month}/entries` e `GET /investments/contributions`.
- [X] T003 Regenerar `client/src/lib/api/schema.d.ts` e confirmar `npm run openapi:check` sem diff, conforme `client/package.json`.
- [X] T004 [P] Registrar a decisão em `docs/adr/0024-simplificacoes-de-baixo-risco.md`, conferindo a sequência após `0023-metas-simples.md` no merge: total do banco como valor exibido, divergência derivada, operações obsoletas mantidas até a F18 e efeito de reserva preservado no patrimônio.

## Fase 2 — Fundação comum

- [ ] T005 [P] Criar `client/src/components/ui/disclosure.tsx` como bloco recolhível controlado, com `aria-expanded`, `aria-controls`, foco preservado e alvo de 44 px, cobrindo abertura, fechamento e estado vazio em `client/src/components/ui/__tests__/disclosure.test.tsx`.
- [ ] T006 [P] Criar `client/src/lib/transaction-links.ts` com o construtor do recorte `{ categoria, tag, conta, mês }` para `/transactions`, preservando `month`, e teste de tabela em `client/src/lib/__tests__/transaction-links.test.ts`. Manter `client/src/components/layout/navigation.ts` intacto, porque é a navegação e não o construtor de links.

## Fase 3 — US3 · Detalhe da transação sem jargão (P2)

**Entrega verificável:** abrir um lançamento com regra aplicada e outro sem regra. A primeira camada mostra categoria, conta, data, valor e notas; "Detalhes técnicos" recolhido revela exatamente o conteúdo atual.

- [ ] T007 [P] [US3] Cobrir primeira camada, bloco recolhido, expansão, estado vazio e máscara com valores ocultos em `client/src/features/transactions/__tests__/TransactionDetailDrawer.test.tsx`.
- [ ] T008 [US3] Extrair proveniência da categoria, prioridade e versão da regra, identificador externo mascarado e histórico de correções de `client/src/features/transactions/components/TransactionDetailDrawer.tsx` para o disclosure criado em T005, mantendo fora do bloco as ações de ignorar, criar regra, editar e excluir.
- [ ] T009 [US3] Ajustar o rótulo em `client/src/lib/labels.ts` e os textos de estado vazio do detalhe, sem remover nenhum campo do modelo de leitura usado por `client/src/lib/api/domains/transactions.ts`.

## Fase 4 — US2 · Um só caminho para os lançamentos (P1)

**Entrega verificável:** partir de "Ver lançamentos" no Orçamento e de um total no Início e chegar à lista filtrada, com o mesmo total do recorte e os dois drawers removidos.

- [ ] T010 [P] [US2] Cobrir o construtor em teste de tabela: categoria e mês, tag, conta, mês preservado entre rotas e recorte sem filtros. Usar `client/src/lib/__tests__/transaction-links.test.ts`.
- [ ] T011 [US2] Trocar `BudgetEntriesDrawer` pelo link em `client/src/features/budgets/pages/BudgetsPage.tsx` e `client/src/features/budgets/components/BudgetCategoryRow.tsx`, remover `client/src/features/budgets/components/BudgetEntriesDrawer.tsx` e `client/src/features/budgets/__tests__/BudgetEntriesDrawer.test.tsx`, e atualizar `client/src/features/budgets/__tests__/BudgetCategoryRow.test.tsx`.
- [ ] T012 [US2] Trocar os drawers de drill-down pelo mesmo link em `client/src/features/dashboard/pages/DashboardPage.tsx`, `client/src/features/dashboard/components/CategorySpendList.tsx` e `client/src/features/dashboard/components/MonthResultCard.tsx`, e remover `DashboardDrillDownDrawer.tsx`, `DashboardCategoryDrawer.tsx` e `client/src/features/dashboard/__tests__/DashboardDrillDownDrawer.test.tsx`.
- [ ] T013 [P] [US2] Retirar de `client/src/lib/query-keys.ts` e `client/src/lib/invalidation.ts` as chaves que ficarem sem consumidor com a remoção dos drawers, sem tocar nas chaves usadas por Transações, Início e Orçamento.
- [ ] T014 [US2] Cobrir em `client/e2e/budgets.spec.ts` e `client/e2e/dashboard.spec.ts` o caminho do total até a lista, conferindo que o total da barra da F08 é igual ao total que originou o clique e que a navegação preserva o mês.

## Fase 5 — US7 · Investimentos sem a aba Aportes (P3)

**Entrega verificável:** Investimentos apresenta Rendimento, Posições, Proventos e Patrimônio; o aplicado no mês aparece em Rendimento com o valor que a aba removida exibia; link antigo abre Rendimento.

- [ ] T015 [P] [US7] Cobrir ausência da aba de aportes, presença de `netApplied` em Rendimento e link antigo em `client/src/features/investments/__tests__/InvestmentsDashboard.test.tsx` e `client/src/features/investments/__tests__/InvestmentReturnSection.test.tsx`.
- [ ] T016 [US7] Remover a aba `contributions` de `client/src/features/investments/pages/InvestmentsPage.tsx`, ajustar `parseTab` e `searchParamsWithTab` para redirecionar o valor antigo a `returns`, e apresentar o valor aplicado no mês em `client/src/features/investments/components/InvestmentReturnSection.tsx`.
- [ ] T017 [US7] Remover `client/src/features/investments/components/InvestmentContributionsSection.tsx` e o consumo em `InvestmentHistorySection.tsx`, e marcar `GET /investments/contributions` como `deprecated` em `server/src/main/java/com/deltafinance/investments/api/InvestmentDashboardController.java`, mantendo a resposta atual.
- [ ] T018 [P] [US7] Retirar os métodos sem consumidor de `client/src/lib/api/domains/investments.ts` e `client/src/lib/api/finance.ts`, e atualizar `client/e2e/investments.spec.ts` para a nova ordem de abas.

## Fase 6 — US6 · Saldo reservado em uma linha (P3)

**Entrega verificável:** conta com reserva mostra uma linha, conta sem reserva não mostra, reserva desconhecida é indisponível, e o patrimônio líquido de todas é idêntico ao da linha de base.

- [ ] T019 [P] [US6] Cobrir linha única, ausência da linha, reserva desconhecida, remoção do seletor e patrimônio inalterado em `client/src/features/accounts/__tests__/AccountDetail.test.tsx`.
- [ ] T020 [US6] Reduzir `client/src/features/accounts/components/ReservedBalancesSection.tsx` a uma linha informativa com `Account.reservedBalanceTotal`, sem seletor de tratamento e sem gráfico, preservando os nomes de exibição.
- [ ] T021 [US6] Remover `client/src/features/accounts/components/ReservedBalanceHistory.tsx` e seu consumo em `client/src/features/accounts/pages/AccountDetailPage.tsx`, incluindo a mutação de tratamento; retirar o seletor de `client/src/features/integration/components/InstitutionConnectionCard.tsx` e atualizar `client/src/features/integration/__tests__/ConnectionsList.test.tsx`.
- [ ] T022 [US6] Marcar `PUT /accounts/{id}/reserved-balance-treatment` como `deprecated` em `server/src/main/java/com/deltafinance/accounts/api/AccountController.java` e o campo `reservedBalanceTreatment` como obsoleto no schema, preservando a resposta e a auditoria em `server/src/main/java/com/deltafinance/accounts/application/ReservedBalanceTreatmentService.java`.
- [ ] T023 [P] [US6] Cobrir em `server/src/test/java/com/deltafinance/integration/ReservedBalanceIT.java`, `ReservedBalanceFallbackIT.java` e `WealthIT.java` que o patrimônio e a composição continuam iguais, inclusive para conta em `SEPARATE_ASSET`.

## Fase 7 — US5 · Regra no momento da correção (P3)

**Entrega verificável:** corrigir a categoria de um lançamento com descrição oferece a regra, criar só após confirmação e sem retroatividade; a página de regras continua em Configurações.

- [ ] T024 [P] [US5] Cobrir oferta, aceite, recusa, ausência da oferta em transferência e pagamento de fatura, categoria limpa e regra equivalente em `client/src/features/transactions/__tests__/CategoryQuickEdit.test.tsx`.
- [ ] T025 [US5] Implementar a oferta em `client/src/features/transactions/components/CategoryQuickEdit.tsx`, reutilizando o payload de `client/src/lib/api/domains/categorization.ts` e o serviço de regras existente. Não aplicar retroativamente e informar o efeito para lançamentos futuros.
- [ ] T026 [US5] Confirmar que `client/src/features/categorization/pages/CategorizationRulesPage.tsx` continua acessível em Configurações e remover dela apenas a duplicação de caminho, preservando `RuleFormDialog.tsx` e `RulePreviewDialog.tsx`.
- [ ] T027 [P] [US5] Cobrir em `server/src/test/java/com/deltafinance/integration/CategorizationRuleIT.java` a criação a partir da descrição, a rejeição de regra equivalente e a ausência de aplicação retroativa.

## Fase 8 — US4 · Lote sem prévia obrigatória (P2)

**Entrega verificável:** aplicar categoria a 3 lançamentos conclui com uma confirmação e desfazer; aplicar a 60 mantém a prévia.

- [ ] T028 [P] [US4] Cobrir o limiar de 50, o aviso com desfazer, a falha parcial e a expiração do desfazer em `client/src/features/transactions/__tests__/BatchPreviewDialog.test.tsx` e `BatchToolbar.test.tsx`.
- [ ] T029 [US4] Aplicar direto até 50 lançamentos em `client/src/features/transactions/pages/TransactionsPage.tsx`, mantendo `BatchPreviewDialog` para conjuntos acima do limiar e preservando `client/src/features/transactions/components/BatchPreviewDialog.tsx` como prévia.
- [ ] T030 [US4] Cobrir em `server/src/test/java/com/deltafinance/integration/CategorizationBatchIT.java` a reversão de todos os modos usados com o novo fluxo e a restauração de itens que estavam sem categoria, sem mudar `server/src/main/java/com/deltafinance/transactions/domain/BatchMode.java`.

## Fase 9 — US1 · Fatura do cartão importado reflete o banco (P1)

**Entrega verificável:** cartão importado exibe o total do banco, informa a divergência no detalhe sem oferecer conciliação, e não oferece item nem pagamento manual; cartão manual mantém todas as ações.

- [ ] T031 [P] [US1] Cobrir precedência do total, `totalSource`, divergência derivada e ausência de informação do banco em `server/src/test/java/com/deltafinance/integration/InvoiceIT.java` e `FinalInvoiceIT.java`.
- [ ] T032 [P] [US1] Cobrir recusa de item e pagamento manual em fatura `PROVIDER_BILL` com `409 INVOICE_MANAGED_BY_PROVIDER` e aceitação em `LOCAL_ITEMS` em `server/src/test/java/com/deltafinance/integration/InvoiceIT.java`.
- [ ] T033 [US1] Implementar `totalSource` e a precedência do total do banco em `server/src/main/java/com/deltafinance/invoices/application/InvoiceQueryService.java` e `InvoiceView.java`, usando `ProviderBillView.totalDifference` como única fonte da divergência e sem persistir valor novo.
- [ ] T034 [US1] Recusar item e pagamento manual em fatura do provedor em `server/src/main/java/com/deltafinance/invoices/application/InvoiceItemService.java` e `InvoicePaymentService.java`, e manter a conciliação existente funcionando para clientes antigos em `InvoiceReconciliationService.java` e `server/src/main/java/com/deltafinance/invoices/api/InvoiceController.java`.
- [ ] T035 [US1] Retirar a ação de conciliação de `client/src/features/invoices/components/InvoiceProviderComparison.tsx`, remover `ProviderReconciliationDialog.tsx` e apresentar a divergência como aviso com total do banco, total das compras e diferença, respeitando a máscara.
- [ ] T036 [US1] Esconder inclusão, edição e exclusão de item e o registro de pagamento manual em `client/src/features/invoices/pages/InvoiceDetailPage.tsx` e `InvoicesPage.tsx` quando `totalSource` é `PROVIDER_BILL`, mantendo-os em `LOCAL_ITEMS` e preservando correção de categoria, nota e vínculo de estorno.
- [ ] T037 [US1] Atualizar `client/e2e/invoices.spec.ts` e `client/e2e/manual-reconciliation.spec.ts` para o fluxo sem conciliação, cobrindo 375 px e 1280 px.

## Fase 10 — US8 · Patrimônio automático (P3)

**Entrega verificável:** Patrimônio apresenta a série mensal sem captura manual e sem drawer de registro; mês sem registro mostra ausência com a data do último conhecido; itens manuais continuam editáveis.

- [ ] T038 [P] [US8] Cobrir série automática, ausência de captura, mês sem registro e itens manuais em `client/src/features/wealth/__tests__/WealthOverview.test.tsx`.
- [ ] T039 [US8] Remover a mutação de captura de `client/src/features/wealth/components/WealthHistorySection.tsx`, remover `client/src/features/wealth/components/WealthSnapshotDrawer.tsx` e manter `WealthComposition.tsx`, `ManualItemForm.tsx` e `client/src/features/wealth/pages/WealthPage.tsx` sem alteração de dados.
- [ ] T040 [P] [US8] Cobrir em `server/src/test/java/com/deltafinance/integration/WealthIT.java` e `WealthSnapshotIT.java` que a série e os registros permanecem iguais com a captura manual ainda disponível na API.

## Fase 11 — Release e transversais

- [ ] T041 Confirmar preservação e exportação em `server/src/test/java/com/deltafinance/integration/ExportIT.java`, `AccountLifecycleIT.java` e `KeyRotationIT.java`: série de reserva, snapshots patrimoniais e itens manuais em fatura importada continuam exportáveis e cobertos pela exclusão de conta.
- [ ] T042 Confirmar que nenhuma migração foi criada em `server/src/main/resources/db/migration/` e que `server/src/test/java/com/deltafinance/integration/MigrationIT.java` continua verde com a última versão `V039`.
- [ ] T043 Cobrir isolamento entre titulares em toda leitura e ação tocada: `client/e2e/isolation.spec.ts` e os IT correspondentes, esperando 404 indistinguível.
- [ ] T044 Executar acessibilidade e máscara em `client/e2e/a11y.spec.ts`, `a11y-app.spec.ts`, `a11y-dashboard.spec.ts` e `card-month-a11y.spec.ts` a 320, 375, 768 e 1280 px, temas claro e escuro, com valores ocultos.
- [ ] T045 Confirmar que as quatro operações obsoletas continuam respondendo e constam com `deprecated: true` em `server/src/test/java/com/deltafinance/integration/ContractSurfaceIT.java`.
- [ ] T046 Preencher `specs/023-simplificacoes/evidence/verification.md` com a comparação antes/depois por área: passos, superfícies removidas, termos técnicos e os números da invariante financeira dos três recortes fixos.
- [ ] T047 Atualizar `docs/features.md` e `docs/screens.md` para as oito áreas, removendo os drawers, a aba Aportes, o seletor de reserva e a captura de patrimônio do mapa de telas.
- [ ] T048 Executar os gates finais: `./mvnw verify` em `server/`, `npm run verify` e `npm run format:check` em `client/`, sem nova falha além de `KF-001` a `KF-003`.

## Notas

**Testes.** São parte da implementação, conforme o princípio XIII. Cada área tem teste antes da mudança: T007, T010, T015, T019, T024, T028, T031, T032 e T038 reproduzem a diferença; os demais cobrem invariante, isolamento e contrato.

**Dependências entre fases.** Nenhuma hard. As áreas não compartilham migração, coluna, cache ou componente, o que permite reverter uma sem as outras. T005 e T006 são pré-requisitos de US3 e US2 respectivamente; T001 a T004 são pré-requisitos de todas. US1 fecha depois das demais por concentrar a única mudança de precedência financeira.

**Paralelismo.** T004, T005, T006, T007, T010, T013, T015, T018, T019, T023, T024, T027, T028, T031, T032, T038 e T040 têm arquivos distintos e podem correr em paralelo. US2, US7, US6 e US8 são só cliente e podem ser entregues por pessoas diferentes.

**Estratégia.** US3 é o incremento mais barato e serve de aquecimento. US2 e US1 são as de maior valor: US2 elimina três superfícies duplicadas, US1 remove a única decisão manual com efeito financeiro. US7, US6, US5, US4 e US8 são reduções de interface puras. Se o tempo faltar, US8 pode ser adiada sem bloquear as demais.
