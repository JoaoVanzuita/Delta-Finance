# Tarefas — Metas simples

**F20 · 022-metas-simples** · [Especificação](spec.md) · [Plano](plan.md) · [Modelo](data-model.md) · [Contrato](contracts/api.md) · [Validação](quickstart.md)

Os caminhos partem da raiz do repositório. Cada história começa com testes que reproduzem a diferença entre o comportamento atual e o especificado. Marcar as tarefas após execução e verificação.

## Fase 1 — Contrato e linha de base

- [X] T001 [P] Registrar os passos e conceitos visíveis para criar uma meta, ver o guardado e consultar o histórico atuais em `specs/022-metas-simples/evidence/baseline.md`.
- [X] T002 Incorporar entradas discriminadas, respostas, rota mensal, aviso e respostas de erro de `specs/022-metas-simples/contracts/api.md` em `specs/001-finance/contracts/openapi.yaml`.
- [X] T003 Gerar `client/src/lib/api/schema.d.ts` e conferir o contrato com os consumidores atuais em `client/src/lib/api/domains/goals.ts` e `client/src/lib/api/finance.ts`.
- [X] T004 [P] Registrar as decisões de exclusividade, histórico e conversão em `docs/adr/0023-metas-simples.md`, conferindo a sequência no merge.

## Fase 2 — Fundação comum

- [X] T005 Escrever em `server/src/test/java/com/deltafinance/integration/MigrationIT.java` os testes de expansão em banco vazio e com metas antigas, unicidade por titular e combinações de campos.
- [X] T006 Expandir `financial_goal` em `server/src/main/resources/db/migration/V039__goals_single_source.sql` com campos de fonte, vigência, congelamento e aviso, validade de cada variante e índice único parcial. Compatibilizar tipo/regra antigos e manter tabelas filhas.
- [X] T007 Evoluir `server/src/main/java/com/deltafinance/goals/domain/FinancialGoal.java` e `FinancialGoalRepository.java` no mesmo diretório para variantes, estados e consultas por titular. Usar o contexto AEAD próprio em gravação e leitura dos dois novos montantes.
- [X] T008 Isolar a avaliação antiga necessária à conversão em `server/src/main/java/com/deltafinance/goals/application/LegacyGoalProgressEvaluator.java`, com verificações estritas de valores necessários e testes de paridade em `server/src/test/java/com/deltafinance/unit/goals/GoalProgressServiceTest.java`. Preservar estados congelados, ordem das reservas e excessos.

## Fase 3 — US1 · Criar e atualizar uma meta (P1, MVP)

**Entrega verificável:** em base nova, criar conta como fonte, posição como fonte e quantia manual. Atualizar cada uma, pausar, reativar e excluir. Conferir valores, exclusividade e ausência de efeitos no extrato.

- [X] T009 [P] [US1] Cobrir cálculo de guardado, excesso, negativo, zero, falta de saldo, moeda, desatualização e limite do percentual em `server/src/test/java/com/deltafinance/unit/goals/GoalProgressServiceTest.java`.
- [X] T010 [P] [US1] Cobrir CRUD, mesmo recurso versus recurso alheio, gravação concorrente, troca com rollback, ciclo de estados e invariantes de transações/saldos em `server/src/test/java/com/deltafinance/integration/GoalsIT.java`.
- [X] T011 [P] [US1] Reescrever os cenários de cadastro, edição, pausa e máscara com as três origens em `client/src/features/goals/__tests__/GoalProgress.test.tsx`.
- [X] T012 [US1] Substituir a soma das alocações pela resolução da fonte de saldo/posição e cálculo do guardado, restante e percentual em `server/src/main/java/com/deltafinance/goals/application/GoalProgressService.java`. Ler fontes do titular em lote na listagem.
- [X] T013 [US1] Adaptar `server/src/main/java/com/deltafinance/goals/application/GoalService.java` e `GoalView.java` no mesmo pacote para fonte única, estados e congelamento cifrado. Retirar escrita de snapshot no GET e checagem de capacidade. Tratar conflito de unicidade e preservar auditoria sanitizada.
- [X] T014 [US1] Atualizar CRUD/status, validação das variantes e respostas no pacote `server/src/main/java/com/deltafinance/goals/api/`, especialmente `GoalRequest.java` e `GoalController.java`. Rejeitar entradas antigas e aplicar isolamento inclusive ao ID da fonte.
- [X] T015 [US1] Atualizar métodos e reexportações em `client/src/lib/api/domains/goals.ts` e `client/src/lib/api/finance.ts` e as invalidações de meta após alteração da fonte em `client/src/lib/invalidation.ts`.
- [X] T016 [US1] Reduzir `client/src/features/goals/components/GoalForm.tsx` aos quatro campos lógicos, com seleção de fonte BRL elegível, edição do montante manual, validação e retorno acessível de conflito.
- [X] T017 [US1] Atualizar os cartões de `client/src/features/goals/pages/GoalsPage.tsx` e as ações de `client/src/features/goals/components/GoalDetailDrawer.tsx`. Preservar URL, mês, confirmação de exclusão, foco, máscara e leitura de dados atualizados após mutações.

