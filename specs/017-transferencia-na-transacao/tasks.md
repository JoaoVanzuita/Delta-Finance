# Tarefas — Transferência na transação

**F13 · 017-transferencia-na-transacao** · [Spec](spec.md) · [Plano](plan.md) · [Modelo](data-model.md) · [Contratos](contracts/api.md) · [Validação](quickstart.md)

Caminhos de aplicação Java abaixo de `server/src/main/java/com/deltafinance/` e caminhos de testes Java abaixo de `server/src/test/java/com/deltafinance/`. Demais caminhos partem da raiz. [P] identifica tarefas em arquivos diferentes que admitem execução paralela depois dos pré-requisitos da fase.

## Fase 1 · Preparação

- [X] T001 [P] Medir em `specs/017-transferencia-na-transacao/evidence/antes.md` a jornada atual de confirmação, destinos no menu, passos e conceitos da primeira dobra. Registrar referência de InvoiceIT/KF-001 a KF-003 e saldos, pagamentos, previstos e totais sintéticos da matriz do quickstart.
- [X] T002 [P] Promover `specs/017-transferencia-na-transacao/contracts/api.md` a `specs/001-finance/contracts/openapi.yaml`, incluindo consultas, discriminantes, origens, comandos, erros, paginação e compatibilidade da F07. Regenerar `client/src/lib/api/schema.d.ts`.

## Fase 2 · Fundações comuns

- [X] T003 [P] Especificar em `integration/MigrationIT.java` a migração de uma base V034 com par confirmado, sugestão, veto e ocorrência manual, além da instalação vazia. Asserir FKs por titular, nulabilidade e exclusividade dos alvos e preservação do histórico.
- [X] T004 Criar em `server/src/main/resources/db/migration/` a próxima migração sequencial com sufixo `__matching_auto_origin.sql`. Em internal_match, acrescentar origem AUTO/USER (nula antes da confirmação), INVALIDATED e alvo invoice_id. Exigir um alvo por débito, TRANSFER com crédito distinto e CARD_PAYMENT com crédito ou fatura do titular. Aplicar unicidade por identidade, preservar FKs e migrar confirmados antigos para USER. Estender a restrição de origem da recurring_match para AUTO, MANUAL e SUGGESTED, conservando índices ativos e vetos da V034.
- [X] T005 Mapear estados, alvo opcional e origem em `reconciliation/domain/InternalMatch.java`, `InternalMatchStatus.java` e `InternalMatchRepository.java`. Adaptar views legadas, ordenação e consulta por participante para pares existentes e alvo fatura. Preservar criação de transferência manual como USER.
- [X] T006 Definir em `server/src/main/resources/application.yml` o padrão `delta.matching.auto-confirm=true`. Em `reconciliation/application/InternalMatchService.java`, separar consultas de candidatos da execução que decide e preparar o sinal de conclusão por titular para consumo da F07. Manter o processamento disponível para retry após falha.

## Fase 3 · US1 · Reconhecimento automático e desfazer (P1, MVP)

**Entrega independente.** Importar um par de contas e um pagamento únicos, verificar o resultado do mês, desfazer pelo detalhe e repetir a importação.

