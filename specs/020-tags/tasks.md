# Tarefas — Tags

**F16 · 020-tags** · [Especificação](spec.md) · [Plano](plan.md) · [Modelo de dados](data-model.md) · [Contrato](contracts/api.md) · [Validação](quickstart.md)

Os caminhos iniciados por `categories/`, `transactions/`, `reporting/`, `privacy/` e `shared/` partem de `server/src/main/java/com/deltafinance/`. Os caminhos iniciados por `integration/` partem de `server/src/test/java/com/deltafinance/`. Os demais partem da raiz do repositório. As marcações [P] identificam trabalho em arquivos distintos após os pré-requisitos indicados.

## Fase 1 — Preparação e contrato

- [X] T001 [P] Medir o fluxo atual para identificar compras de café entre categorias e registrar as limitações, passos, destinos, conceitos técnicos visíveis e valores de referência em `specs/020-tags/evidence/antes.md`.
- [X] T002 Incorporar o delta de `specs/020-tags/contracts/api.md` a `specs/001-finance/contracts/openapi.yaml`, com schemas, status, CSRF, idempotência, enums de lote, filtros, respostas e ProblemDetail. Gerar `client/src/lib/api/schema.d.ts` e validar compatibilidade dos consumidores atuais.

## Fase 2 — Fundação de dados e privacidade

- [X] T003 [P] Cobrir em `integration/MigrationIT.java` banco vazio e upgrade de V036 com transações e lotes legados. Exercitar unicidade das duas chaves de catálogo, PK de vínculo, FKs por titular com cascata, índice de filtro e constraints dos modos antigos/novos.
- [X] T004 Criar `server/src/main/resources/db/migration/V037__tags.sql` após conferir o próximo número livre. Implementar as restrições de `specs/020-tags/data-model.md` para tag, transaction_tag, alvo de lote e presença anterior por item. Ativas e arquivadas compartilham a unicidade de nome; populações existentes iniciam sem vínculos.
- [X] T005 Implementar o catálogo base em `categories/tags/application/TagService.java` e sua persistência em `categories/tags/domain/Tag.java`. Gerar UUID antes de cifrar, usar AAD por registro, HMAC com domínio e titular, normalização NFC e nome de 1–60 caracteres. Cor em #RRGGBB e padrão #64748B. Tratar colisão concorrente na restrição de unicidade. Usar leitura por titular e o leitor criptográfico do projeto.
- [X] T006 [P] Adicionar datasets de tags e vínculos em `privacy/application/ExportDatasetCatalog.java`, e limpeza explícita por titular em `privacy/application/AccountDeletionService.java`. Cobrir ativas/arquivadas, exportação relacional em CSV/JSONL, cascatas e tombstone em `integration/ExportIT.java` e `integration/AccountLifecycleIT.java`.
- [X] T007 [P] Incluir `tag.name` com AAD individual e sem updated_at em `shared/crypto/KeyRotationJob.java`. Preparar o recálculo idempotente de name_hmac em manutenção e documentar em `docs/runbooks/key-rotation.md` bloqueio de escritas de nome, troca coordenada da versão, verificação de completude e recuperação de falha. Testar rotação AES e HMAC, leitura de arquivadas e rejeição de duplicata após reindexar em `integration/KeyRotationIT.java`.

## Fase 3 — US1 · marcar e consultar o total (P1, MVP)

**Objetivo** — Criar “café” inline e consultar o total entre categorias. **Teste independente** — Com compras elegíveis de R$ 12 e R$ 18 marcadas, verificar R$ 30 no mês e R$ 9 na barra anterior. Remover uma associação e conferir R$ 12, preservando os totais gerais.