## Fase 4 — US3 · Preservar as metas existentes (P1 para publicação)

**Entrega verificável:** converter uma base populada, conferir cada meta por ID e abrir duas vezes uma meta convertida para manual. A segunda sessão deve respeitar a confirmação feita na primeira.

- [X] T018 [P] [US3] Criar matriz de upgrade, interrupção, chaves inválidas e reexecução em `server/src/test/java/com/deltafinance/integration/GoalMigrationIT.java`. Cobrir todos os legados de US3, inclusive colisões, ausência de alocações, valores fixos acima do alvo e pausa anterior.
- [X] T019 [P] [US3] Cobrir exportação de novos e antigos campos, exclusão de ambos os formatos, rotação e isolamento em `server/src/test/java/com/deltafinance/integration/ExportIT.java`, `AccountLifecycleIT.java` e `KeyRotationIT.java` no mesmo diretório.
- [X] T020 [US3] Implementar conversor de manutenção em `server/src/main/java/com/deltafinance/goals/application/GoalMigrationService.java`. Resolver elegibilidade e desempates, congelar valores da visão antiga, recifrar e confirmar atomicamente por titular. Preservar valores/avisos em reexecuções.
- [X] T021 [US3] Integrar o corte ao procedimento de atualização em `docs/runbooks/update-rollback.md` e ao acionamento em `server/src/main/java/com/deltafinance/goals/application/GoalMigrationRunner.java`. Manter escritores interrompidos, validar contagens, restrição final, restauração e liberação da instância só após conversão completa.
- [X] T022 [US3] Expor motivo pendente e confirmação idempotente em `server/src/main/java/com/deltafinance/goals/api/GoalController.java` e `server/src/main/java/com/deltafinance/goals/application/GoalService.java`. Cobrir CSRF, 404, repetição e independência de CHANGED em `server/src/test/java/com/deltafinance/integration/GoalsIT.java`.
- [X] T023 [US3] Mostrar o aviso contextual e a ação “Entendi” em `client/src/features/goals/components/GoalDetailDrawer.tsx`, com confirmação pelo método correspondente em `client/src/lib/api/domains/goals.ts`. Cobrir reabertura e falha de confirmação em `client/src/features/goals/__tests__/GoalProgress.test.tsx`.
- [X] T024 [US3] Incluir os dados novos no catálogo `server/src/main/java/com/deltafinance/privacy/application/ExportDatasetCatalog.java` e em `server/src/main/java/com/deltafinance/shared/crypto/KeyRotationJob.java`. Verificar cobertura de exclusão em `server/src/main/java/com/deltafinance/privacy/application/AccountDeletionService.java`. Preservar o suporte aos dois conjuntos legados enquanto existirem.
- [X] T025 [US3] Documentar backup, amostra restaurada e conferência dos conjuntos legados exportados em `docs/runbooks/backup.md`, `docs/runbooks/restore.md` e `docs/runbooks/update-rollback.md`. Registrar a condição para a futura remoção das tabelas.