- [X] T007 [P] [US1] Ampliar `integration/InternalMatchIT.java` com igualdade decimal, extremos de 2/7 dias, empate bilateral, sinais, moeda ausente/divergente, titular B, veto prévio, flag desligada, corrida, retry, concorrente que chega em lote posterior e mudança de um centavo em par AUTO.
- [X] T008 [P] [US1] Cobrir em `integration/InvoiceIT.java` e `reporting/application/ReportEntryAssemblerInvoicePaymentTest.java` crédito identificado, estorno, total fechado sem crédito, duplicidade de evidências, duas faturas, crédito posterior, desfazer, parcial e fatura já paga. Comparar o consolidado e o recorte só do pagador.
- [X] T009 [P] [US1] Cobrir rótulos, origem, “Não é”, resposta de conflito e atualização de valores mascarados em `client/src/features/transactions/__tests__/TransactionDetailDrawer.test.tsx`.
- [X] T010 [US1] Implementar em `reconciliation/application/InternalMatchService.java` a avaliação bilateral antes de qualquer escolha gulosa, em lote, pela janela civil e por moeda/valor efetivos. Excluir pendente, removido, rejeitado e disputa entre tipos, incluindo transações em contas sincronizadas separadamente.
- [X] T011 [US1] Implementar a consulta de evidências por porta em `reconciliation/application/` e adaptador em `invoices/application/`, reutilizando `invoices/application/CardPaymentClassifier.java` e `InvoicePaymentRecognitionService.java`. Resolver mesmo pagamento entre crédito e ciclo fechado do titular, janela de 7 dias inclusivos, moeda idêntica e crédito tardio.
- [X] T012 [US1] Em `reconciliation/application/InternalMatchDecisionService.java`, compartilhar decisão transacional entre AUTO e USER. Serializar por titular e recursos em ordem estável, reler alternativas, preservar vetos, reabrir AUTO se surgir segundo candidato igualmente plausível, limpar alternativas obsoletas e registrar origem, ator, tempo e razão sanitizada em `shared/audit/AuditEventType.java`. Revalidar AUTO segundo os critérios exatos e preservar a política dos vínculos legados.
- [X] T013 [US1] Em `connections/application/PluggySyncService.java`, `ConnectionService.java` e `ItemReconciliationService.java`, ligar a decisão à conclusão bem-sucedida da importação, inclusive reprocessamento e troca de item. Avaliar a flag só para novas decisões AUTO, publicar sinal para recorrência depois do processamento bancário e assegurar retry idempotente.
- [X] T014 [US1] Implementar o desfazer em `reconciliation/api/InternalMatchController.java` e `reconciliation/application/InternalMatchDecisionService.java`. Confirmado AUTO passa a REJECTED e veta a mesma liquidação, inclusive alvo equivalente. Registrar invalidação da origem separadamente. Incluir o novo comando no `security/IdempotencyFilter.java` e verificar replay, 404 e conflito.
- [X] T015 [US1] Em `invoices/application/InvoicePaymentMatchListener.java` e `reporting/application/ReportEntryAssembler.java`, recompor atribuição de pagador e projeção no confirmar, invalidar e desfazer, inclusive sem crédito. Emitir `transactions/application/TransactionFinancialChangedEvent.java` por fato alterado sem ciclos nem duplicação. Conferir competência, compras, saída do pagador e saldos.
- [X] T016 [US1] Expor vínculo e ações permitidas em `transactions/application/TransactionView.java` e leitura em lote por porta. Integrar mutação, rótulos e desfazer em `client/src/lib/api/domains/reconciliation.ts`, `client/src/features/transactions/components/TransactionRow.tsx`, `TransactionDetailDrawer.tsx` e `client/src/lib/invalidation.ts`. Atualizar também Início, Orçamento e faturas.

## Fase 4 · US2 · Resolver dúvidas em Transações (P2)

**Entrega independente.** Com um débito e dois créditos, conferir N, escolher um no detalhe e verificar a atualização. Em outro lançamento, registrar transferência para carteira não conectada.