- [X] T008 [P] [US1] Criar `integration/TagIT.java` para criação e listagem, unicidade sob concorrência, nome/cor inválidos, múltiplos titulares, PUT integral, lista vazia, duplicata de ID, rejeição atômica de ID alheio, dois PUTs concorrentes e reimportação repetida.
- [X] T009 [P] [US1] Cobrir em `integration/TransactionSummaryIT.java` e `integration/TransactionSearchIT.java` total e relatório do recorte, seleção com e sem termo antes do teto/paginação, barras dos 12 meses, múltiplas tags, renda, crédito marcado e desmarcado, parcela, F15, moeda e transferência. Testar revisão de composição e filtro alheio/inexistente.
- [X] T010 [US1] Expor GET/POST do catálogo em `categories/tags/api/TagController.java` e GETs com escopo por sessão via `categories/tags/application/TagService.java`. Prever includeArchived, nomes normalizados concorrentes e resposta para criação inline conflitante.
- [X] T011 [US1] Implementar o PUT da coleção em `transactions/api/TransactionTagController.java` e `transactions/application/TransactionTagService.java`. Resolver titular e transação, validar todos os IDs, serializar acesso, calcular o delta e incrementar a versão apenas com mudança efetiva. Reaproveitar a operação de vínculo nas mutações de lote futuras. Preservar transação financeira, categoria e eventos de fatura.
- [X] T012 [US1] Incluir chips em `transactions/application/TransactionView.java` e `transactions/application/TransactionViewAssembler.java`. Carregar associações em conjunto por titular para lista/detalhe, preservar representações antigas e evitar decifrar nomes de tags para toda a projeção analítica.
- [X] T013 [US1] Propagar tagId por `transactions/api/TransactionController.java`, `transactions/application/SearchCriteria.java`, `transactions/application/TransactionQueryService.java`, `transactions/domain/TransactionRepository.java` e `transactions/application/TransactionSearchQueryService.java`. Aplicar o mesmo predicado de existência a listagem simples, índice cego, contagens, faixas, toConfirm, F15 e cursores antes de recortar a página.
- [X] T014 [US1] Levar tagId de `reporting/api/TransactionSummaryController.java` a `reporting/application/TransactionSummaryService.java` e à montagem em `reporting/application/ReportEntryAssembler.java`. Selecionar pela origem antes do teto e rateio, preservando a informação contextual dos abatimentos e pagamentos. Cobrir receitas diretas, exclusões, parcelas por vencimento e a série inteira sem duplicar origens.
- [X] T015 [US1] Propagar tagId somente na rota de relatório em `reporting/api/DashboardController.java`, `reporting/application/ReportQuery.java` e `reporting/application/DrillDownService.java`. Preservar tag na resolução e na cópia sem categoria, aplicar o mesmo recorte em entradas e CONTRIBUTIONS e vincular o cursor assinado ao filtro e à revisão compatível da F08.
- [X] T016 [P] [US1] Integrar os tipos gerados e os filtros em `client/src/lib/api/domains/tags.ts`, `client/src/lib/api/domains/transactions.ts` e `client/src/features/dashboard/api.ts`. Incluir catálogo e tagId nas chaves corretas e invalidação de catálogo, lista, detalhe, resumo e relatório em `client/src/lib/query-keys.ts` e `client/src/lib/invalidation.ts`.
- [X] T017 [US1] Mostrar chips e disponibilizar o seletor com múltiplas tags, criação inline, gravação integral e recuperação de falha em `client/src/features/transactions/components/TransactionRow.tsx` e `client/src/features/transactions/components/TransactionDetailDrawer.tsx`. Preservar tags previamente escolhidas e tratar colisão de nome por recarga do catálogo.
- [X] T018 [US1] Colocar filtro visível junto de Categoria em `client/src/features/transactions/pages/TransactionsPage.tsx`. Preservar tag em URL, troca de mês e busca usando `client/src/features/transactions/filters.ts`. Habilitar a série só com tag em `client/src/features/transactions/components/TransactionTotalsBar.tsx` e `client/src/features/transactions/components/TransactionMonthBars.tsx`, inclusive mês sem gasto atual, e distinguir ausência de dados, erro e cobertura parcial.
- [X] T019 [US1] Testar chips, filtro, barras e máscara em `client/src/features/transactions/__tests__/TransactionRow.test.tsx`, `client/src/features/transactions/__tests__/filters.test.ts` e `client/src/features/transactions/__tests__/TransactionTotalsBar.test.tsx`. Executar o cenário do café de ponta a ponta em `client/e2e/transactions-totals.spec.ts`.

## Fase 4 — US2 · gestão do catálogo (P2)

**Objetivo** — Gerenciar tags e seu histórico em Configurações → Categorias. **Teste independente** — Em duas transações que compartilham uma tag, renomear, mudar a cor, arquivar, reativar e excluir. Conferir vínculos, saldo e disponibilidade do nome.

- [X] T020 [P] [US2] Ampliar `integration/TagIT.java` com colisão de renomeação, atualização concorrente com associação, preservação do nome reservado ao arquivar, permissão para manter/remover vínculo arquivado, reativação e exclusão que libera o nome e remove apenas os vínculos dessa tag.
- [X] T021 [P] [US2] Cobrir o ciclo da gestão e feedback em `client/src/features/categories/__tests__/CategoriesPage.test.tsx`. Incluir confirmações, rótulo legível com a cor escolhida, conflito de nome e tag arquivada identificável.
- [X] T022 [US2] Implementar PATCH/DELETE do catálogo em `categories/tags/api/TagController.java` e `categories/tags/application/TagService.java` sob bloqueio compatível com a atribuição. Tratar 404, colisão, reativação, cascata e auditoria sem nome em claro. Conferir que reimportação, categorias e regras preservam sua semântica.
- [X] T023 [US2] Integrar gestão de ativas/arquivadas e confirmação de exclusão em `client/src/features/categories/pages/CategoriesPage.tsx` na área já montada por `client/src/features/settings/pages/SettingsPage.tsx`. Atualizar leitores abertos e oferecer limpar o filtro de tag indisponível em `client/src/features/transactions/pages/TransactionsPage.tsx`.
- [X] T024 [US2] Validar em `client/e2e/categorization.spec.ts` que edição chega aos chips, filtro arquivado preserva história, exclusão remove associações e dois titulares podem usar o mesmo nome. Conferir também os fluxos de gestão de categorias preexistentes.

