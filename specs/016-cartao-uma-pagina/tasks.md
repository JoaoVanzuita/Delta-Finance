# Tarefas — Cartão e fatura em uma página

Implementar a [especificação](spec.md) conforme o [plano](plan.md), o [contrato da API](contracts/api.md) e o [contrato da interface](contracts/interface.md). Caminhos relativos à raiz. Nos itens Java, `invoices/` e `accounts/` são relativos a `server/src/main/java/com/deltafinance/`.

## Fase 1 — Linha de base

- [X] T001 Registrar em `specs/016-cartao-uma-pagina/evidence/antes.md` a revisão e os resultados individuais dos três casos de InvoiceIT do quickstart, os valores de referência de parcial, crédito, estorno e comparação oficial, o número de passos e as capturas sintéticas da jornada atual.

## Fase 2 — Contrato e fundação do cliente

- [X] T002 Especificar a operação mensal, parâmetros, InvoiceMonthDetail, referências e Problem de mês vazio em `specs/001-finance/contracts/openapi.yaml`. Validar o contrato e regenerar `client/src/lib/api/schema.d.ts`.
- [X] T003 Expor a operação tipada em `client/src/lib/api/domains/cards.ts`, modelar nearestInvoice com validação em `client/src/lib/api/problem.ts` e definir chave mensal em `client/src/lib/query-keys.ts`. Garantir que `client/src/lib/invalidation.ts` alcance as variantes de mês e fatura após qualquer escrita relevante.

## Fase 3 — US1 · Consultar o cartão por vencimento (P1)

**Aceite independente.** Da lista, abrir em uma ação o cartão no mês desejado. Conferir data original da compra, resumo, itens, pagamentos e recuperação de mês vazio. A consulta funciona para faturas locais e exclusivamente oficiais.

- [X] T004 [P] [US1] Adicionar casos HTTP em `server/src/test/java/com/deltafinance/integration/InvoiceMonthIT.java` cobrindo local, oficial associada e órfã, vencimento diferente do fechamento, colisão, sem histórico, vizinha empatada, mês inválido, dois titulares, conta não CREDIT e leitura repetida sem gravação. Afirmar igualdade de detalhe por ID, filtros e subtotal com encargos e estorno.
- [X] T005 [P] [US1] Escrever casos de apresentação em `client/src/features/cards/__tests__/CardDetail.test.tsx` para todos os campos do cabeçalho/resumo, seleção mensal, detalhe incompleto, moeda, ausência, sugestão, ciclos coincidentes, compras sem fatura e troca rápida. Fazer falhar o teste se o cliente chamar a listagem de faturas para escolher o mês.
- [X] T006 [US1] Adicionar consultas de candidatos e vizinhos por titular, cartão e data em `invoices/domain/InvoiceRepository.java` e `invoices/domain/ProviderBillRepository.java`. Implementar em `invoices/application/InvoiceCycleLookup.java` a resolução somente leitura com ordenação e empate do contrato. Reutilizar as regras de associação de `invoices/application/ProviderBillService.java` sem duplicar evidência entre meses.
- [X] T007 [US1] Coordenar a consulta em `invoices/application/InvoiceQueryService.java` com requireCard, seleção explícita validada e projeção do detalhe com subtotal bruto autoritativo. Compartilhar a montagem de itens, pagamentos, pares e fatura oficial com o detalhe por ID.
- [X] T008 [US1] Expor o GET em `invoices/api/InvoiceController.java` com AuthenticatedUser. Serializar resposta e extensão de Problem conforme o contrato em `server/src/main/java/com/deltafinance/shared/errors/ProblemFactory.java` e no handler correspondente. Diferenciar o mês vazio de cartão alheio ou inexistente sem expor sugestões indevidas.
- [X] T009 [US1] Extrair InvoiceSummary e InvoiceItemsList de `client/src/features/invoices/pages/InvoiceDetailPage.tsx` para `client/src/features/invoices/components/`. Preservar sinais, parcelas, data da compra, destaques e ações atuais. Usar `client/src/features/transactions/components/TransactionRow.tsx` para transações reais e conservar a representação dos demais tipos de item.
- [X] T010 [US1] Montar cabeçalho, MonthStepper, resumo, compras e pagamentos do ciclo em `client/src/features/cards/pages/CardDetailPage.tsx`. Usar `client/src/lib/month/useMonthParam.ts`, tratar vazio, vizinha e seletor excepcional, manter o mês na URL e impedir dados ou ações obsoletos. Ligar o botão elegível ao diálogo existente.
- [X] T011 [US1] Reaproveitar as leituras de pendências de `client/src/features/invoices/pages/InvoicesPage.tsx` na página mensal. Abrir “Compras ainda sem fatura” sob demanda, com contagens do overview, paginação/atalho a transações e tratamento de falha. Manter acesso a créditos não alocados e `client/src/features/invoices/components/InstallmentsSection.tsx`.
- [X] T012 [US1] Atualizar os atalhos da listagem em `client/src/features/cards/components/CardsSection.tsx` e dos painéis de cartões ainda usados em `client/src/features/cards/pages/CardsPage.tsx`. Propagar o mês selecionado ao cartão e validar o percurso de uma ação em `client/e2e/month-navigation.spec.ts`.

## Fase 4 — US2 · Registrar pagamento e conferir a composição (P1)

**Aceite independente.** Registrar R$ 40 em fatura de R$ 100, repetir a solicitação e recarregar. Conferir um único pagamento, consumo intacto, saldo de R$ 60, detalhe do banco e trilha de correções.