- [X] T017 [P] [US2] Estender `integration/TransactionSummaryIT.java` com lista, busca, resumo, série e contagem por ID distinto antes da paginação. Incluir múltiplos candidatos, dois meses, múltiplas contas, filtros e caso sem candidato.
- [X] T018 [P] [US2] Em `integration/InternalMatchIT.java`, testar comando USER com e sem contraparte, contraparte do outro titular, par indisponível, replay, divergência revisável, categoria canônica já presente por regra e reimportação após escolha unilateral.
- [X] T019 [P] [US2] Escrever cenários em `client/e2e/reconciliation.spec.ts` e `client/e2e/manual-reconciliation.spec.ts` para link antigo, pendência antiga, card, chip, detalhe, seleção/rejeição, carteira não conectada, última pendência e ausência de score.
- [X] T020 [US2] Criar porta de leitura de casos em `transactions/application/` e implementação bancária em `reconciliation/application/InternalMatchService.java`. Identificar débitos com mais de um candidato ou com diferença admitida pela política de sugestões. Devolver IDs e opções com alvo de lançamento ou fatura. Excluir vetos, resolvidos e recursos alheios.
- [X] T021 [US2] Acrescentar `toConfirm` e contagem ao contrato da lista em `transactions/api/TransactionController.java`, `transactions/application/TransactionQueryService.java` e `TransactionSearchQueryService.java`. Aplicar em lote antes de ordenar, paginar e contar, também na busca HMAC. Usar a mesma seleção em `reporting/api/TransactionSummaryController.java` e `reporting/application/TransactionSummaryService.java`.
- [X] T022 [US2] Implementar GET de candidatos e POST manual em `reconciliation/api/InternalMatchController.java`, `reconciliation/application/InternalMatchDecisionService.java` e `security/IdempotencyFilter.java`. Com contraparte usar USER. Sem contraparte aplicar Transferências via `transactions/application/TransactionCorrectionService.java`, promover USER_OVERRIDE e proteger a edição mesmo com ID anterior igual. Conservar histórico e controles de natureza.
- [X] T023 [US2] Em `reporting/application/ReportingService.java` e `DashboardSummaryView.java`, fornecer contagem do card com o período e a conta indicados no link. Alinhar o badge de navegação em `connections/api/SyncController.java` e `client/src/app/layouts.tsx` à sua abrangência, preservando compatibilidade dos contadores legados.
- [X] T024 [US2] Levar `toConfirm` pela URL, consultas e chaves em `client/src/features/transactions/filters.ts`, `pages/TransactionsPage.tsx`, `client/src/lib/api/domains/transactions.ts` e `client/src/lib/query-keys.ts`. Implementar chip, estado vazio, cursor reiniciado e continuação do histórico para favorito sem período.
- [X] T025 [US2] Em `client/src/features/transactions/components/TransactionDetailDrawer.tsx`, implementar “É transferência minha”, comparação e escolha de contrapartes, confirmação/rejeição de sugestão de fatura e escolha unilateral explícita. Tratar falha de leitura, conflito, foco e reconsulta com `client/src/lib/invalidation.ts`.
- [X] T026 [US2] Atualizar `client/src/features/dashboard/components/DashboardAttention.tsx`, `client/src/features/dashboard/pages/DashboardPage.tsx` e `client/src/app/router.tsx` para card N > 0, destino com recorte correto e redirecionamento replace de /reconciliation. Verificar menu da F11 e histórico do navegador.

## Fase 5 · US3 · Reconhecer contas fixas (P2)

**Entrega independente.** Importar uma fixa de valor conhecido e uma estimada. A primeira sai do previsto e permite desfazer. A segunda continua disponível para revisão.

- [X] T027 [P] [US3] Ampliar `integration/RecurringImportIT.java`, `RecurringMatchConcurrencyIT.java` e `RecurringRealizedIT.java` com FIXED, VARIABLE estimada/em aberto, ±3 dias, dois sentidos de empate, proteção entre titulares, revisão material, veto após desfazer e realizado idêntico.
- [X] T028 [P] [US3] Verificar em `api/RecurringDecisionContractIT.java` e `client/src/features/recurring/__tests__/MatchReview.test.tsx` que AUTO só pode vir do servidor, decisão exige revisão válida, a agenda expõe origem e a revisão manual continua disponível.
- [X] T029 [US3] Em `recurring/domain/MatchOrigin.java`, `recurring/application/RecurringMatchService.java` e `RecurringCandidateQuery.java`, receber o sinal da importação, aplicar flag e processar FIXED elegível, valor exato, mesma conta/moeda/sentido na janela da ocorrência. Exigir unicidade bilateral em lote sob bloqueio F07, preservar índices ativos, validação do fato e histórico com ator SYSTEM. Impedir AUTO como modo de entrada pública.
- [X] T030 [US3] Em `recurring/application/RecurringOccurrenceDecisionService.java`, `RecurringMatchRevalidation.java` e `recurring/infrastructure/persistence/RecurringStore.java`, respeitar veto IGNORED ou UNDONE de AUTO nas tentativas futuras e registrar invalidação técnica separadamente. Restaurar previsto segundo data e vincular o desfazer à versão e à chave de intenção.
- [X] T031 [US3] Expor origem, ID, versão e opções de revisão em `recurring/application/RecurringProjection.java` e `RecurringViews.java`. Fornecer pelo adaptador em `recurring/application/` os lançamentos com revisão recorrente à porta da US2, agregando motivos por ID. Conservar busca da agenda para ocorrências sem lançamento.
- [X] T032 [US3] Integrar `client/src/features/recurring/components/OccurrenceRow.tsx`, `OccurrenceActions.tsx`, `MatchReview.tsx` e `client/src/features/transactions/components/TransactionDetailDrawer.tsx`: legenda da despesa/receita, desfazer, revisão humana simples e atualização de agenda e lista. Usar comandos F07 com versão, prévia e idempotência.
- [X] T033 [US3] Verificar em `client/e2e/recurring-agenda.spec.ts` o ciclo importação → associação → desfazer → nova importação, a revisão de estimadas/abertas e o acesso pelo lançamento ambíguo.