## Fase 5 — US3 · marcar e desmarcar em lote (P3)

**Objetivo** — Aplicar uma tag a vários resultados e desfazer com segurança. **Teste independente** — Filtrar por “café”, adicionar “trabalho” com uma exceção, editar um item e desfazer. Conferir o resultado de cada vínculo, inclusive os que já estavam no estado pedido.

- [X] T025 [P] [US3] Cobrir ADD_TAG e REMOVE_TAG em `integration/CategorizationBatchIT.java` com seleção por IDs, todos os resultados e exceções, filtro igual/diferente do alvo, tag inexistente/alheia, prévia expirada, tag arquivada ou excluída entre etapas, no-op, retry parcial e undo concorrente inclusive remover e adicionar novamente. Exercitar os cinco modos legados.
- [X] T026 [P] [US3] Cobrir em `client/src/features/transactions/__tests__/BatchToolbar.test.tsx` e `client/src/features/transactions/__tests__/BatchPreviewDialog.test.tsx` as duas ações, seleção da tag-alvo, congelamento do filtro ativo, aviso de itens já no estado e undo parcial.
- [X] T027 [US3] Acrescentar os dois modos em `transactions/domain/BatchMode.java`, `transactions/domain/CategorizationBatch.java` e `transactions/domain/CategorizationBatchItem.java`. Expor targetTagId e previousTagPresent nas variantes de `transactions/api/CategoryBatchPreviewRequest.java` e `transactions/api/CategoryBatchView.java`. Manter leitura dos registros anteriores.
- [X] T028 [US3] Em `transactions/application/CategoryBatchService.java` validar alvo e seleção por titular, congelar os resultados e registrar presença/versão antes da aplicação. Propagar tagId também aos modos legados de todos os resultados e preservar todos os filtros e exceções. Usar a disciplina de escrita de `transactions/application/TransactionTagService.java` em apply/undo, verificando versão, revalidando o alvo e explicando no-ops e conflitos sem recriar tags.
- [X] T029 [US3] Integrar os dois modos em `client/src/lib/api/domains/categorization.ts`, `client/src/features/transactions/components/BatchToolbar.tsx` e `client/src/features/transactions/components/BatchPreviewDialog.tsx`. Enviar o filtro completo independentemente do alvo, apresentar prévia, aplicação, falha parcial e desfazer, e atualizar o recorte após cada operação.
- [X] T030 [US3] Validar em `client/e2e/categorization.spec.ts` seleção entre páginas, remoção da própria tag usada como filtro e recuperação pelo undo, incluindo os totais após cada ação.

## Fase 6 — Verificação transversal e documentação

- [X] T031 [P] Medir custo do carregamento de chips e da F08 em `integration/QueryBudgetIT.java`. Cobrir recorte pequeno por tag em histórico grande e projeção com parcelas. Verificar plano do índice e ausência de nova consulta por lançamento.
- [X] T032 [P] Executar cenários com teclado, leitor de tela e axe em `client/e2e/a11y-app.spec.ts`, temas claro/escuro, valores mascarados e 320/375/768/1280 px. Registrar capturas sintéticas, métricas antes/depois e estados de erro/vazio em `specs/020-tags/evidence/depois.md`.
- [X] T033 [P] Atualizar `docs/features.md` e `docs/screens.md` com marcação de lançamento integral, filtros e gestão. Registrar em `docs/adr/0021-tags-em-transacoes.md` as regras de origem, unicidade protegida e ciclo de vida, reconferindo o número no merge.
- [X] T034 Executar os gates de `specs/020-tags/quickstart.md`, hooks de pre-commit/pre-push e `docs/review-checklist.md`. Registrar em `specs/020-tags/evidence/verificacao.md` resultados de contrato/tipos, Flyway, isolamento, finanças, privacidade, acessibilidade e comparação com falhas conhecidas.

## Dependências, paralelismo e estratégia de entrega

Contrato e baseline → fundação → US1 (MVP) → US2 e US3 → verificação final. Na fundação, T006 e T007 podem avançar em paralelo após a migração de T004. A US3 requer a escrita e a seleção por tag da US1; seus testes com alvo arquivado ou excluído dependem também de T022. Cada história termina com uma verificação pelo seu fluxo normal.

| História | Trabalho paralelo possível |
| --- | --- |
| US1 | T008 e T009 fixam os casos de persistência e análise em suítes distintas. T016 pode avançar com o contrato gerado durante o trabalho de backend. |
| US2 | T020 e T021 cobrem contrato de domínio e experiência de gestão em arquivos distintos. |
| US3 | T025 e T026 cobrem lote no servidor e na interface. T029 pode avançar com respostas de contrato enquanto T028 integra o serviço. |

**Rastreabilidade.** US1 verifica FR-001 a FR-004 e a independência financeira de FR-007. US2 verifica FR-005 e as regras de nome da FR-001. US3 verifica FR-006. Fundação, testes de cada história e fechamento verificam FR-008 a FR-010.