## Fase 5 — US2 · Ver quanto falta por mês e acompanhar a evolução (P2)

**Entrega verificável:** com R$ 1.000 restantes em três meses, conferir R$ 333,34 por mês. Ver valores datados, lacuna entre meses, troca de vínculo e estado explicativo para origem manual.

- [X] T026 [P] [US2] Cobrir mês inclusivo, arredondamento, mês único, data inexistente/vencida, meta atingida, pausada e sem valor em `server/src/test/java/com/deltafinance/unit/goals/GoalProgressServiceTest.java`.
- [X] T027 [P] [US2] Testar várias capturas no mesmo mês, mês ausente, zero conhecido, inclusão/moeda, vigência, pausa, reativação e isolamento da série em `server/src/test/java/com/deltafinance/integration/GoalsIT.java`.
- [X] T028 [US2] Expor leitura mensal em lote por titular, vigência e ID da origem em `server/src/main/java/com/deltafinance/wealth/application/WealthSnapshotService.java`, aproveitando os repositórios de snapshots e seus itens. Preservar data, qualidade e lacunas.
- [X] T029 [US2] Implementar parcela mensal em `server/src/main/java/com/deltafinance/goals/application/GoalProgressService.java` e projeção mensal autorizada em `GoalService.java` no mesmo diretório. Substituir a resposta diária de `server/src/main/java/com/deltafinance/goals/api/GoalController.java`.
- [X] T030 [US2] Trocar a consulta por cursor em `client/src/lib/api/domains/goals.ts` e `client/src/lib/query-keys.ts`; apresentar parcela, data, tabela mensal, vazio manual e qualidade em `client/src/features/goals/components/GoalDetailDrawer.tsx`. Cobrir ocultação de valores também para leitor de tela.
- [X] T031 [US2] Validar resultados e estados no detalhe por teclado e com axe em `client/src/features/goals/__tests__/GoalProgress.test.tsx`, incluindo mudança de fonte sem exibir a série anterior.

## Fase 6 — Verificação e documentação

- [X] T032 [P] Adaptar `client/e2e/goals.spec.ts` ao fluxo novo e registrar evidências em `specs/022-metas-simples/evidence/` para as quatro larguras, dois temas, máscara, acessibilidade e navegação por Planejamento.
- [X] T033 [P] Atualizar `docs/features.md` e `docs/screens.md` com as três fontes, prazo, histórico e aviso. Conferir ADR e limitações de cobertura.
- [X] T034 Executar `specs/022-metas-simples/quickstart.md` e registrar gates em `specs/022-metas-simples/evidence/verification.md`, incluindo GoalMigrationIT, suíte backend, ArchUnit, cliente, OpenAPI, Playwright e checklist de revisão. Comparar consultas, totais e passos antes/depois.

## Dependências e entregas incrementais

T002 precede T003. T005 orienta T006 e T007. T008 preserva a referência do legado antes da substituição em T012. A fundação libera as histórias. US1 é o MVP demonstrável em uma base nova. US3 pode testar a conversão contra a fundação e exige o detalhe da US1 para concluir o aviso. US2 pode testar cálculos e snapshots isoladamente e integra seu resultado ao detalhe da US1. Publicar o novo contrato e o cliente juntos após US1, US3, US2 e a verificação final.

| História | Exemplo de trabalho paralelo após a fundação | Integração |
| --- | --- | --- |
| US1 | T009, T010 e T011 têm arquivos de teste distintos. | Integrar T012–T017 por contrato antes de exercitar o CRUD completo. |
| US3 | T018 e T019 testam o conversor e o ciclo de privacidade em arquivos distintos. | T020–T021 dependem da leitura estrita do legado; T022 precede a confirmação no cliente. |
| US2 | T026 e T027 validam aritmética e série separadamente. | T028 alimenta T029. T030–T031 usam a resposta mensal e o detalhe da US1. |

Serializar alterações compartilhadas em GoalService, GoalController, GoalDetailDrawer e nas suítes comuns. As tarefas de retirada física do legado pertencem à migração posterior.