## Fase 6 · Validação transversal e documentação

- [X] T034 [P] Cobrir exportação, expurgo, exclusão do titular e integridade dos campos cifrados em `privacy/application/ExportDatasetCatalog.java`, `recurring/application/RecurringPrivacyListener.java` e `integration/RecurringPrivacyIT.java`, incluindo rejeições, origem e alvo fatura. Verificar que a auditoria e os recibos preservam os limites de privacidade.
- [X] T035 [P] Conferir em `integration/QueryBudgetIT.java` e `client/e2e/financial-regression.spec.ts` a carga por lote e as invariantes de Transações, Orçamento, Início e faturas após confirmação, invalidação e desfazer. Cobrir F08 paginada, recorte de conta pagadora e fatura já paga.
- [X] T036 [P] Em `client/e2e/a11y-app.spec.ts`, validar teclado, foco, máscara, estados de erro/vazio/carregamento e axe nos quatro tamanhos e dois temas. Registrar passos, capturas sintéticas e comparação com a baseline em `specs/017-transferencia-na-transacao/evidence/depois.md`.
- [X] T037 Atualizar `docs/features.md`, `docs/screens.md`, `docs/operations.md` e a decisão de arquitetura em `docs/adr/` sobre critério exato, veto, suspensão e compatibilidade com ADR-0014. Documentar migração, backup e recuperação conforme o runbook do repositório.
- [X] T038 Executar `specs/017-transferencia-na-transacao/quickstart.md`, gates do servidor/cliente e hooks locais aplicáveis. Comparar KF-001 a KF-003, revisar fronteiras em `architecture/ModuleBoundaryTest.java`, aplicar `docs/review-checklist.md` e guardar resultados reais em `specs/017-transferencia-na-transacao/evidence/`.

## Dependências, paralelismo e entrega

Preparação → fundações → US1 (MVP) → US2 → integração da US3 → validação final. T004 sucede ao teste T003. T005 depende da migração. A decisão T012 reúne as políticas bancárias T010 e T011. As tarefas de cada história começam pelos testes que caracterizam seu resultado.

- **US1** — T007, T008 e T009 podem avançar juntas. O marco do MVP inclui T016 e a prova financeira do quickstart.
- **US2** — T017, T018 e T019 usam suítes distintas. Lista e drawer compartilham contrato e só se integram depois das leituras e comandos do servidor.
- **US3** — T027 e T028 podem correr em paralelo. O núcleo da agenda pode avançar depois das fundações e do sinal bancário de T013. T031 e T032 integram a porta e o drawer da US2 antes do teste de jornada.
- **Fechamento** — T034 a T036 podem rodar em paralelo após as três jornadas. T038 depende dos resultados e da documentação.

US1 é o primeiro incremento utilizável. US2 elimina a navegação pela página de reconciliação. US3 completa a simplificação da agenda.