- [X] T013 [P] [US2] Adaptar `client/src/features/invoices/__tests__/InvoiceDetail.test.tsx` aos componentes compostos. Testar parcial, créditos, pares ambíguos, ausência de detalhe local, fatura paga, comparação entre moedas e manutenção das permissões de correção.
- [X] T014 [US2] Extrair InvoicePaymentsList, InvoiceProviderComparison e InvoiceCorrections em `client/src/features/invoices/components/`. Mover o comportamento de `client/src/features/invoices/pages/InvoiceDetailPage.tsx` para esses blocos, mantendo pares, conciliação explícita em disclosure, edição de itens, justificativas e histórico sob demanda.
- [X] T015 [US2] Integrar os blocos e `client/src/features/invoices/components/InvoicePaymentDialog.tsx` à página mensal em `client/src/features/cards/pages/CardDetailPage.tsx`. Fixar o ID da fatura ao abrir a ação, preservar a chave de idempotência em retry, confirmar o alvo antes do envio e atualizar as consultas após sucesso, inclusive se o usuário já mudou de mês.
- [X] T016 [US2] Exercitar em `client/e2e/invoices.spec.ts` o pagamento parcial com repetição, recarga, composição oficial/local, pares e restrições de fatura paga/officialOnly. Comparar com as invariantes de `server/src/test/java/com/deltafinance/integration/FinalInvoiceIT.java` e da baseline.

## Fase 5 — US3 · Manter favoritos e concentrar ajustes (P2)

**Aceite independente.** Seguir um favorito de item ou pagamento até a fatura exata e retornar à origem. Abrir a engrenagem com ciclo oficial completo, incompleto e manual. Conferir as ações permitidas em cada caso.

- [X] T017 [P] [US3] Criar matriz em `client/src/app/__tests__/router.test.tsx` para rotas antigas, tabs, mês, ID oficial, coincidência de ciclos, itemId/paymentId, returnTo permitido, Voltar, 404 e expiração da sessão.
- [X] T018 [P] [US3] Cobrir em `client/src/features/invoices/__tests__/CardCycleSettings.test.tsx` a exibição condicional por origem e datas, estado de carregamento, limite e retorno de foco. Em `server/src/test/java/com/deltafinance/integration/CardCycleImportIT.java` testar edição de limite com conservação de ciclo oficial.
- [X] T019 [US3] Compor a engrenagem em `client/src/features/cards/pages/CardDetailPage.tsx` com `client/src/components/DisplayNameEditor.tsx` e `client/src/features/invoices/components/CardCycleSettings.tsx`. Preservar o nome e o limite elegíveis. Em `accounts/application/CardProfileService.java` conservar a origem do ciclo ao salvar somente o limite. Validar a autorização e os dias permitidos.
- [X] T020 [US3] Converter as entradas antigas em redirecionamentos autenticados em `client/src/app/router.tsx`. Resolver a fatura pelo ID, usar replace, preservar o mês do vencimento, ID exato, destaques, intenção das abas e retorno interno permitido. Tratar erro de rede com nova tentativa e alvo ausente com mensagem.
- [X] T021 [US3] Atualizar os percursos de favoritos e retornos em `client/e2e/navigation.spec.ts` e `client/e2e/invoices.spec.ts`. Exercitar recarga, Voltar e link oriundo do orçamento. Conferir foco do destaque e fechamento da engrenagem.

## Fase 6 — Validação transversal

- [X] T022 [P] Executar em `client/e2e/a11y-app.spec.ts` as três jornadas com axe, teclado, máscara e regressão visual em 320, 375, 768 e 1280 px, claro e escuro. Cobrir erro, vazio, sessão expirada e sincronia parcial.
- [X] T023 [P] Medir em `server/src/test/java/com/deltafinance/integration/QueryBudgetIT.java` a consulta mensal com históricos curto e longo e verificar o isolamento das referências. Em `client/e2e/financial-regression.spec.ts`, comparar total, saldo, crédito excedente, estorno e reconciliação com a fatura do banco antes/depois e com os recortes de Transações, Início e Orçamento.
- [X] T024 Atualizar `docs/features.md` e `docs/screens.md` com o acesso mensal, a compatibilidade de URLs, a regra de ciclo e os estados sem dados.
- [X] T025 Executar o [quickstart](quickstart.md) e `docs/review-checklist.md`. Registrar em `specs/016-cartao-uma-pagina/evidence/depois.md` as saídas de Maven, verify, format:check, openapi:check, Playwright e axe, os três KF nominalmente, métricas de passos e consultas e capturas sintéticas comparáveis. Verificar SC-001 a SC-004.

## Dependências e estratégia de entrega

T001 antecede alterações de comportamento. T002 fixa o contrato de T003 e T006–T008. US1 entrega o primeiro incremento utilizável e desbloqueia a integração final de US2 e US3. Concluir a extração e a paridade dos blocos de US2 antes de substituir a rota por ID em T020. A prevenção de gravação do ciclo em T019 exige a regressão de T018. Encerrar após os gates transversais.

| História | Exemplo de execução em paralelo |
| --- | --- |
| US1 | T004 no contrato HTTP e T005 no cliente. Com o contrato fixado, T006 e a extração T009 usam arquivos independentes. |
| US2 | T013 nos testes de detalhe e T014 na extração, com os mesmos casos de aceitação. |
| US3 | T017 nos favoritos e T018 nos testes de ciclo. |

| Requisitos | Tarefas que entregam ou verificam |
| --- | --- |
| FR-001, FR-002, FR-003 | T002–T010, T012, T020–T021 |
| FR-004, FR-005 | T004–T011, T013–T016, T023 |
| FR-006 | T003, T010, T013–T016, T023 |
| FR-007, FR-008 | T017–T021 |
| FR-009 | T004–T005, T008–T010, T017, T021–T025 |
