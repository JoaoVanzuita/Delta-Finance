---
description: "Task list for F04 — Transações, busca global e categorização rápida"
---

# Tasks: Transações, busca global e categorização rápida

**Input**: Design documents from `/specs/006-transactions-search-categorization/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`

**Baseline**: snapshot de 2026-11-22 (`a6eef76310483596b8be504a909191811ec31b50`), delta de F01–F03
conferido no HEAD `104fb2f7161160fc4fd2cc1b8de9e05109325545` (2026-11-24). O contrato corrente tem
65 paths/88 operações e as migrations vão até `V021`. Nenhuma evidência histórica é reescrita.

**Tests**: obrigatórios nesta feature. Os testes aparecem na história que introduz o comportamento,
não apenas no final.

**Organization**: tarefas agrupadas por história de usuário para permitir implementação e teste
independentes, na ordem de prioridade da `spec.md`.

## Format: `[ID] [P?] [Story?] [Layer?] Descrição`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de tarefa incompleta)
- **[Story]**: `US1`–`US5`, conforme `spec.md`; ausente em Setup, Foundational e Polish
- **[Layer]**: `[BE]`, `[FE]`, `[DB]`, `[UX]`, `[QA]`, `[DOC]` apenas como apoio de leitura
- Todo task inclui caminho de arquivo confirmado no repositório atual ou previsto no `plan.md`
- **Rastreabilidade**: cada task de história herda o requisito/AC do bloco `Cobre` da sua fase e da
  faixa correspondente em `Cobertura de Requisitos`; as tasks de maior risco repetem o ID no próprio
  texto e declaram a conclusão observável.

## Path Conventions

- Backend: `server/src/main/java/com/deltafinance/`, testes em `server/src/test/java/com/deltafinance/`
- Migrations: `server/src/main/resources/db/migration/`
- Frontend: `client/src/`, testes em `client/src/**/__tests__/`, E2E em `client/e2e/`
- Contrato: `specs/001-finance/contracts/openapi.yaml`; tipos gerados em `client/src/lib/api/schema.d.ts`
- Documentação: `docs/` e `specs/006-transactions-search-categorization/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: registrar o delta datado e as decisões que bloqueiam persistência/backfill.

- [x] T001 [DOC] Registrar em `specs/006-transactions-search-categorization/baseline-delta.md` o delta datado do HEAD `104fb2f` contra o snapshot `a6eef76`: migrations até `V021`, OpenAPI com 65 paths/88 operações, busca local em `client/src/features/transactions/pages/TransactionsPage.tsx`, teste `Transactions.test.tsx:165`, ausência de `q`, `category_source`, regras, lotes, `CategoryNatureGuard` e `GET /transactions/{id}`. Citar `G8`, `G9`, `INV-005`, `INV-010`, `INV-022`, `INV-031` e `evidence/reuse-validation.md` §4. Conclusão: documento curto com commit/data/evidência, sem reescrever a baseline.

- [x] T002 [P] [DOC] Criar `docs/adr/0010-transaction-search-blind-index.md` com o desenho do índice cego e threat model exigidos por FR-077–FR-082 e `RISK-F04-01`: HMAC-SHA-256 por usuário/contexto/versão, tokens `EXACT`/`PREFIX`, versão de chave no `KeyRing`, vazamento residual de igualdade/frequência aceito, limites de consulta, backfill/rotação/restore e alternativas rejeitadas (texto puro, trigram, serviço externo, zero knowledge). Status `Accepted` é pré-condição para T012/T025. Depende de T001. Conclusão: ADR aprovado e `docs/security.md` sem promessa de conhecimento zero.

- [x] T003 [P] [DOC] Criar `docs/adr/0011-categorization-precedence-and-batches.md` com a precedência `USER_OVERRIDE > USER_RULE > PROVIDER > DEFAULT_TAXONOMY`, legado `null` sem origem inventada, versionamento de regra, estados de lote, preview/stale/undo e alternativas rejeitadas, conforme FR-051–FR-063 e FR-115. Status `Accepted` é pré-condição para T006. Depende de T001. Conclusão: ADR aprovado e compatível com `INV-FIN-007`/`INV-FIN-008`.

**Checkpoint**: evidência e decisões registradas; nenhuma migration ou código de produto criado.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: contratos compartilhados, configuração e schema aditivo que todas as histórias usam.

**⚠️ CRITICAL**: nenhuma história começa antes desta fase.

- [x] T004 [P] [BE] Criar `server/src/main/java/com/deltafinance/transactions/config/SearchProperties.java` e `SearchConfig.java` com `@ConfigurationProperties(prefix = "delta.search")` e defaults em `server/src/main/resources/application.yml`: `query-enabled`, `backfill-enabled`, `batch-size=500`, `lease=5m`, `max-batches-per-tick=4`, `max-amount-scan=20000`, `max-terms=5`, `max-term-length=64`, `min-term-length=2`, `max-prefix-length=20`, `max-index-versions=3`, `query-timeout=5s`, `rate-limit=30/min`. Depende de T002. Conclusão: aplicação sobe com defaults e sem segredo no arquivo.

- [x] T005 [BE] Criar `server/src/main/java/com/deltafinance/transactions/config/CategorizationProperties.java` e `CategorizationConfig.java` com `delta.categorization.enabled`, `max-active-rules=200`, `batch-max-candidates=10000`, `preview-ttl=30m` e `undo-window=24h`; adicionar defaults em `application.yml`. Depende de T003 e T004 (mesmo arquivo de configuração). Conclusão: propriedades bindáveis e flags de rollback documentadas.

- [x] T006 [DB] Confirmar o HEAD Flyway (nesta branch, `V021`; se houver migration nova, reservar o próximo número livre sem editar aplicadas) e criar `server/src/main/resources/db/migration/V022__categorization_rules.sql` com `categorization_rule` conforme `data-model.md` §4: colunas, `unique (user_id, id)`, FK `user_id`→`app_user(id) ON DELETE CASCADE`, FKs `(user_id, category_id)` e `(user_id, account_id)`, checks de `matcher_kind`/`transaction_type`/`priority`/`definition_version`, `deleted_at is null or active=false`, pelo menos uma condição, índices de avaliação. Schema-only: não implementar serviço/UI de P2. Não editar `V001`–`V021`. Adicionar `MigrationIT.v022...` em `server/src/test/java/com/deltafinance/integration/MigrationIT.java`. Depende de T003. Conclusão: `MigrationIT` verde em banco vazio e migrado.

- [x] T007 [DB] Criar `V023__transaction_category_provenance.sql` com `transaction.category_source` (`PROVIDER`, `DEFAULT_TAXONOMY`, `USER_RULE`, `USER_OVERRIDE` ou `null`), `category_rule_id`, `category_rule_version`, `provider_category_enc`, FK composta para `categorization_rule`, check de versão e índice `(user_id, category_source)`. Backfill somente `USER_OVERRIDE` para `source='MANUAL'` ou `edited_fields` contendo `category`; não inferir `PROVIDER`/`DEFAULT_TAXONOMY`. Adicionar teste em `MigrationIT`. Depende de T006. Conclusão: legado editado marcado; importado não editado permanece `null`.

- [x] T008 [DB] Criar `V024__categorization_batches.sql` com `categorization_batch`, `categorization_batch_item`, colunas `origin`, `old_category_id`, `new_category_id`, `category_source_before`, `category_source_after`, `category_rule_id`, `categorization_batch_id` em `transaction_correction`, e `new_value_enc` nullable. Incluir, conforme `data-model.md` §§5–6, `unique (user_id, id)` no lote, FK `user_id`→`app_user(id) ON DELETE CASCADE`, FKs compostas `(user_id, batch_id)`/`(user_id, transaction_id)`, `unique (batch_id, transaction_id)`, checks de estado/contagens e `affected_count + protected_count = candidate_count`. Adicionar teste em `MigrationIT`. Depende de T007. Conclusão: constraints e nullable validados; correções antigas preservadas.

- [x] T009 [P] [BE] Implementar `server/src/main/java/com/deltafinance/transactions/application/SearchTextNormalizer.java`: NFKC, `Locale.ROOT`, minúsculas, remoção de acentos/diacríticos, pontuação/hífen/apóstrofo/barra → espaço, espaços colapsados, tokens alfanuméricos de 2–64, prefixos de 3–20 e derivação de merchant removendo prefixos genéricos (`pix`, `ted`, `doc`, `compra`, `pagamento`, `enviado`, `recebido`, `débito`, `crédito`, `cartão`, `fatura`, `transferência`). Criar `server/src/test/java/com/deltafinance/unit/transactions/SearchTextNormalizerTest.java` com tabela de acentos/caixa/espaços/múltiplos termos/termos curtos e especiais. Depende de T002. Conclusão: mesma normalização para indexação e consulta, sem persistir texto.

- [x] T010 [P] [BE] Estender contratos compartilhados sem lógica de feature: adicionar em `server/src/main/java/com/deltafinance/shared/errors/ErrorCode.java` os códigos `SEARCH_TERM_TOO_SHORT`, `SEARCH_TERM_TOO_LONG`, `SEARCH_TOO_MANY_TERMS`, `SEARCH_TOO_BROAD`, `SEARCH_INVALID_FILTER`, `SEARCH_RATE_LIMITED`, `SEARCH_INDEX_UNAVAILABLE`, `BATCH_TOO_LARGE`, `BATCH_EXPIRED`, `BATCH_STALE`, `BATCH_ALREADY_APPLIED`, `BATCH_UNDO_EXPIRED`, `BATCH_UNDO_CONFLICT`, `CATEGORY_NATURE_CONFLICT`, `CATEGORY_INACTIVE`, `RULE_NO_CONDITION`, `RULE_INVALID_MATCHER`, `RULE_CATEGORY_INACTIVE`, `RULE_TOO_MANY`, `SEARCH_TIMEOUT` e `MATCH_INCOMPATIBLE`; adicionar em `shared/audit/AuditEventType.java` os eventos de regra/lote/reabertura; criar `transactions/domain/CategorySource.java` com os quatro valores. Depende de T001. Conclusão: enums/constantes compilam e nenhum código de erro é duplicado.

**Checkpoint**: configuração, schema e contratos compartilhados prontos. Nenhuma história pode começar antes daqui.

---

## Phase 3: User Story 1 — Encontrar qualquer movimentação do histórico (Priority: P1) 🎯 MVP

**Goal**: busca textual global no backend, filtros combináveis, contagem/cobertura e URL restaurável,
sem texto puro e sem prometer busca local.

**Independent Test**: com uma transação antiga fora das páginas carregadas, buscar um termo exclusivo,
combinar filtros e confirmar resultado, contagem, cobertura e URL restaurável; repetir com acentos,
caixa, múltiplos termos, prefixo, paginação e usuário B.

**Cobre**: FR-001–FR-021, FR-077–FR-092, FR-105, FR-106, FR-108, FR-110; SC-001–SC-005,
SC-012, SC-015, SC-016, SC-019; US1 AC1–AC7; `INV-005`, `INV-022`, `INV-031`, `INV-FIN-015`,
`INV-FIN-025`, `INV-FIN-026`, `G5`, `G6`, `G7`, `G8`, `G9`.

### Fundação da busca

- [x] T011 [P] [US1] [BE] Estender `server/src/main/java/com/deltafinance/shared/crypto/IndexHmacService.java` com `searchToken(UUID userId, int keyVersion, String normalizedToken)` usando domínio `transaction-search` e valor `userId + "\u001F" + token`, além de `availableIndexVersions()` limitado a 3. Atualizar `server/src/test/java/com/deltafinance/unit/crypto/IndexHmacServiceTest.java` para provar separação por usuário/contexto/versão e ausência de texto no resultado. Depende de T002 e T009. Conclusão: tokens de 32 bytes, determinísticos apenas sob a mesma chave/usuário.

- [x] T012 [P] [US1] [DB] Confirmar o próximo número livre após T006–T008 e criar `V025__transaction_search_index.sql` com `transaction_search_token` (`id`, `user_id`, `transaction_id`, `field_source` `EFFECTIVE|SOURCE`, `token_kind` `EXACT|PREFIX`, `token_hmac` bytea, `key_version`, `created_at`), unique `(user_id, transaction_id, field_source, token_kind, token_hmac, key_version)`, FK `user_id`→`app_user(id) ON DELETE CASCADE`, FK `(user_id, transaction_id)` para `transaction(user_id, id) ON DELETE CASCADE`, check `octet_length(token_hmac)=32`, índice de consulta e índice de manutenção; criar `transaction_search_index_state` conforme `data-model.md` §8 com PK `user_id`, FK `user_id`→`app_user(id) ON DELETE CASCADE`, status `PENDING|RUNNING|PAUSED|COMPLETED|REBUILDING|DEGRADED|FAILED`, `key_version`, checkpoint `(cursor_created_at, cursor_id)`, `processed_count >= 0`, `total_count >= 0`, `lease_owner`, `lease_until`, `last_error_code` até 64, `completed_at is null or status='COMPLETED'` e `version` optimistic lock. **Bloqueada por T002**: só iniciar após ADR-0010 aceito. Não executar backfill na migration. Adicionar `MigrationIT.v025...`. Depende de T008. Conclusão: schema aditivo, sem coluna de texto/valor e sem dados de backfill.

- [x] T013 [US1] [BE] Criar `server/src/main/java/com/deltafinance/transactions/application/TransactionSearchTokenStore.java` com JDBC em lote: `replaceForTransaction(userId, transactionId, keyVersion, tokens)`, `deleteByTransaction(userId, transactionId)` e consulta por `(user_id, key_version, token_kind, token_hmac)`. Sem entidade JPA, sem `LIKE`, sem log de token. Testar idempotência de replace/delete e isolamento por `user_id` em `server/src/test/java/com/deltafinance/integration/TransactionSearchIT.java`. Depende de T012. Conclusão: tokens exatos/prefixo persistidos e removidos sem duplicata.

- [x] T014 [US1] [BE] Criar `server/src/main/java/com/deltafinance/transactions/application/TransactionSearchIndexService.java` com `reindex(Transaction)` e `deleteByTransaction(userId, transactionId)`: indexar descrição efetiva sempre e descrição original apenas quando diferente/não vazia; gerar `EXACT` e `PREFIX`; apagar tokens da versão alvo antes de reinserir; não reindexar categoria/conta; ser idempotente. Criar `server/src/test/java/com/deltafinance/unit/transactions/TransactionSearchIndexServiceTest.java` com store/HMAC/normalizer controlados. Depende de T011, T013. Conclusão: mesma transação reindexada duas vezes não duplica tokens; exclusão remove todos.

- [x] T015 [P] [US1] [BE] Criar `server/src/main/java/com/deltafinance/transactions/application/SearchQueryParser.java` e `SearchRateLimiter.java`: validar `q` com até 5 termos, 2–64 caracteres/termo, 200 no total, na ordem comprimento por termo→quantidade de termos→total de `q`; `prefix` default `true`; `uncategorized` exclusivo de `categoryId`; moeda ISO-4217; rate limit em memória por instância, janela fixa de 60 s e 30/min/usuário, com `Retry-After`. Usar `ValidationException`/`ApiException` com os códigos de T010, sem ecoar o termo na mensagem. Testar em `server/src/test/java/com/deltafinance/unit/transactions/SearchQueryParserTest.java`, incluindo precedência de erros e `429`. Depende de T004, T009, T010. Conclusão: entradas inválidas retornam código estável, `Retry-After` correto e nenhum termo aparece em log/erro.

- [x] T016 [P] [US1] [BE] Criar `server/src/main/java/com/deltafinance/transactions/application/SearchIndexStateService.java` para garantir uma linha de `transaction_search_index_state` por usuário e mapear status para `coverage`: `COMPLETED` com contagem final conferida→`FULL` (usuário sem transações = `FULL` com `0/0`), `PENDING/RUNNING/PAUSED/DEGRADED` ou `processed_count < total_count`→`PARTIAL`, `REBUILDING`→`REBUILDING`, linha ausente e usuário com transações→`UNKNOWN`, `FAILED` sem tokens→`UNAVAILABLE`. Criar `SearchCoverage` (status, `indexedCount`, `totalCount`) contando transações, nunca tokens. Testar transições e o recálculo de `total_count` em `TransactionSearchIT`. Depende de T012. Conclusão: cobertura nunca é `FULL` com backfill incompleto ou contagem desatualizada.

- [x] T017 [US1] [BE] Criar `server/src/main/java/com/deltafinance/transactions/application/TransactionSearchQueryService.java` com consulta `EXISTS` por termo/versão sobre `transaction_search_token`, termos em AND, filtros estruturados no `transaction` (período, conta, categoria/`uncategorized`, tipo, status, origem, moeda), ordenação `posted_on DESC, id DESC`, cursor e contagem exata. Aplicar `query-timeout=5s` (statement timeout) e retornar `SEARCH_TIMEOUT` sem varredura ilimitada; reutilizar `SearchQueryParser`/`TransactionSearchIndexStateService`; não usar `LIKE` em texto claro nem carregar todo o histórico. Testar em `TransactionSearchIT` os cenários de resultado fora da página, acentos/caixa, AND, prefixo, filtros, cursor sem duplicata, `q` ausente, contagem e timeout. Depende de T014, T015, T016. Conclusão: busca retorna registro nunca carregado e `q` ausente preserva a lista atual.

- [x] T018 [US1] [BE] Integrar a faixa de valor existente ao `TransactionSearchQueryService`: decifrar `amount_effective` e varrer apenas candidatos filtrados, mantendo `hasMore`/`nextCursor`; teto `max-amount-scan` (20.000) e `SEARCH_TOO_BROAD` acima dele; combinar cobertura `FULL/PARTIAL/REBUILDING/UNKNOWN/UNAVAILABLE` na resposta; respeitar o mesmo `query-timeout` e retornar `SEARCH_TIMEOUT` em vez de continuar a varredura. Testar em `TransactionSearchIT` faixa + termo + cursor, `uncategorized`, moeda, teto e timeout. Depende de T017. Conclusão: nenhum índice em claro para valor e nenhum resultado parcial apresentado como total.

- [x] T019 [US1] [BE] Criar `server/src/main/java/com/deltafinance/transactions/application/TransactionViewAssembler.java` para carregar categorias da página em lote e remover o N+1 de `TransactionQueryService.toView`; usar no caminho normal e na busca. Estender `server/src/test/java/com/deltafinance/integration/QueryBudgetIT.java` com busca de 50 resultados sem N+1 de categoria e dentro do orçamento. Depende de T017. Conclusão: contagem de queries não cresce com o número de itens.

- [x] T020 [US1] [BE] Estender `server/src/main/java/com/deltafinance/transactions/api/TransactionPageResponse.java` com `total` e `coverage` (nullable fora de busca) e `TransactionController.list` com `q`, `prefix`, `uncategorized` e `currency`; delegar a `TransactionSearchQueryService` somente quando `q` estiver presente. Testar em `TransactionSearchIT` que `q` ausente mantém `total`/`coverage` nulos e comportamento atual. Depende de T017, T018, T019. Conclusão: contrato de busca exposto sem quebrar a lista existente.

### Ciclo de vida do índice

- [x] T021 [US1] [BE] Integrar `TransactionSearchIndexService` em `server/src/main/java/com/deltafinance/transactions/application/ManualTransactionService.java`: reindexar criação manual e ambas as pernas de transferência na mesma transação; excluir tokens na exclusão manual; não usar evento after-commit. Estender `ManualEntriesIT`/`TransactionSearchIT` para provar que a transação recém-criada aparece na busca, desaparece após exclusão e que exclusão de conta/conexão remove tokens por FK cascade. Depende de T014. Conclusão: criação/exclusão e índice atômicos, inclusive no cascade.

- [x] T022 [US1] [BE] Integrar o índice em `server/src/main/java/com/deltafinance/transactions/application/TransactionImportService.java`: reindexar criação e atualização quando descrição efetiva ou original mudar; não reindexar quando apenas categoria/valor/status mudar; manter tokens em `SOURCE_REMOVED`; reindexar de forma idempotente na restauração; falha de leitura truncada/vazia não apaga tokens. Estender `ImportIntegrityIT`/`TransactionSearchIT`. Depende de T014. Conclusão: descrição alterada reflete na busca; remoção na origem continua pesquisável e fora dos totais.

- [x] T023 [US1] [BE] Integrar o índice em `server/src/main/java/com/deltafinance/transactions/application/TransactionCorrectionService.java` somente quando a descrição efetiva mudar; mudança de categoria/data/valor/notas não reindexa. Tratar falha de indexação: a mutação falha com erro estável, o estado fica `DEGRADED`/`FAILED` e a busca não retorna vazio enganoso; testar em `TransactionCorrectionIT`/`TransactionSearchIT`. Depende de T014, T021, T022. Conclusão: descrição corrigida aparece imediatamente; categoria corrigida reflete no filtro sem reindexar.

- [x] T024 [US1] [BE] Suportar consulta multi-versão durante rotação (`key_version` ativa + anteriores até `max-index-versions`), estado `REBUILDING`, reconstrução sem janela de resultado perdido e rollback documentado. Criar `server/src/test/java/com/deltafinance/integration/SearchIndexRotationIT.java` e estender `server/src/test/java/com/deltafinance/integration/BackupRestoreIT.java` para validar versão/estado após restore e reconstruir antes de declarar `FULL`. Depende de T017, T018, T014. Conclusão: busca funciona durante transição; tokens antigos só são removidos após reindexação.

### Backfill (bloqueado até ADR + desenho do índice)

- [x] T025 [US1] [BE] **Bloqueada por T002, T012 e T014**: criar `server/src/main/java/com/deltafinance/transactions/application/SearchIndexBackfillService.java` com seleção de usuário por `FOR UPDATE SKIP LOCKED`, lease de 5 min, lotes de 500 ordenados por `(created_at, id)`, checkpoint `(cursor_created_at, cursor_id)`, replace idempotente de tokens da versão alvo, recálculo de `total_count` no início de cada lote, cancelamento/pausa após o lote e códigos sanitizados. Cancelamento/pausa: `delta.search.backfill.enabled=false` ou shutdown gracioso param após o lote, preservam o checkpoint e deixam `PAUSED`; a retomada é reabilitar a flag/reiniciar o scheduler, sem endpoint HTTP. Não logar termo/descrição/valor/HMAC; não bloquear a lista. Depende de T002, T012, T014. Conclusão: interromper, pausar e retomar não duplica nem omite tokens; `FULL` só após conferir a contagem final.

- [x] T026 [US1] [BE] **Bloqueada por T025**: criar `server/src/main/java/com/deltafinance/transactions/config/SearchBackfillScheduler.java` com `@Scheduled` e `delta.search.backfill.enabled`, processando até `max-batches-per-tick` sem segurar transação longa; criar `server/src/test/java/com/deltafinance/integration/SearchIndexBackfillIT.java` com pelo menos três interrupções/retomadas, pausa/cancelamento explícito (`enabled=false`/`PAUSED`), progresso observável, nova transação durante o backfill (mantendo `PARTIAL` até a contagem final), falha isolada e cobertura `FULL`/`PARTIAL`. Depende de T025. Conclusão: 0 duplicatas/omissões, `FULL` só com contagem conferida, pausa/retomada comprovadas e uso normal da lista não bloqueado.

### Testes e contrato da US1

- [x] T027 [US1] [BE] Estender `server/src/test/java/com/deltafinance/integration/IsolationIT.java` e `FinalIsolationIT.java` para busca A/B, inclusive tentativa de `user_id` em query; e estender `ExportIT.java`/`SecretHandlingIT.java` para provar que termo, descrição, valor, merchant e HMAC não aparecem em resposta de erro, log, exportação ou auditoria. Depende de T020, T022. Conclusão: usuário A não encontra B; 0 ocorrências de conteúdo financeiro em claro.

- [x] T028 [US1] [DOC] Atualizar `docs/security.md` (classe HMAC de `transaction_search_token`, vazamento residual, limites, remoção da frase “busca textual livre não faz parte do MVP”, sem promessa de conhecimento zero), `docs/operations.md` (`delta.search.*`, backfill, rate limit) e criar/atualizar `docs/runbooks/search-index.md`, `docs/runbooks/key-rotation.md` e `docs/runbooks/restore.md` com status SQL, pausa/cancelamento/retomada, rebuild, rotação, restore e rollback. Depende de T024, T025, T026. Conclusão: runbooks reproduzíveis e sem dados sensíveis.

- [x] T029 [US1] [BE] Atualizar `specs/001-finance/contracts/openapi.yaml` com `q`, `prefix`, `uncategorized`, `currency`, `total` e `coverage` em `GET /api/v1/transactions` e `TransactionPage`; regenerar `client/src/lib/api/schema.d.ts` e manter `ContractSurfaceIT`/`npm run openapi:check` verdes. Depende de T020. Conclusão: contrato, controllers e tipos gerados sincronizados (`G7`).

### Frontend da US1

- [x] T030 [US1] [FE] Atualizar `client/src/features/transactions/filters.ts` com `q`, `prefix`, `uncategorized` e `currency` (serialização/restauração e exclusão mútua com `categoryId`), `client/src/lib/api/domains/transactions.ts` com os mesmos parâmetros, `client/src/lib/query-keys.ts` com `transactionSearch`, `transactionDetail`, `transactionCategoryHistory`, `categorizationRules`, `categorizationRule`, `categorizationBatch`, `categorizationBatchItems` e `client/src/lib/invalidation.ts` para invalidar busca/detalhe/histórico/lotes. Criar `client/src/features/transactions/__tests__/filters.test.ts`. Depende de T029. Conclusão: URL e tipos refletem o contrato; nenhum total é recalculado no cliente.

- [x] T031 [P] [US1] [FE] Criar `client/src/features/transactions/components/TransactionRow.tsx` preservando a hierarquia FR-105: descrição/estabelecimento, categoria com ícone, data, conta/cartão e valor com sinal; não exibir selo “Importada” em toda linha; exibir badge explícito para `PENDING`/`SOURCE_REMOVED`; manter foco/teclado e alvos de 44 px. Depende de T029. Conclusão: componente reutilizável pela lista e pela busca, sem metadados de baixa prioridade competindo.

- [x] T032 [US1] [FE] Reescrever `client/src/features/transactions/pages/TransactionsPage.tsx` para remover a busca local e usar `q` na URL com debounce de 300 ms e `replace: true`; mostrar contagem/cobertura (`FULL`, `PARTIAL`, `REBUILDING`, `UNKNOWN`, `UNAVAILABLE`), estados de carregamento/erro/vazio por termo/histórico vazio/índice indisponível, filtros comuns visíveis e chips removíveis; descartar respostas obsoletas via query key/`AbortSignal` para que um termo antigo não substitua o mais recente; nunca cair silenciosamente para páginas carregadas. Depende de T030, T031. Conclusão: transação fora da primeira página é encontrada; recarregar/voltar/avançar restaura termo, filtros e contagem.

- [x] T033 [US1] [FE] Estender `client/src/features/transactions/components/TransactionFiltersDrawer.tsx` com faixa de valor, origem, status, moeda, `uncategorized` e `prefix`; manter período, conta, categoria e tipo visíveis fora do drawer; garantir labels, teclado e alvos de 44 px. Depende de T032. Conclusão: todo filtro ativo aparece como chip removível e nenhum filtro é aplicado sem indicação visual.

- [x] T034 [US1] [FE] Substituir o teste `client/src/features/transactions/__tests__/Transactions.test.tsx:165` (“busca apenas nos registros carregados”) por cenários de busca global: registro fora da página, acentos/caixa, múltiplos termos, prefixo, paginação, filtros, URL/back-forward, debounce, contagem/cobertura e ausência do rótulo “busca local”. Consolidar em um único cenário de estados: vazio por termo, histórico vazio, parcial, indisponível e erro, para não duplicar asserções de FR-008/FR-017/FR-020. Depende de T032, T033. Conclusão: suíte falha se a página voltar a filtrar apenas `loaded` e cobre todos os estados sem redundância.

- [x] T035 [US1] [FE] Criar `client/e2e/transactions-search.spec.ts` com API mockada para transação antiga fora da primeira página, variações de acento/caixa, múltiplos termos, prefixo, paginação e estados de cobertura; incluir axe e navegação por teclado. Atualizar `client/e2e/a11y-app.spec.ts` apenas se a rota `/transactions` exigir novo estado global. Depende de T032. Conclusão: E2E cobre US1 AC1–AC7 e SC-001/SC-003/SC-016.

**Checkpoint**: US1 funcional e testável isoladamente; busca global não usa texto puro e informa cobertura.

---

## Phase 4: User Story 2 — Corrigir a categoria sem sair da transação (Priority: P1)

**Goal**: correção rápida com origem `USER_OVERRIDE`, categoria do provedor preservada, histórico
auditável e proteção contra reimportação/reconciliação.

**Independent Test**: abrir transação, corrigir categoria, recarregar, reimportar e confirmar
`USER_OVERRIDE` + histórico anterior; tentar categoria inativa/alheia e transferência incompatível e
confirmar recusa sem alteração parcial.

**Cobre**: FR-022–FR-034, FR-093–FR-104, FR-107, FR-109; SC-006, SC-008, SC-012, SC-013; US2 AC1–AC6;
`INV-FIN-003`, `INV-FIN-005`, `INV-FIN-007`, `INV-FIN-008`, `INV-FIN-015`, `RISK-001`, `RISK-006`.

- [x] T036 [US2] [BE] Adicionar a `server/src/main/java/com/deltafinance/transactions/domain/Transaction.java` os campos `categorySource` (`CategorySource`), `categoryRuleId`, `categoryRuleVersion` e `providerCategoryEnc`, com getters/setters e criptografia AES-GCM no contexto `(user_id, transaction, provider_category, transaction_id)`. Criar `server/src/test/java/com/deltafinance/unit/transactions/TransactionMetadataTest.java`/teste novo para transições e `USER_RULE` exigindo regra. Depende de T035, T007, T010. Conclusão: origem/versão regra/fornecedor persistidos sem texto puro.

- [x] T037 [US2] [BE] Criar `server/src/main/java/com/deltafinance/transactions/application/CategoryNatureGuard.java` reutilizando `CategoryKind`, `TransactionType` e `CategoryTaxonomy.isCardInvoicePaymentDescription`: recusar categoria `INCOME`/`EXPENSE` para transferência interna confirmada (`TRANSFER` com contraparte/`MATCHED`) e pagamento de fatura; permitir `TRANSFER`/`OTHER` compatíveis. Criar `CategoryNatureGuardTest.java`. Depende de T036. Conclusão: `CATEGORY_NATURE_CONFLICT` sem alterar valor/status/par.

- [x] T038 [US2] [BE] Criar `server/src/main/java/com/deltafinance/transactions/application/CategoryResolution.java` e refatorar `ImportCategoryResolver` para retornar `categoryId`, `CategorySource` (`PROVIDER`/`DEFAULT_TAXONOMY`) e metadados, sem inventar origem para legado. Atualizar testes de `ImportCategoryResolver`/`CategoryTaxonomyTest`. Depende de T036. Conclusão: importação distingue provedor/default e preserva correção existente.

- [x] T039 [US2] [BE] Ajustar `server/src/main/java/com/deltafinance/transactions/application/TransactionImportService.java` para gravar `categorySource`, `providerCategoryEnc` cifrado, `categoryRuleId/version` e preservar `USER_OVERRIDE`/`USER_RULE`; `clearCategory` (`category_id=null` + `USER_OVERRIDE` + `edited_fields`) deve sobreviver à reimportação; reembolso/estorno herda origem/regra/versão quando não há override. Estender `ImportIntegrityIT` e `TransactionCorrectionIT`. Depende de T038. Conclusão: `INV-FIN-007`/`INV-FIN-008` cobertos e nenhum valor/status/vínculo alterado.

- [x] T040 [US2] [BE] Ajustar `ManualTransactionService` para criar com `USER_OVERRIDE` e aplicar `CategoryNatureGuard`; `CategoryService.deactivate` para gravar `USER_OVERRIDE`, limpar `category_rule_id/version` e preservar `provider_category_enc` tanto na reassociação (`category_id=destino`) quanto na desativação sem destino (`category_id=null`), com `edited_fields` contendo `category`; `SalaryCategoryBackfillService`/`CardPaymentCategoryBackfillService` para gravar `DEFAULT_TAXONOMY` sem marcar override. Testar em `ManualEntriesIT`/`TransactionCategoryProvenanceIT`. Depende de T036, T037. Conclusão: caminhos manuais/backfill explicam a origem e não sobrescrevem decisão do usuário.

- [x] T041 [US2] [BE] Adicionar `clearCategory` a `server/src/main/java/com/deltafinance/transactions/api/TransactionCorrectionRequest.java`; ajustar `TransactionCorrectionService.correct` para gravar origem `USER_OVERRIDE`, `old_category_id`, `new_category_id`, `category_source_before/after`, preservar `providerCategoryEnc`, aplicar `CategoryNatureGuard`, recusar categoria inativa/alheia com `CATEGORY_INACTIVE`/404, ser idempotente e não duplicar histórico; estender `TransactionCorrection` com os novos campos. Testar em `TransactionCorrectionIT`. Depende de T036, T037. Conclusão: correção/limpeza atômica, auditada e sem alterar valor/status/vínculo.

- [x] T042 [US2] [BE] Adicionar consulta de histórico em `TransactionCorrectionRepository` e criar `CategoryHistoryView` + endpoint `GET /api/v1/transactions/{id}/category-history` (em `TransactionController` ou controller dedicado), paginado, mais recente primeiro, com origem, IDs/nomes de categoria, regra/lote e `newCategoryId=null`; 404 para transação alheia; nunca expor descrição/valor/token. Definir a reversão como `PATCH /transactions/{id}` com `categoryId` da entrada anterior ou `clearCategory=true`, gravando nova correção `origin=USER_OVERRIDE` e preservando a entrada anterior; testar idempotência por `Idempotency-Key` em `TransactionCorrectionIT`. Depende de T041. Conclusão: histórico explica a classificação e permite reverter sem apagar auditoria.

- [x] T043 [US2] [BE] Adicionar `GET /api/v1/transactions/{id}` em `TransactionController` reutilizando `TransactionQueryService.get`; estender `TransactionView` com `categorySource`, `categoryRuleId`, `categoryRuleName`, `categoryRuleVersion`, `providerCategory`, `descriptionSource`, `amountSource`, `sourceCurrency`, `externalIdMasked`, `suggestedCategoryId`, `suggestedCategoryName`, `suggestionReason`, `suggestionRuleId` e `suggestionRuleVersion`; decifrar no backend, mascarar o ID externo com apenas os últimos 4 caracteres (nunca integral) e deixar `suggested*` nulo até a regra local estar disponível (US4), sem aplicar. No detalhe, carregar nome da regra; na lista, não criar N+1. Testar 404 A/B e campos em `TransactionCategoryProvenanceIT`. Depende de T036, T041, T019. Conclusão: detalhe reúne metadados FR-107 sem expor PII.

- [x] T044 [US2] [BE] Estender `server/src/main/java/com/deltafinance/shared/crypto/KeyRotationJob.java` com `transaction.provider_category`, `categorization_rule.name` e `categorization_rule.matcher_value`; atualizar `KeyRotationIT` para regravar os novos campos e provar ausência de texto puro. Depende de T036, T041, T006. Conclusão: rotação cobre novos ciphertexts e runbook permanece válido.

- [x] T045 [US2] [BE] Atualizar `specs/001-finance/contracts/openapi.yaml` com os campos de proveniência/detalhe em `Transaction` (`categorySource`, `categoryRuleId`, `categoryRuleName`, `categoryRuleVersion`, `providerCategory`, `descriptionSource`, `amountSource`, `sourceCurrency`, `externalIdMasked`, `suggestedCategoryId`, `suggestedCategoryName`, `suggestionReason`, `suggestionRuleId`, `suggestionRuleVersion`), `GET /transactions/{id}`, `clearCategory` no PATCH e `GET /transactions/{id}/category-history`; regenerar `schema.d.ts` e manter `ContractSurfaceIT`/`openapi:check` verdes. Depende de T042, T043. Conclusão: contrato e controllers sincronizados, com ID mascarado e sugestão read-only.

- [x] T046 [US2] [BE] Criar `server/src/test/java/com/deltafinance/integration/TransactionCategoryProvenanceIT.java` cobrindo `PROVIDER`, `DEFAULT_TAXONOMY`, `USER_OVERRIDE`, `USER_RULE` (placeholder até US4), legado `null`, clear category, reimportação, categoria bruta preservada, `externalIdMasked` com no máximo 4 caracteres e nunca o ID integral, desativação com reassociação e sem destino, transferência/pagamento recusados, vínculo de reembolso intacto, reflexo da categoria em dashboard/relatório e A/B 404. Estender `TransferCategoryIT`/`FinalFinancialRulesIT` como regressão de `INV-FIN-003`/`INV-FIN-004`/`INV-FIN-007` e `RISK-001`/`RISK-004`/`RISK-006`. Depende de T045. Conclusão: 0 overrides sobrescritos, 0 vínculos alterados, ID mascarado e agregações coerentes.

- [x] T047 [US2] [FE] Criar `client/src/features/transactions/components/CategoryQuickEdit.tsx` com select de categorias ativas do usuário, salvar, limpar categoria, erro acionável, estado de carregamento, foco/teclado e alvos de 44 px; criar testes em `client/src/features/transactions/__tests__/CategoryQuickEdit.test.tsx`. Depende de T045. Conclusão: correção em no máximo 3 interações a partir da lista/detalhe.

- [x] T048 [US2] [FE] Integrar `CategoryQuickEdit` em `TransactionRow.tsx`/`TransactionsPage.tsx`; adicionar `transactionsApi.transaction(id)` em `client/src/lib/api/domains/transactions.ts` e usar o `GET /transactions/{id}` ao abrir o detalhe; atualizar `CorrectionDialog.tsx` para permitir limpar categoria e não exibir sucesso sem persistência; ampliar `TransactionDetailDrawer.tsx` para exibir origem da classificação, regra/prioridade/versão, categoria do provedor, descrição original/efetiva, valor/moeda de origem e efetivos, ID externo mascarado (últimos 4, nunca integral), categoria sugerida/motivo/regra quando `suggested*` vier preenchido, estado de reconciliação e histórico de categoria com ação explícita de reverter; a sugestão é somente leitura e não é aplicada; a ação “Reverter” usa o PATCH com a categoria anterior/clear, recarrega o histórico e não apaga entradas; adicionar rótulos de origem em `client/src/lib/labels.ts`; não exibir “Importada” em toda linha. Depende de T047, T032. Conclusão: correção não sai da página de Transações e preserva termo/filtros/posição.

- [x] T049 [US2] [FE] Atualizar `client/src/features/transactions/__tests__/Transactions.test.tsx` e criar/estender testes de detalhe/histórico para provar `USER_OVERRIDE`, categoria anterior/nova, motivo, clear category, reversão via PATCH com histórico preservado, erro de categoria inativa/alheia, reimportação preservando override, `externalIdMasked` sem ID integral, sugestão `suggested*` exibida sem aplicar quando presente, reflexo em dashboard/relatório, teclado e axe. Depende de T048. Conclusão: nenhum caminho mostra sucesso sem persistência confirmada e a reversão não apaga auditoria.

- [x] T050 [US2] [FE] Criar `client/e2e/categorization.spec.ts` cobrindo correção rápida, clear category, proveniência no detalhe, reimportação preservando override e recusa de transferência incompatível; incluir axe/teclado. Depende de T048. Conclusão: US2 AC1–AC6 cobertos no E2E.

**Checkpoint**: US1 e US2 funcionam; correção é explicável, reversível e sobrevive à sincronização.

---

## Phase 5: User Story 3 — Aplicar correção a transações semelhantes com prévia (Priority: P2)

**Goal**: seleção múltipla e ações em lote com preview exato, proteção de overrides, stale detection,
resultado por item e undo de 24 h.

**Independent Test**: corrigir uma transação, abrir “Aplicar a transações semelhantes”, conferir
quantidade/amostra/protegidos/moedas, cancelar, confirmar, verificar somente o conjunto exibido e
desfazer; repetir com seleção manual e com dados alterados entre preview/apply.

**Cobre**: FR-035–FR-048, FR-093–FR-104, FR-110, FR-113; SC-006–SC-008, SC-014, SC-017; US3 AC1–AC8;
`INV-FIN-003`, `INV-FIN-006`, `INV-FIN-007`, `INV-FIN-015`, `INV-FIN-016`, `RISK-005`.

- [x] T051 [US3] [BE] Criar entidades/repositórios `CategorizationBatch.java`, `CategorizationBatchItem.java`, `CategorizationBatchRepository.java` e `CategorizationBatchItemRepository.java` em `server/src/main/java/com/deltafinance/transactions/domain/`, com estados `PREVIEW|APPLIED|PARTIAL|STALE|EXPIRED|REVERTED|PARTIAL_REVERTED` e resultados `PENDING|APPLIED|IGNORED_PROTECTED|FAILED|REVERTED|UNDO_SKIPPED`. Testar constraints/máquina de estados em `CategorizationBatchIT`. Depende de T050, T008. Conclusão: preview e itens persistem o conjunto exibido sem alterar transações.

- [x] T052 [US3] [BE] Implementar `CategoryBatchService.preview` em `server/src/main/java/com/deltafinance/transactions/application/CategoryBatchService.java` para modos `SIMILAR`, `SELECTION`, `ALL_FILTER` e `RULE`: similar usa `SearchTextNormalizer` + tokens HMAC do índice apenas como pré-filtro (mesma conta/tipo), confirma após decifrar a frase normalizada de merchant contígua (ou descrição efetiva, se merchant ausente) e inclui somente os candidatos que satisfazem a frase; `SELECTION` valida titular, `ALL_FILTER` reutiliza filtros da busca; persistir `expected_version`, categoria/origem/regra anteriores, `result=PENDING`/`IGNORED_PROTECTED`; excluir `USER_OVERRIDE` por padrão; agrupar moedas/status/naturezas sem converter/somar; limitar 10.000 (`BATCH_TOO_LARGE`); expirar em 30 min; não alterar nada. Testar em `CategorizationBatchIT` com critério determinístico. Depende de T051, T037, T019. Conclusão: preview mostra quantidade, amostra, protegidos, moedas e status exatos, sem ampliar por tokens soltos.

- [x] T053 [US3] [BE] Implementar `CategoryBatchService.apply` validando `status=PREVIEW`, expiração, categoria ativa, `CategoryNatureGuard` e `expected_version` de todos os itens; divergência → `BATCH_STALE` sem alteração; aplicar por item, gravar `transaction_correction` com `origin=BATCH`, categoria/origem antes/depois e `categorization_batch_id`, publicar `TransactionFinancialChangedEvent` e marcar `APPLIED`/`PARTIAL`; reutilizar o `IdempotencyFilter` existente, repetir a mesma `Idempotency-Key` com o mesmo resultado e `BATCH_ALREADY_APPLIED` sem a mesma chave; nunca falso sucesso. Testar em `CategorizationBatchIT`/`IdempotencyIT`. Depende de T052, T041. Conclusão: conjunto aplicado é exatamente o preview; falha parcial é reportada por transação e repetição não duplica.

- [x] T054 [US3] [BE] Implementar `CategoryBatchService.undo` dentro de 24 h: reverter somente itens cujo valor/versão atual ainda é o aplicado e cuja origem não foi alterada por override/regra posterior; demais `UNDO_SKIPPED`; gravar `origin=BATCH_UNDO`, publicar eventos e marcar `REVERTED`/`PARTIAL_REVERTED`; após janela `BATCH_UNDO_EXPIRED`. Testar undo com override posterior em `CategorizationBatchIT`. Depende de T053. Conclusão: undo nunca desfaz decisão manual posterior.

- [x] T055 [US3] [BE] Criar `server/src/main/java/com/deltafinance/transactions/api/CategoryBatchController.java` com `POST /transactions/category-batches/preview`, `GET /{id}`, `GET /{id}/items`, `POST /{id}/apply` e `POST /{id}/undo`, DTOs de contagem/amostra/itens e `Idempotency-Key`; reutilizar `IdempotencyFilter`/`IdempotencyIT` e escopo por `AuthenticatedUser`, 404 para lote alheio. Testar em `CategorizationBatchIT`. Depende de T052–T054. Conclusão: operações expostas sem vazar IDs/dados de outro titular e repetição idempotente.

- [x] T056 [US3] [BE] Atualizar `openapi.yaml` com as operações/schemas de lote e regenerar `schema.d.ts`; manter `ContractSurfaceIT`/`openapi:check` verdes. Depende de T055. Conclusão: contrato de lote sincronizado e códigos de erro estáveis.

- [x] T057 [US3] [BE] Criar `server/src/test/java/com/deltafinance/integration/CategorizationBatchIT.java` cobrindo preview sem alteração, cancelamento, conjunto selecionado, `ALL_FILTER`, similares, protegidos, `BATCH_STALE`, apply por item, falha parcial, idempotência com a mesma chave e chave reutilizada, undo, override posterior, multi-moeda sem soma/conversão, limite 10.000, A/B e somente categoria/origem alteradas (`INV-FIN-003`/`006`/`007`/`016`). Depende de T056. Conclusão: US3 AC1–AC8 e SC-007/SC-008/SC-014 cobertos, sem duplicar correções em repetição.

- [x] T058 [US3] [FE] Criar `client/src/lib/api/domains/categorization.ts` com tipos/funções de preview/get/items/apply/undo e `Idempotency-Key`, reexportar em `client/src/lib/api/finance.ts`; usar as query keys adicionadas em T030. Depende de T056. Conclusão: cliente tipado consome o contrato sem recalcular valores.

- [x] T059 [US3] [FE] Criar `client/src/features/transactions/components/BatchToolbar.tsx` e adicionar seleção múltipla acessível a `TransactionRow.tsx`/`TransactionsPage.tsx`: checkbox por linha, seleção preservada entre páginas, “Selecionar todos os N resultados” pelo filtro atual, contagem visível, limpar seleção e foco/teclado. Depende de T058, T032. Conclusão: seleção nunca alcança IDs fora do filtro/usuário.

- [x] T060 [US3] [FE] Criar `client/src/features/transactions/components/BatchPreviewDialog.tsx` com quantidade, amostra, lista completa paginada, categoria/origem anterior, protegidos, moedas agrupadas, status, natureza, expiração e ações Confirmar/Cancelar; adicionar a ação “Aplicar a transações semelhantes” no `CorrectionDialog`/detalhe para abrir o preview com a transação de referência, sem aplicar nada; cancelar não altera nada. Depende de T059. Conclusão: preview exibe exatamente o conjunto e o critério de semelhança.

- [x] T061 [US3] [FE] Implementar resultado pós-apply/undo em `BatchPreviewDialog`/`BatchToolbar` com contagens de sucesso/ignorados/falhas, erro acionável, repetição apenas dos falhos e “Desfazer” dentro de 24 h usando `Alert`/`Button` existentes; nenhum toast/estado de sucesso sem persistência. Depende de T060. Conclusão: falha parcial nunca aparece como sucesso integral.

- [x] T062 [US3] [FE] Criar testes de `BatchToolbar`/`BatchPreviewDialog` em `client/src/features/transactions/__tests__/` cobrindo seleção, “todos os N”, cancelamento, preview, apply, undo, stale, falha parcial, multi-moeda, teclado e axe. Depende de T060, T061. Conclusão: SC-007/SC-008/SC-017 cobertos no componente.

- [x] T063 [US3] [FE] Estender `client/e2e/categorization.spec.ts` com cenários de lote: seleção manual, todos os N, preview, cancelar, apply, undo, stale e moedas diferentes; incluir axe/teclado. Depende de T061. Conclusão: US3 AC1–AC8 cobertos no E2E.

**Checkpoint**: US3 funciona sobre US1/US2; nenhum lote altera fora do preview ou sobrescreve override.

---

## Phase 6: User Story 4 — Criar regras locais determinísticas e reversíveis (Priority: P2)

**Goal**: regras locais explicáveis, sem regex/IA, com precedência estável, dry-run, versionamento,
desativação e reversão.

**Independent Test**: criar regra a partir de correção, importar transação compatível e ver
`USER_RULE`/motivo; criar regra conflitante e conferir prioridade/especificidade/antiguidade;
desativar, importar e confirmar que não se aplica; reverter e preservar override manual.

**Cobre**: FR-049–FR-063, FR-093–FR-104, FR-110, FR-113; SC-008, SC-009, SC-013; US4 AC1–AC8;
`INV-FIN-003`, `INV-FIN-007`, `INV-FIN-008`, `INV-FIN-015`.

- [x] T064 [US4] [BE] Criar `CategorizationRule.java` e `CategorizationRuleRepository.java` em `server/src/main/java/com/deltafinance/transactions/domain/` conforme `data-model.md` §4: `name_enc`, `matcher_kind` (`MERCHANT|TOKEN|PHRASE`), `matcher_value_enc`, `category_id`, `account_id`, `transaction_type`, `priority` 0–1000, `definition_version`, `active`, `deleted_at`, timestamps/version; constraints de usuário/categoria/conta, pelo menos uma condição e `deleted_at is null or active=false`. Testar constraints em `CategorizationRuleIT`. Depende de T063, T006. Conclusão: regra persistida cifrada e escopada por usuário.

- [x] T065 [US4] [BE] Criar `server/src/main/java/com/deltafinance/transactions/application/LocalCategorizationService.java` com matchers determinísticos: `TOKEN` exato, `PHRASE` contígua normalizada, `MERCHANT` contíguo derivado; conta/tipo como AND; sem regex/IA/serviço externo. Ordenar `priority DESC`, `specificity DESC`, `created_at ASC`, `id ASC` e retornar `CategoryResolution` com regra/versão/motivo. Expor `suggest(Transaction)` somente leitura que retorna a categoria/regra/motivo que venceria, sem aplicar nem persistir. Criar `LocalCategorizationServiceTest.java` com execução repetida (hash/ordem de chegada não podem alterar). Depende de T064, T009. Conclusão: conflito 100% determinístico, explicável e sugestão read-only.

- [x] T066 [US4] [BE] Criar `CategorizationRuleService.java` com CRUD lógico, validação de nome 1–120/matcher 1–120/condição obrigatória/prioridade/categoria ativa/conta/tipo, `CategoryNatureGuard`, limite de 200 regras ativas, cifragem de nome/condição, incremento de `definition_version` em edição semântica e exclusão lógica; reutilizar o `IdempotencyFilter` para POST/PATCH/DELETE e repetir a mesma chave com o mesmo resultado. Testar em `CategorizationRuleIT`/`IdempotencyIT`. Depende de T064, T065. Conclusão: regra inválida/inativa/alheia é recusada sem alteração e repetição não duplica.

- [x] T067 [US4] [BE] Integrar `LocalCategorizationService` em `TransactionImportService` depois de provedor/default e antes de persistir: regra vence `PROVIDER`/`DEFAULT_TAXONOMY`, mas nunca `USER_OVERRIDE`; importação existente preserva `USER_RULE` e não reaplica silenciosamente; gravar origem `USER_RULE`, regra e versão. Estender `ImportIntegrityIT`/`CategorizationRuleIT`. Depende de T065, T039. Conclusão: `FR-051`/`FR-053`/`FR-061` cobertos; overrides intactos.

- [x] T068 [US4] [BE] Implementar preview/dry-run de regra via `CategoryBatchService` (`mode=RULE`) com quantidade, amostra, conflitos/protegidos/moedas e sem alteração; aplicar pela mesma operação de lote; desativar/reativar; reverter somente transações ainda em `USER_RULE` daquela regra/versão, preservando overrides/decisões posteriores; exclusão lógica mantém classificação explicável. Preencher `suggested*` no detalhe via `LocalCategorizationService.suggest`/`TransactionViewAssembler` sem aplicar nem alterar a transação; `null` quando não houver regra. Testar em `CategorizationRuleIT`/`TransactionCategoryProvenanceIT`. Depende de T066, T052, T054, T043. Conclusão: aplicação retroativa só ocorre com confirmação, reversão é auditada e sugestão é somente leitura.

- [x] T069 [US4] [BE] Criar `server/src/main/java/com/deltafinance/transactions/api/CategorizationRuleController.java` com `GET/POST/PATCH/DELETE /api/v1/categorization-rules`, `POST /{id}/preview` e `POST /{id}/revert`, DTOs de regra/preview, `Idempotency-Key` e códigos `RULE_*`; escopo por usuário, 404 para regra alheia, categoria inativa recusada. Testar em `CategorizationRuleIT`. Depende de T066, T068. Conclusão: CRUD/preview/revert expostos sem cruzar titulares e com repetição idempotente.

- [x] T070 [US4] [BE] Atualizar `openapi.yaml` com regras locais/preview/revert e regenerar `schema.d.ts`; manter `ContractSurfaceIT`/`openapi:check` verdes. Depende de T069. Conclusão: contrato de regras sincronizado.

- [x] T071 [US4] [BE] Criar `server/src/test/java/com/deltafinance/integration/CategorizationRuleIT.java` cobrindo prioridade/especificidade/antiguidade repetida, conflito explicado, `USER_OVERRIDE` protegido, categoria inativa/alheia, natureza incompatível, versão após edição, desativação sem aplicação em novas importações, reversão sem tocar override posterior, exclusão lógica, limite 200, A/B, auditoria sanitizada, repetição da mesma `Idempotency-Key` sem duplicar regra/correção e sugestão `suggested*` read-only no detalhe (sem alterar a transação). Depende de T070. Conclusão: US4 AC1–AC8 e SC-009 cobertos.

- [x] T072 [US4] [BE] Estender `SecretHandlingIT`/`ExportIT` para provar que `name_enc`/`matcher_value_enc`, termos de busca, descrições e valores não aparecem em logs, erros, telemetria ou exportação; revisar auditoria de regra/lote. Depende de T071. Conclusão: `INV-FIN-026`/`G6` cobertos.

- [x] T073 [US4] [FE] Estender `client/src/lib/api/domains/categorization.ts` com regras; criar `client/src/features/categorization/pages/CategorizationRulesPage.tsx` e `components/RuleFormDialog.tsx`; adicionar rota `/categories/rules` em `client/src/app/router.tsx` e link em `client/src/features/categories/pages/CategoriesPage.tsx`, sem novo destino no menu (`client/src/components/layout/navigation.ts`). Depende de T070. Conclusão: CRUD de regras acessível a partir de Categorias.

- [x] T074 [US4] [FE] Criar `client/src/features/categorization/components/RulePreviewDialog.tsx` com quantidade/amostra/conflitos/protegidos/moedas, ações testar/aplicar, desativar/reativar/reverter na própria regra e aviso de versão alterada após classificação; adicionar a ação “Criar regra” no `CorrectionDialog`/detalhe, abrindo `RuleFormDialog` pré-preenchido e exigindo revisão/confirmação. Depende de T073, T068. Conclusão: nenhuma regra é criada/aplicada silenciosamente e nenhuma aplicação retroativa ocorre sem prévia/confirmação.

- [x] T075 [US4] [FE] Criar testes de `CategorizationRulesPage`/`RuleFormDialog`/`RulePreviewDialog` em `client/src/features/categorization/__tests__/` cobrindo validação, conflito, preview, aplicar, desativar/reverter, teclado e axe. Depende de T073, T074. Conclusão: SC-009/SC-017 cobertos no componente.

- [x] T076 [US4] [FE] Estender `client/e2e/categorization.spec.ts` com regras: criar a partir de correção, editar prioridade, conflito determinístico, preview, aplicar, desativar, reverter e categoria inativa; incluir axe/teclado. Depende de T074. Conclusão: US4 AC1–AC8 cobertos no E2E.

**Checkpoint**: regras determinísticas, reversíveis e explicáveis; overrides nunca sobrescritos.

---

## Phase 7: User Story 5 — Resolver exceções de reconciliação com confiança (Priority: P2)

**Goal**: reconciliação como fila de exceções em linguagem financeira, com pernas/diferenças no
backend, decisão explícita e sem transformar transferência em receita/despesa.

**Independent Test**: par pendente com pernas fora das 100 mais recentes abre as duas transações,
mostra frase/diferença/motivo, score recolhido; confirmar mantém transferência fora de
receita/despesa; rejeitar não reapresenta na mesma versão; perna ausente/moeda diferente bloqueia.

**Cobre**: FR-064–FR-076, FR-093–FR-104, FR-110; SC-010, SC-011, SC-020; US5 AC1–AC7;
`INV-010`, `INV-FIN-003`, `FLOW-RECONCILE`, `RISK-004`, `RISK-005`.

- [x] T077 [US5] [BE] Criar `server/src/main/java/com/deltafinance/reconciliation/application/InternalMatchLeg.java` e estender `InternalMatchView` com `debit`, `credit`, `differenceAmount` (nullable) e `differenceDays`, mantendo `score`, `criteriaVersion`, `reason`, `status` e `decidedAt`. Testar serialização/contrato em `InternalMatchIT`/unit. Depende de T076. Conclusão: pernas e diferença são dados de backend, não recalculados no cliente.

- [x] T078 [US5] [BE] Ajustar `InternalMatchService` para carregar as pernas da página em lote, montar `InternalMatchLeg` (id, descrição, conta, data, valor, moeda, status), calcular `differenceAmount` com `Money`/`BigDecimal` (null se moedas diferentes) e `differenceDays` absoluto; não fazer N+1. Estender `InternalMatchIT` com pernas fora das 100 mais recentes e moedas diferentes. Depende de T077. Conclusão: fila não depende da primeira página e nenhuma conversão ocorre.

- [x] T079 [US5] [BE] Ajustar `InternalMatchDecisionService.confirm` para exigir ambas as pernas disponíveis ao usuário e mesma moeda, recusando `MATCH_INCOMPATIBLE` sem alterar estado; manter `MATCH_ALREADY_DECIDED`; garantir que confirmação/rejeição continuem humanas. Auditar reavaliação de match confirmado em `InternalMatchService.reopenInvalidConfirmedMatches` com evento/código de motivo (sem desfazer silenciosamente). Estender `InternalMatchIT`. Depende de T078. Conclusão: `FR-067`/`FR-068`/`FR-073` cobertos e transferência/pagamento fora de receita/despesa.

- [x] T080 [US5] [BE] Atualizar `openapi.yaml` com `debit`/`credit`/`differenceAmount`/`differenceDays` e regenerar `schema.d.ts`; manter `ContractSurfaceIT`/`openapi:check` verdes. Depende de T078, T079. Conclusão: contrato de reconciliação sincronizado.

- [x] T081 [US5] [BE] Estender `server/src/test/java/com/deltafinance/integration/InternalMatchIT.java` cobrindo frase financeira, pernas antigas, `differenceAmount`/`differenceDays`, moeda diferente, confirmação/rejeição, rejeitado não volta na mesma versão, confirmação mantém `INV-FIN-003`, uma transação em no máximo um par confirmado com dois pares concorrentes, sugestões duplicadas evitadas, reavaliação auditada e critérios/score atuais. Depende de T080. Conclusão: US5 AC1–AC7 e SC-010/SC-011/SC-020 cobertos.

- [x] T082 [US5] [FE] Reorganizar `client/src/features/reconciliation/pages/ReconciliationPage.tsx` como fila de exceções: frase “Saída de X na Conta A ↔ entrada de X na Conta B”, diferença de valor/dias e motivo sucinto; “Por que sugerimos?” recolhido com score/versão/critérios; usar `match.debit`/`match.credit` (não as 100 transações recentes); reutilizar `transactionsApi.transaction(id)` para abrir o drawer via `GET /transactions/{id}`; estados carregando/vazio/erro/perna ausente/moeda diferente; Confirmar/Rejeitar explícitos com foco/teclado/44 px. Depende de T080, T043. Conclusão: score não é número-âncora e nenhuma confirmação é automática.

- [x] T083 [US5] [FE] Atualizar `client/src/features/reconciliation/__tests__/ReconciliationPage.test.tsx` para frase financeira, diferença/dias, disclosure, pernas antigas, perna ausente, moeda diferente, confirmação/rejeição, teclado e axe. Depende de T082. Conclusão: US5 AC1–AC7 cobertos no componente.

- [x] T084 [US5] [FE] Criar `client/e2e/reconciliation.spec.ts` com par antigo fora das 100 transações, confirmação/rejeição, perna ausente/moeda diferente, disclosure e a11y; atualizar `client/e2e/a11y-app.spec.ts` apenas para a rota. Depende de T082. Conclusão: SC-010/SC-020 cobertos no E2E.

**Checkpoint**: reconciliação permanece sugestão; confirmação explícita e auditável.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: validação final, regressões financeiras, documentação e auditoria de escopo.

- [x] T085 [QA] Rodar `cd server && ./mvnw verify` e comparar as falhas preexistentes `KF-001`–`KF-003` de `InvoiceIT` com a baseline (`QA-001`); nenhuma falha nova é aceitável. Registrar contagens, testes novos e triagem em `specs/006-transactions-search-categorization/qa-evidence.md`. Depende de T081. Conclusão: backend verde exceto KF preexistentes documentadas.

- [x] T086 [QA] Rodar `cd client && npm run verify && npm run format:check && npm run test:e2e && npm run openapi:check`; confirmar pelo menos 210 testes frontend (`QA-002`), 91 execuções E2E (`QA-004`) e contrato limpo (`QA-005`), sem dados reais em fixtures. Registrar em `specs/006-transactions-search-categorization/qa-evidence.md`. Depende de T084. Conclusão: nenhuma regressão nova.

- [X] T087 [QA] Atualizar `client/screenshots/captures.ts` e o harness para capturar busca com resultados/parcial/vazio/erro, detalhe com proveniência, preview de lote, regra e reconciliação; rodar viewports 360/390/768/1024/1280/1440, claro/escuro, com axe e sem dados reais. Depende de T084. Conclusão: evidência visual determinística e sanitizada (`SC-017`).

- [x] T088 [QA] Estender `server/src/test/java/com/deltafinance/integration/FinalFinancialRulesIT.java` e `FinalInvoiceIT.java` com regressões F04 de `INV-FIN-003`/`INV-FIN-004`/`INV-FIN-005`/`INV-FIN-006`/`INV-FIN-007`/`INV-FIN-016` e `RISK-001`/`RISK-004`/`RISK-005`/`RISK-006`: busca/categoria/regra/lote não alteram valor, sinal, moeda, status, vínculo, fatura ou reconciliação; mudança de categoria reflete em dashboard/relatório e mantém total↔drill-down; não corrigir `KF-001`–`KF-003`. Depende de T084. Conclusão: total↔drill-down, agregações e vínculos permanecem intactos.

- [x] T089 [QA] Estender `server/src/test/java/com/deltafinance/integration/FinalIsolationIT.java` com um cenário final de dois usuários cobrindo busca, detalhe, histórico, preview, apply, undo, regras e reconciliação; recurso alheio 404 ou conjunto vazio sem metadados. Depende de T084. Conclusão: `FR-086`/`FR-087`/`SC-005` cobertos ponta a ponta.

- [x] T090 [DOC] Verificação final de `docs/security.md`, `docs/operations.md`, `docs/review-checklist.md`, `docs/runbooks/search-index.md`, `docs/runbooks/key-rotation.md`, `docs/runbooks/restore.md` e ADRs: corrigir apenas divergências em relação ao que T028/T044 já documentaram, sem reescrever seções estáveis; validar `quickstart.md` seções 1–10. Remover qualquer promessa de conhecimento zero ou de busca completa antes de `FULL`; documentar rollback funcional por flags. Depende de T088, T089. Conclusão: documentação coerente com o comportamento e sem dados sensíveis, sem retrabalho concorrente.

- [x] T091 [QA] Auditoria final de escopo/segurança/rastreabilidade: confirmar que nenhuma funcionalidade de F05–F08, IA remota, enrichment pago ou busca externa foi adicionada; verificar que não há coluna/campo de descrição/valor/termo em claro, Item ID integral, PII ou valor real em fixtures/logs/screenshots; confirmar que tokens de transação/conta/conexão são removidos por cascade e que a F04 não introduz retenção própria de transações; conferir que toda FR/AC tem task, migrations são `V022`–`V025` e OpenAPI/`schema.d.ts` estão sincronizados. Registrar checklist em `specs/006-transactions-search-categorization/qa-evidence.md`. Depende de T090. Conclusão: auditoria sem pendências de escopo, retenção ou vazamento.

- [X] T092 [QA] Validar performance: busca com até 3 termos em até 1 s para 95% em 10.000 transações, alvo operacional de 50.000, preview de lote de 10.000 em até 2 s, rate limit 30/min com `Retry-After`, `query-timeout=5s`/`SEARCH_TIMEOUT` e `SEARCH_TOO_BROAD` acima do teto; registrar tempos/contagens sem termos ou valores em `specs/006-transactions-search-categorization/qa-evidence.md`. Depende de T086. Conclusão: `SC-002`/`SC-019` medidos e limites explícitos.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem dependências; T002/T003 podem rodar em paralelo.
- **Foundational (Phase 2)**: depende do Setup; **bloqueia todas as histórias**. As migrations T006–T008
  são schema-only e criam `V022`–`V024` juntas para preservar a ordem Flyway antes de qualquer deploy;
  não implementam comportamento/UI de P2. T004/T005 editam o mesmo `application.yml` e não são
  paralelas; T006→T007→T008 são sequenciais por ordem Flyway. O US1 começa após T012 (V025).
- **US1 (Phase 3)**: depende do Foundational. É o MVP.
- **US2 (Phase 4)**: depende de US1 concluída (T035) porque compartilha `Transaction`,
  `TransactionQueryService`, `TransactionView`, `TransactionController` e
  `TransactionCorrectionService`; iniciar antes cria conflito de arquivos. Esta é uma dependência de
  arquivo, não de domínio: a entrega P1 é US1+US2 e não há promessa de implementação independente de
  US2 antes de T035.
- **US3 (Phase 5)**: depende de US2 (T050) para correção/origem/histórico; usa a busca de US1 para
  “semelhantes”.
- **US4 (Phase 6)**: depende de US3 (T063) para preview/apply/undo de lote e de US2 para precedência
  de importação.
- **US5 (Phase 7)**: depende de US2 (T043, `GET /transactions/{id}`) e do contrato de US4 para não
  editar `openapi.yaml` em paralelo.
- **Polish (Phase 8)**: depende de todas as histórias concluídas.

### User Story Dependencies

- **US1 (P1)**: independente; entrega busca global sozinha (MVP).
- **US2 (P1)**: depende de US1 por arquivos compartilhados; domínio de correção já existe.
- **US3 (P2)**: depende de US1+US2; não deve começar antes de T050.
- **US4 (P2)**: depende de US2+US3; não deve começar antes de T063.
- **US5 (P2)**: depende de US2; executar após US4 para evitar conflito em `openapi.yaml`.

### Within Each User Story

- Contratos/domínio → migrations → serviços → endpoints → contrato OpenAPI → frontend → testes
  E2E/regressão.
- Migrations são aditivas e sequenciais; nenhuma migration aplicada (`V001`–`V021`) pode ser editada.
- Testes de aceitação são escritos na história que introduz o comportamento e devem falhar antes da
  implementação correspondente.
- Tasks de backfill (T025/T026) só começam após T002 (ADR-0010 aceito), T012 (schema) e T014
  (desenho do índice implementado).
- Nenhuma task combina migration + indexação/backfill + UI.

### Parallel Opportunities

- **Setup**: T002 e T003 (documentos diferentes).
- **Foundational**: T004, T009 e T010 podem rodar em paralelo; T005 depende de T004; T006→T007→T008
  são sequenciais.
- **US1**: T011 e T012 podem rodar em paralelo; T015 e T016 podem rodar em paralelo; T030 e T031 podem
  rodar em paralelo após T029. T021/T022/T023 editam arquivos diferentes, mas **não** devem ser
  marcadas [P] porque compartilham o índice e o pipeline de importação/correção.
- **US2**: T036 e T037 são sequenciais; T039/T040/T041 podem ser conduzidas por pessoas diferentes
  somente após T038, mas não editar `openapi.yaml` ao mesmo tempo. T044 (KeyRotation) pode rodar em
  paralelo com T042/T043.
- **US3**: T058 (API client) e T059 (seleção) são sequenciais por dependência de contrato; T060/T061
  são sequenciais.
- **US4**: T064→T065→T066 são sequenciais; T073→T074→T075 são sequenciais.
- **US5**: T077→T078→T079 são sequenciais; T082→T083 são sequenciais.
- **Polish**: T085/T086 podem rodar em paralelo (backend/frontend); T088/T089 dependem de T081/T084.

---

## Parallel Example: User Story 1

```bash
# Contratos de indexação e schema (após T002/T008/T009/T010):
Task: "T011 Estender IndexHmacService com searchToken"
Task: "T012 Criar V025 transaction_search_token e index_state"

# Serviços independentes (após T012/T009/T010/T004):
Task: "T015 Criar SearchQueryParser e SearchRateLimiter"
Task: "T016 Criar SearchIndexStateService e cobertura"

# Frontend após contrato T029:
Task: "T030 Atualizar filters.ts, API client, query keys e invalidation"
Task: "T031 Criar TransactionRow com hierarquia de cinco campos"
```

## Parallel Example: User Story 4

```bash
# Após T064 (entidade de regra):
Task: "T065 Criar LocalCategorizationService determinístico"
Task: "T066 Criar CategorizationRuleService com validação/CRUD"

# Após T070 (contrato) e T068 (preview/revert):
Task: "T073 Criar CategorizationRulesPage, RuleFormDialog, rota e link"
Task: "T074 Criar RulePreviewDialog com conflitos/protegidos"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Concluir Setup e Foundational (T001–T010).
2. Concluir US1 (T011–T035).
3. **PARAR e VALIDAR**: busca global fora da página, acentos/caixa/múltiplos termos/prefixo,
   filtros, contagem/cobertura, URL, isolamento A/B e ausência de texto puro.
4. Demonstrar a busca global; a lista atual continua funcionando sem `q`.

### P1 Completo (US1 + US2)

1. Adicionar US2 (T036–T050): correção rápida, proveniência, histórico e proteção de override.
2. Validar reimportação e `FLOW-RECONCILE` sem sobrescrever categoria.
3. Demonstrar correção em 3 interações e detalhe explicável.

### Incremental Delivery

1. US1 → busca global (MVP).
2. US2 → correção/proveniência.
3. US3 → lotes com preview/undo.
4. US4 → regras locais determinísticas.
5. US5 → reconciliação contextual.
6. Polish → regressões, acessibilidade, screenshots, documentação e auditoria.

### Parallel Team Strategy

- Uma pessoa conclui Setup/Foundational.
- Depois do Foundational: US1 backend e frontend podem avançar em paralelo somente após o contrato
  T029; a página `TransactionsPage` deve ter um único dono até T035.
- US2 backend pode começar após T029, mas US2 frontend só após T035 para não conflitar em
  `TransactionsPage`/`TransactionRow`.
- US3, US4 e US5 são sequenciais por dependência de contrato/serviço; dentro de cada história, testes
  de arquivos distintos podem rodar em paralelo.

---

## Notes

- `[P]` só aparece em tarefas com arquivos diferentes e sem dependência de tarefa incompleta.
- `KF-001`–`KF-003` são falhas preexistentes de `InvoiceIT`; não são regressão da F04 e não devem ser
  “corrigidas” silenciosamente. Compare o teste individual no estado atual.
- Nenhuma fixture, log, screenshot ou documentação pode conter descrição, merchant, valor, termo de
  busca, credencial, token, Item ID integral ou PII real. Use dados sintéticos.
- Nenhuma task adiciona IA remota, enriquecimento pago, serviço externo de busca, orçamento (`F06`),
  recorrências (`F07`), webhooks (`F08`) ou mudanças de fatura (`F05`).
- A baseline é snapshot de 2026-11-22; o código atual prevalece quanto ao estado presente. Atualize
  evidência apenas quando relevante, sem sobrescrever o snapshot histórico.
- O backend é a autoridade de valores, sinais, moedas, contagem, cobertura, diferenças e aplicação de
  lote; o frontend apenas formata e coleta intenções.

---

## Cobertura de Requisitos (auditoria)

| Requisitos | Tasks principais |
| --- | --- |
| FR-001–FR-021 (busca global) | T011–T035 |
| FR-022–FR-034 (correção/proveniência) | T036–T050, T065, T068 (sugestão read-only) |
| FR-035–FR-048 (lote/semelhantes/undo) | T051–T063 |
| FR-049–FR-063 (regras locais) | T064–T076 |
| FR-064–FR-076 (reconciliação) | T077–T084 |
| FR-077–FR-092 (índice/segurança/isolamento) | T011–T034, T044, T072, T089 |
| FR-093–FR-104 (integridade financeira) | T039–T041, T046, T053–T054, T057, T067–T068, T079, T088 |
| FR-105–FR-110 (hierarquia/UI/acessibilidade) | T031–T033, T043, T045, T048, T059–T062, T082–T083, T087 |
| FR-111–FR-116 (contrato/ops/docs/escopo) | T028–T029, T045, T056, T070, T080, T090–T091 |
| US1 AC1–AC7 | T017–T018, T020, T032–T035 |
| US2 AC1–AC6 | T041–T043, T046–T050 |
| US3 AC1–AC8 | T052–T054, T057, T060–T063 |
| US4 AC1–AC8 | T065–T068, T071, T073–T076 |
| US5 AC1–AC7 | T078–T079, T081–T084 |
| SC-001–SC-005 | T017–T020, T027, T034–T035 |
| SC-006–SC-009 | T046–T050, T057, T062–T063, T071, T075–T076 |
| SC-010–SC-014 | T053–T054, T057, T079, T081, T084, T088 |
| SC-015–SC-020 | T024–T026, T034, T057, T062, T081–T084, T087, T092 |

---

## Phase 9: Convergence

- [X] T093 [CRITICAL] [US4] [BE] Impedir que regras apliquem categoria inativa ou incompatível com a natureza financeira na importação: `LocalCategorizationService.winningRule/resolve` deve exigir categoria ativa e o `TransactionImportService` deve aplicar `CategoryNatureGuard` antes de aceitar `USER_RULE`, para que transferência/pagamento de fatura nunca vire receita/despesa; cobrir regra sem `transactionType` que casa transferência, categoria desativada após a regra e desativação em `CategoryService.deactivate` em `CategorizationRuleIT`/`FinalFinancialRulesIT` per FR-059, FR-051, INV-FIN-003, Constitution II (contradicts)

- [X] T094 [CRITICAL] [US4] [BE] Corrigir a proveniência e a reversão de regras/lotes: ao aplicar lote `mode=RULE`, gravar `USER_RULE` com `category_rule_id`/`category_rule_version` em vez de `USER_OVERRIDE`; no `CategoryBatchService.undo`, restaurar origem/regra/versão anteriores; em `CategorizationRuleService.revert`, restaurar a classificação anterior (não apenas `null`), publicar `TransactionFinancialChangedEvent`, preservar overrides posteriores e manter o histórico explicável; ajustar `CategorizationBatchIT`/`CategorizationRuleIT` para provar apply→revert e undo sem override manual per FR-056, FR-058, US4/AC6, Constitution X (contradicts)

- [X] T095 [CRITICAL] [US3/US4] [BE/FE] Aplicar idempotência real aos novos caminhos de escrita: incluir `transactions/category-batches/preview|apply|undo` e `categorization-rules` (`POST`, `PATCH`, `DELETE`, preview, revert) no `IdempotencyFilter` e em `usesIdempotency`, enviar `Idempotency-Key` pelo cliente e repetir com a mesma resposta; tornar a correção de categoria repetida com novo key um no-op de sucesso sem duplicar histórico; cobrir `IdempotencyIT`, `CategorizationBatchIT` e `CategorizationRuleIT` per FR-113, FR-033, T053, T066, Constitution X (missing)

- [X] T096 [CRITICAL] [QA] Atualizar `client/screenshots/captures.ts` e `client/screenshots/mockApi.ts` e executar o harness para busca com resultados/parcial/vazio/erro, detalhe com proveniência, preview de lote, preview de regra e reconciliação, nos viewports 360/390/768/1024/1280/1440, claro/escuro, com dados sintéticos e axe per T087, SC-017, Constitution XIII (missing)

- [X] T097 [US3] [BE/FE] Fazer `ALL_FILTER` respeitar exatamente o filtro atual: incluir `q`, `prefix`, `uncategorized` e `minAmount`/`maxAmount` no `CategoryBatchPreviewRequest` e na consulta, e expor contagem para “Selecionar todos os N” também fora da busca; limpar ou validar a seleção ao mudar filtros para que o lote nunca alcance linhas fora do filtro/seleção; testar seleção após troca de filtro e lote com termo ativo per FR-035, FR-044, US3/AC5 (contradicts)

- [X] T098 [US1] [BE] Aplicar `uncategorized` e `currency` na lista normal quando `q` estiver ausente (validando moeda ISO-4217), mantendo chips e comportamento dos demais filtros; estender `TransactionSearchIT` e `Transactions.test.tsx` para provar que “sem categoria” e moeda filtram sem termo per FR-003, FR-018, FR-106 (contradicts)

- [X] T099 [US3] [BE/FE] Completar preview e resultado de lote: devolver lista paginada completa com `nextCursor`, categoria/origem anteriores, campos afetados, moedas/status/naturezas agrupados no backend, protegidos e incompatíveis com motivo; após aplicar, reportar sucesso/ignorados/falhas por transação e permitir repetir apenas os falhos; garantir que falha por item não deixe a transação em rollback-only; cobrir multi-moeda, limite de 10.000 e falha parcial em `CategorizationBatchIT`/`BatchPreviewDialog.test.tsx` per FR-036, FR-041, FR-045, US3/AC1, AC3, AC7, SC-007 (partial)

- [X] T100 [US3] [BE/FE] Expor “Aplicar a transações semelhantes” no detalhe/linha/diálogo de correção, abrindo `BatchPreviewDialog` em `mode=SIMILAR` com a transação de referência e sem aplicar nada; garantir que o backend derive o conjunto completo por merchant/descrição normalizada + conta + tipo/direção ou retorne `BATCH_TOO_LARGE`, sem omissão silenciosa pelo teto de varredura; testar em `BatchPreviewDialog.test.tsx` e E2E per FR-040, US3/AC1, SC-006 (missing)

- [X] T101 [US4] [FE] Adicionar “Criar regra” no detalhe/diálogo de correção, abrindo `RuleFormDialog` pré-preenchido com condições determinísticas sugeridas (merchant/descrição, conta, tipo) e exigindo revisão/confirmação antes de ativar; não criar nem aplicar regra silenciosamente; testar em `RuleFormDialog.test.tsx` e E2E per FR-054, US4/AC1 (missing)

- [X] T102 [US2/US4] [BE/FE] Preencher `categoryRuleName` em `TransactionView` e `CategoryHistoryView`, carregando nomes em lote sem N+1, e mapear `BATCH`, `BATCH_UNDO` e `RULE_REVERT` para rótulos claros no histórico; testar em `TransactionDetailDrawer.test.tsx` e `TransactionCategoryProvenanceIT` per FR-027, FR-056, T043, T068 (partial)

- [X] T103 [US2] [BE/FE] Permitir informar e exibir um motivo opcional na correção de categoria: adicionar `reason` ao request/histórico, persistir de forma cifrada e auditável e mostrar no detalhe quando presente, sem alterar valor, status ou vínculo; testar em `TransactionCorrectionIT` e `TransactionDetailDrawer.test.tsx` per FR-024, US2/AC2 (partial)

- [X] T104 [US4] [BE/FE] Completar o dry-run de regra com conflitos (regras concorrentes e vencedor), lista completa paginada, protegidos, moedas/status/naturezas agrupados e quantidade/amostra; não usar apenas a amostra para afirmar moedas; testar `RulePreviewDialog.test.tsx` e `CategorizationRuleIT` per FR-055, US4/AC4 (partial)

- [X] T105 [US3] [BE/FE] Implementar inclusão explícita de transações com override manual no lote, com identificação individual na prévia (o padrão continua excluído); atualizar preview/apply, UI e testes per FR-039, US3/AC4 (missing)

- [X] T106 [US4] [FE] Preservar o estado ativo/inativo ao editar regra: remover `active: true` fixo do `RuleFormDialog`, expor/alternar estado com controle explícito e não reativar silenciosamente; testar edição de regra inativa per FR-050, FR-062 (contradicts)

- [X] T107 [US1] [FE] Exibir a data em cada linha e ampliar o alvo do checkbox de seleção para pelo menos 44 px no mobile (wrapper/label), mantendo a hierarquia FR-105 e a navegação por teclado; adicionar teste de componente/axe per FR-048, FR-105, FR-110, SC-017, Constitution XII (partial)

- [X] T108 [QA] Completar a cobertura obrigatória de lotes/regras: criar `CategorizationRulesPage.test.tsx` (carregamento/erro/criar/editar/desativar/reverter/teclado/axe), estender `categorization.spec.ts` com criação/edição de prioridade/conflito determinístico/desativação/categoria inativa e `CategorizationBatchIT` com `ALL_FILTER`, multi-moeda, limite, falha parcial e idempotência per T057, T063, T075, T076, SC-007, SC-009, Constitution XIII (missing)

- [X] T109 [QA] Estender `SearchIndexBackfillIT` para interromper/retomar o backfill pelo menos três vezes além da pausa explícita, provando 0 duplicatas/omissões, checkpoint retomável e progresso observável per T026, SC-015 (missing)

- [X] T110 [QA] Estender `BackupRestoreIT` para validar, após restore, `transaction_search_index_state.key_version`, cobertura `PARTIAL`/reconstrução quando a chave for incompatível e retorno a `FULL` só após reindexar per T024, FR-082 (missing)

- [X] T111 [QA] Estender `KeyRotationIT` para inserir e reconhecer `transaction.provider_category`, `categorization_rule.name` e `categorization_rule.matcher_value` após rotação, com assert de ausência de texto puro per T044, Constitution XIII (missing)

- [X] T112 [QA] Medir e registrar em `qa-evidence.md` a busca com até 3 termos em 10.000 transações (alvo ≤1 s/95%), preview de 10.000 candidatos (≤2 s), rate limit 30/min com `Retry-After`, `query-timeout=5s`/`SEARCH_TIMEOUT` e `SEARCH_TOO_BROAD`; incluir harness/benchmark reproduzível per T092, SC-002, SC-019 (missing)

---

## Phase 10: Convergence

- [X] T113 [CRITICAL] [BE] Incluir `transaction_correction.reason_enc` no `KeyRotationJob` como `Field("transaction_correction", "reason")`, estender `KeyRotationIT` para inserir, rotacionar e validar o motivo, e corrigir a evidência em `qa-evidence.md` para refletir o comportamento real per FR-079, FR-115, Constitution IV, Constitution XV (contradicts)

- [X] T114 [US4] [BE/FE] Corrigir a semântica de `CategoryBatchView.Conflict.winner`: calcular a regra vencedora real por candidato em vez de marcar a regra-alvo por definição, exibir no `RulePreviewDialog` qual regra venceu e por quê e quantos candidatos cada regra venceu; ajustar `CategorizationRuleIT`/`RulePreviewDialog.test.tsx` per FR-052, US4/AC2 (contradicts)

- [X] T115 [US4] [BE/FE] Exibir em `RulePreviewDialog` `appliedCount`/`failedCount`, protegidos e falhas por transação após o apply, com ação de repetir apenas os falhos usando o mesmo contrato de lote; testar apply parcial e retry per FR-041, US4/AC4 (partial)

- [X] T116 [US3] [BE/FE] Incluir `previousCategoryName` em `CategoryBatchView.Item` e exibir categoria/origem anteriores na prévia de lote (amostra e lista completa), sem N+1; atualizar `openapi.yaml`/`schema.d.ts` e testes per FR-036, plan: preview de lote (partial)

- [X] T117 [US3] [BE] Validar `type`, `status`, `origin` e `minAmount <= maxAmount` em `CategoryBatchService.filter` com `ValidationException`/`ProblemDetail` estável em vez de 500, cobrindo `ALL_FILTER` e `SIMILAR`; testar em `CategorizationBatchIT` per FR-003, FR-112 (partial)

- [X] T118 [US4] [FE] Tratar `rulesQuery.isError` em `CategorizationRulesPage` com `Alert` e ação de tentar novamente, e expor estado de carregamento acessível; testar erro/retry/axe per Constitution XII, SC-016 (partial)

- [X] T119 [US4] [BE] Evitar N+1 no preview `mode=RULE` carregando regras/categoria uma vez por preview e medir preview de 10.000 candidatos; estender `CategorizationBatchIT`/`SearchPerformanceIT` per plan: preview 10k ≤2s, FR-055 (partial)

---

## Phase 11: Convergence

- [X] T120 [US1] [BE/FE] Corrigir e cobrir a indisponibilidade do índice (FR-020): alinhar `SearchIndexStateService.recordFailure`/`coverage`, pois `recordFailure` grava `DEGRADED` mas `coverage` só retorna `UNAVAILABLE` para `FAILED`, deixando o 503 `SEARCH_INDEX_UNAVAILABLE` inalcançável pelo fluxo real; decidir o mapeamento (`DEGRADED` sem tokens → `UNAVAILABLE` ou gravar `FAILED`) e testá-lo. Em `TransactionSearchIT`, simular a falha do índice e exigir 503 `SEARCH_INDEX_UNAVAILABLE` (ou cobertura parcial explícita, conforme a decisão) sem lista vazia enganosa e sem ecoar o termo; em `Transactions.test.tsx`, simular o código e exigir o alerta “A busca está indisponível” e a ausência de lista vazia ou fallback local. per FR-020, FR-083, SC-016, US1/AC5 (contradicts)

- [X] T121 [US3] [BE] Cobrir o limite operacional do lote (FR-047): em `CategorizationBatchIT`, reduzir `CategorizationProperties.batchMaxCandidates` (ex.: 2) no teste e restaurar ao final, criar 3 candidatos e exigir 422 `BATCH_TOO_LARGE` com mensagem que orienta refinar filtros nos quatro modos de preview (`SELECTION`, `ALL_FILTER`, `SIMILAR` e `RULE`), sem persistir lote nem alterar categorias (o `apply` reutiliza o conjunto já limitado pelo preview). per FR-047, plan: limite de 10.000 candidatos, T099/T108 (partial)

- [X] T122 [US3] [BE] Provar o agrupamento multi-moeda da prévia (FR-045/SC-014): em `CategorizationBatchIT`, criar candidatos BRL e USD no mesmo conjunto (sem filtro de moeda) e exigir duas entradas em `currencies`, com contagem e total independentes por moeda, sem conversão nem soma cruzada; repetir no preview `RULE` e conferir que `BatchPreviewDialog` renderiza os dois grupos. per FR-045, SC-014, INV-FIN-016, RISK-005, T108 (partial)

- [X] T123 [US3] [BE] Provar falha parcial por item no apply (FR-041): em `CategorizationBatchIT`, após o preview, tornar uma transação incompatível via `jdbcTemplate` (ex.: `type='TRANSFER'` + `related_transaction_id`) sem alterar `version`, aplicar e exigir `status=PARTIAL`, `appliedCount>0`, `failedCount>0`, itens bem-sucedidos persistidos, falhos não revertidos e retry aplicando apenas os falhos. per FR-041, SC-007, T099/T108 (partial)

- [X] T124 [US1] [BE/FE] Cobrir `PENDING`/`SOURCE_REMOVED` na busca e o badge de estado (FR-011/SC-012): em `TransactionSearchIT` ou `SyncRecoveryIT`, importar duas compras, remover uma de forma conclusiva mantendo a outra viva, sincronizar e exigir que a removida continue indexada e seja encontrada por `q` com `status=SOURCE_REMOVED`; em `TransactionRow.test.tsx`, renderizar os dois estados e exigir badge e rótulo acessível. per FR-011, FR-084, SC-012 (partial)

- [X] T125 [US1] [BE] Cobrir a indexação do caminho de importação (FR-083): em `ImportIntegrityIT` (ou novo IT), importar transações via Pluggy e exigir que a busca por descrição as encontre imediatamente, sem depender do backfill, com cobertura real (`PARTIAL`/`UNKNOWN` até o backfill e `FULL` somente após conferir a contagem); a criação manual já coberta em `TransactionSearchIT` permanece como regressão. per FR-083, mandatory test “Importação, criação manual, exclusão e restauração mantêm índice e cobertura coerentes” (partial)

- [X] T126 [US3] [BE] Cobrir expiração de preview e da janela de desfazer (FR-042/FR-112): em `CategorizationBatchIT`, recuar `created_at`+`preview_expires_at` e `applied_at`+`undo_expires_at` via `jdbcTemplate` (mantendo as check constraints `preview_expires_at > created_at` e `undo_expires_at > applied_at`) e exigir 409 `BATCH_EXPIRED`/`BATCH_UNDO_EXPIRED` com códigos estáveis, sem alterar categorias. per FR-042, FR-112 (partial)

- [X] T127 [US1] [FE] Cobrir resposta obsoleta de busca (FR-010): em `Transactions.test.tsx`, usar respostas adiadas para `q=a` e `q=ab`, resolver `ab` antes de `a` e exigir que a lista e a URL permaneçam em `ab`, sem fallback local nem sobrescrita pelo resultado antigo. per FR-010 (partial)

- [X] T128 [US1] [BE] Cobrir `SEARCH_TOO_BROAD` na faixa de valor (FR-012/SC-019): em `TransactionSearchIT`, reduzir `SearchProperties.maxAmountScan` via bean de teste, criar candidatos acima do teto e exigir 422 `SEARCH_TOO_BROAD` sem ecoar termo nem valores; restaurar a propriedade ao final. per FR-012, SC-019, FR-092 (partial)

- [X] T129 [QA] Atualizar `plan.md` para refletir as migrations reais: listar `V026__categorization_convergence.sql` (versão da regra no lote, versão anterior no item e `reason_enc`) na seção de storage, no quadro da Constitution VI e no plano de testes, alinhando com `data-model.md`/`qa-evidence.md`; nenhuma alteração de código. per plan: migrations V022–V026, Constitution XV (contradicts)

## Phase 12: Convergence

- [X] T130 [HIGH] [US4] [BE] Corrigir `CategorizationRule.updateDefinition`/`CategorizationRuleService.update` para incrementar `definition_version` também quando `matcher_value` ou `priority` mudarem (comparar o valor decifrado antes de reencriptar), garantindo que um preview antigo retorne `BATCH_STALE` e que o detalhe exiba a versão aplicada real; cobrir edição de prioridade, matcher e apply após edição em `CategorizationRuleIT`/`CategorizationBatchIT` per FR-050, FR-052, FR-038, plan: versionamento de regra (partial)

- [X] T131 [HIGH] [US3/US4] [BE] Corrigir `CategoryBatchService.undo` para lotes `mode=RULE`: reconhecer `USER_RULE` com `category_rule_id`/versão do lote, restaurar categoria/origem/regra/versão anteriores, gravar `BATCH_UNDO` com proveniência correta e não marcar todos os itens como `UNDO_SKIPPED`; cobrir apply→undo de lote RULE e override manual posterior em `CategorizationBatchIT` per FR-042, US3/AC6, T094 (contradicts)

- [X] T132 [HIGH] [US2/US3] [BE] Versionar a desativação de categoria: incrementar `transaction.version` e `updated_at` no UPDATE de `CategoryService.deactivate` (reassociação e limpeza) para que um preview aberto falhe com `BATCH_STALE` em vez de sobrescrever a decisão `USER_OVERRIDE`; testar preview→desativação→apply em `CategorizationBatchIT`/`TransactionCategoryProvenanceIT` per FR-038, FR-039, INV-FIN-007, T040 (partial)

- [X] T133 [HIGH] [US3] [FE] Atualizar `BatchPreviewDialog`/`RulePreviewDialog` após apply, retry e undo: usar `apply.data`/`undo.data` e invalidar `categorizationBatchPreview`/`categorizationBatchItemsFull` para exibir `APPLIED`/`FAILED`/`IGNORED_PROTECTED` por item, resultado da reversão e nunca manter a lista em `PENDING`; cobrir em `BatchPreviewDialog.test.tsx`/`RulePreviewDialog.test.tsx` per FR-041, FR-042, US3/AC3, T099/T115 (partial)

- [X] T134 [MEDIUM] [US3] [BE/FE] Expor no payload da prévia `SIMILAR` e exibir no `BatchPreviewDialog` o critério determinístico (merchant/frase normalizada, conta e tipo/direção) e os campos/origem que serão alterados antes da confirmação; atualizar contrato e testes per FR-036, FR-040, US3/AC1, T060 (partial)

- [X] T135 [MEDIUM] [US1] [FE] Manter período, conta, categoria e tipo visíveis como filtros comuns fora do drawer (valor/origem/status podem permanecer no drawer), preservando chips, teclado e alvos de 44 px; ajustar `TransactionsPage`/`TransactionFiltersDrawer` e testes/axe per FR-106, T033 (partial)

- [X] T136 [MEDIUM] [US2/US4] [BE/FE] Completar o detalhe explicável: expor prioridade, condição correspondida e versão atual da regra aplicada, avisar quando a regra mudou desde a classificação, mostrar `categoryRuleName` nas entradas de histórico e ocultar sugestão redundante quando a transação já é `USER_OVERRIDE`/`USER_RULE`; atualizar `openapi.yaml`/`schema.d.ts` e testes per FR-027, FR-109, US2/AC6, US4/AC8, plan §7.2, T048/T102 (partial)

- [X] T137 [MEDIUM] [US1] [FE] Persistir e restaurar na URL a posição de paginação (cursor/página carregada) junto de `q` e filtros, para que recarregar, voltar e avançar restaure a mesma janela de resultados; testar com `useInfiniteQuery` e `Transactions.test.tsx` per US1/AC6, FR-009, T032 (partial)

- [X] T138 [MEDIUM] [US1/US3] [BE] Antes de aceitar `ALL_FILTER` com `q`, consultar `SearchIndexStateService.coverage` e recusar ou sinalizar cobertura `PARTIAL`/`UNKNOWN` na prévia (com código estável e cobertura no contrato), para não apresentar conjunto incompleto como exato; testar em `CategorizationBatchIT` per FR-017, FR-036, FR-038, T097/T100 (partial)

- [X] T139 [MEDIUM] [US1] [BE/FE] Não ignorar `q` quando `delta.search.query-enabled=false`: retornar erro/flag estável de busca indisponível e exibir alerta no cliente em vez de devolver a lista sem busca; adicionar teste de controller e `Transactions.test.tsx` per FR-020, plan: rollback por flag (contradicts)

- [X] T140 [MEDIUM] [US2] [FE] Exibir erro acionável com retry quando `GET /transactions/{id}` falhar no `TransactionDetailDrawer`, em vez de reutilizar silenciosamente o resumo da lista como detalhe completo; testar em `TransactionDetailDrawer.test.tsx` per Constitution XII, FR-107, SC-016 (partial)

- [X] T141 [LOW] [US2/US4] [BE] Eliminar o N+1 de `CategoryHistoryService`: carregar em lote os nomes de categoria e regra da página de histórico e usar os mapas ao montar `CategoryHistoryView`; estender `QueryBudgetIT`/`TransactionCategoryProvenanceIT` per plan: sem N+1, T102 (partial)

- [X] T142 [LOW] [US1] [BE] Marcar `PAUSED` após o lote quando `delta.search.backfill.enabled` for desligado (não apenas no shutdown via `pauseOwned`), preservando checkpoint e retomada; estender `SearchIndexBackfillIT` para o caminho de flag desligada per FR-081, T025/T026 (partial)

## Phase 13: Convergence

- [X] T143 [CRITICAL] [US2] [BE] Impedir que `CategoryService.update` (mudança de `kind`) e `CategoryService.deactivate` (reassociação) atribuam categoria `INCOME`/`EXPENSE` a transferência/pagamento de fatura: validar as transações afetadas e regras ativas com `CategoryNatureGuard`, recusar com `CATEGORY_NATURE_CONFLICT` sem alteração parcial e cobrir mudança de kind e desativação/reassociação em `TransactionCategoryProvenanceIT`/`FinalFinancialRulesIT` per FR-031, INV-FIN-003, Constitution II (contradicts)

- [X] T144 [HIGH] [US1] [BE] Corrigir a rotação do índice em `SearchIndexBackfillService.claimNextUser`/`processBatch`: não zerar checkpoint/processed a cada claim de `REBUILDING`, limpar `completed_at` ao sair de `COMPLETED`, tratar falha do claim e comprovar rotação real com histórico maior que um lote; estender `SearchIndexRotationIT`/`SearchIndexBackfillIT` per FR-082, SC-015, plan: §1.5, T024/T109 (contradicts)

- [X] T145 [HIGH] [US1] [BE] Remover tokens de versões antigas ao reindexar uma transação em `TransactionSearchTokenStore.replaceForTransaction`/`TransactionSearchIndexService.reindex`, para que correção de descrição durante rotação não continue casando com o texto anterior; cobrir em `SearchIndexRotationIT` per FR-083, FR-082, plan: §1.4 (partial)

- [X] T146 [HIGH] [US3/US4] [BE] Tornar a reaplicação de lote `mode=RULE` idempotente: em `CategoryBatchService.preview`/`apply`, tratar transação já `USER_RULE` com a mesma regra/versão/categoria como no-op/protegida e não gravar nova `transaction_correction`; testar reaplicação de preview/apply em `CategorizationRuleIT`/`CategorizationBatchIT` per FR-100, FR-061, Constitution X, T094/T131 (contradicts)

- [X] T147 [HIGH] [US4] [BE] Restaurar a classificação anterior exata em `CategorizationRuleService.revert`, usando o histórico/correção (`categorySourceBefore`, `oldCategoryId`, `previousRuleId/Version`) em vez de recalcular apenas provedor/default; preservar override/regra anterior e cobrir regra-sobre-regra e override explícito em `CategorizationRuleIT`/`CategorizationBatchIT` per FR-058, US4/AC6, T094 (partial)

- [X] T148 [HIGH] [US1] [FE] Não afirmar cobertura completa quando `coverage` não for `FULL`: substituir a descrição fixa “Busque em todo o histórico” em `TransactionsPage` por texto neutro/condicional e ajustar `Transactions.test.tsx`/`transactions-search.spec.ts` para `PARTIAL`/`UNKNOWN`/`UNAVAILABLE` per FR-017, FR-008, SC-016, T032 (contradicts)

- [X] T149 [MEDIUM] [US4] [BE/FE] Respeitar `active=false` na criação de regra: `CategorizationRuleService.create` deve aplicar o estado solicitado e contar o limite de 200 apenas para regras ativas; cobrir criação inativa em `CategorizationRuleIT`/`RuleFormDialog.test.tsx` per FR-050, FR-062, T106 (contradicts)

- [X] T150 [MEDIUM] [US1/US3] [FE] Unificar o modelo de seleção em `TransactionsPage`: refletir `selectAllResults` nos checkboxes, permitir desmarcar e sair do modo “todos”, limpar/validar a seleção em mudanças de filtro por URL/back-forward, expor “Selecionar todos os N” no cabeçalho e tratar a contagem com faixa de valor; testar seleção, troca de filtro e lote per FR-035, FR-044, FR-048, T097/T107 (partial)

- [X] T151 [MEDIUM] [US1] [FE] Restaurar paginação profunda em `TransactionsPage`: buscar sequencialmente até `requestedPage` em vez de parar após uma página, mantendo `page` na URL; adicionar teste com `page=3` per US1/AC6, FR-009, T137 (partial)

- [X] T152 [MEDIUM] [US1] [BE] Aceitar termos com fragmentos de 1 caractere gerados por pontuação: em `SearchQueryParser.parse`, descartar esses fragmentos quando houver termo válido e só retornar `SEARCH_TERM_TOO_SHORT` quando não restar termo válido; cobrir `d'Ávila`, `e-commerce` e `a/b` em `SearchQueryParserTest`/`SearchTextNormalizerTest` per FR-004, Edge Cases, T009/T015 (partial)

- [X] T153 [MEDIUM] [US1] [BE] Validar filtros de busca: exigir `minAmount <= maxAmount` também quando `q` está presente e validar moeda ISO-4217 real em `SearchQueryParser.validateFilters`/`TransactionSearchQueryService`, com erro 422 estável e sem ecoar dados; testar em `TransactionSearchIT`/`SearchQueryParserTest` per FR-003, FR-112, T015/T117 (partial)

- [X] T154 [MEDIUM] [US1] [BE] Fazer `SearchBackfillScheduler` chamar `runTick`/pause também quando `delta.search.backfill.enabled=false`, para marcar `PAUSED` sem depender de shutdown e alinhar o teste ao caminho do scheduler per FR-081, T142 (partial)

- [X] T155 [MEDIUM] [US1] [BE] Evitar loop infinito do backfill com descrição vazia/ilegível: em `TransactionSearchIndexService.reindex`/`SearchIndexBackfillService.processBatch`, não resetar checkpoint eternamente; marcar `DEGRADED`/`FAILED` com código sanitizado, preservar tokens e cobrir em `SearchIndexBackfillIT` per FR-081, FR-083, FR-084, T025/T026 (partial)

- [X] T156 [MEDIUM] [US2/US4] [BE] Alinhar as flags de rollback: `delta.categorization.enabled=false` deve bloquear correção inline e `revert` de regra conforme `docs/operations.md`, e `delta.search.query-enabled=false` deve bloquear `q` em preview de lote; testar os caminhos desabilitados per plan: Rollout/Rollback, T005/T139 (contradicts)

- [X] T157 [MEDIUM] [QA] Estender `BackupRestoreIT` para executar cobertura/backfill após restore com `key_version` incompatível, exigindo `PARTIAL`/`REBUILDING` e `FULL` somente após reindexar; corrigir a evidência de T110 em `qa-evidence.md` per FR-082, T110 (partial)

- [X] T158 [LOW] [US3/US4] [FE] Mapear `item.errorCode` de lote/regra para rótulos e motivos acessíveis em `BatchPreviewDialog`/`RulePreviewDialog` (por exemplo `CATEGORY_NATURE_CONFLICT`, `USER_OVERRIDE`, `RULE_CONFLICT`) e cobrir teclado/axe per FR-036, Constitution XII, T099/T104 (partial)

- [X] T159 [LOW] [DOC] Atualizar `specs/001-finance/contracts/openapi.yaml` (descrição com 75 paths/102 operações reais), resolver/documentar o warning de paths ambíguos `/transactions/{id}/category-history` vs `/transactions/category-batches/{id}` e corrigir `qa-evidence.md`; regenerar `schema.d.ts` e manter `openapi:check` limpo per FR-111, Constitution XV, T029 (contradicts)

## Phase 14: Convergence

- [X] T160 [CRITICAL] [US4] [BE] Impedir que a prévia de regra inclua override: em `CategoryBatchService.preview`, forçar `isProtected` quando `mode=RULE` e a transação for `USER_OVERRIDE` mesmo com `includeProtected=true` (ou recusar `includeProtected` em RULE), e em `apply` recusar item RULE cuja transação ainda seja `USER_OVERRIDE`; cobrir preview e apply com override explícito em `CategorizationRuleIT`/`CategorizationBatchIT` per FR-053, FR-039, INV-FIN-007, plan: §3 (contradicts)

- [X] T161 [HIGH] [US1] [BE] Tratar descrição válida sem tokens sem falhar importação nem resetar o backfill: em `TransactionSearchIndexService.reindex`, distinguir ciphertext ilegível (preservar tokens/registrar falha) de descrição legível vazia ou só pontuação (apagar tokens antigos e considerar indexada); em `SearchIndexBackfillService.processBatch`/`SearchIndexStateService.coverage`, não exigir token para contar a transação como processada/indexada; testar importação via Pluggy com descrição nula/vazia, criação manual com `...`, troca para descrição sem tokens e cobertura `FULL` sem loop em `SearchIndexBackfillIT`/`ImportIntegrityIT`/`TransactionSearchIT` per FR-081, FR-083, FR-084, FR-017, SC-015, T155 (partial)

- [X] T162 [HIGH] [US5] [BE] Adicionar guarda de unicidade na confirmação de correspondência: em `InternalMatchDecisionService.confirm`, recusar com código estável quando qualquer perna já participa de outro par `CONFIRMED`, sem alterar estado, e cobrir dois pares sobrepostos (inclusive inseridos por JDBC) em `InternalMatchIT`; avaliar constraint/índice que impeça a duplicidade no banco per FR-074, US5 (missing)

- [X] T163 [HIGH] [US4] [BE/FE] Tornar o conflito de regras explicável e determinístico: criar `LocalCategorizationServiceTest` cobrindo prioridade, especificidade e antiguidade em execuções repetidas, inclusive mesma prioridade/especificidade e desempate estável; expor no `CategoryBatchView.Conflict`/detalhe (ou em motivo textual do backend) a especificidade e o critério que fez a regra vencer, e exibir no `RulePreviewDialog` per FR-052, SC-009, T065/T071, mandatory test “Regras conflitantes resolvem por prioridade, especificidade e antiguidade” (partial)

- [X] T164 [MEDIUM] [US4] [FE] Preservar `matcherKind=null` ao editar regra: em `RuleFormDialog`, não substituir `null` por `'MERCHANT'` (`rule?.matcherKind ?? ... ?? 'MERCHANT'` faz regra conta/tipo ser salva sem condição textual e o backend recusar); permitir criar/editar regra apenas por conta/tipo e testar em `RuleFormDialog.test.tsx`/`CategorizationRuleIT` per FR-050, FR-062, T106/T149 (partial)

- [X] T165 [MEDIUM] [US3/US4] [FE] Manter a lista completa presa ao lote aplicado/desfeito: `BatchPreviewDialog`/`RulePreviewDialog` usam `preview.data.id` em `categorizationBatchItemsFull`, mas apply/undo invalidam a prévia e criam um novo lote; usar o id de `apply.data`/`undo.data`, invalidar `categorizationBatchItemsFull(result.id)` e impedir que o refetch da prévia troque a lista exibida; testar “Ver lista completa” após apply e undo com itens `APPLIED`/`REVERTED` em `BatchPreviewDialog.test.tsx`/`RulePreviewDialog.test.tsx` per FR-041, T133 (partial)

- [X] T166 [MEDIUM] [US2] [BE] Herdar a proveniência da categoria ao vincular reembolso/estorno importado: em `TransactionImportService.linkPendingRefunds`, copiar de `original` a categoria, `categorySource`, `categoryRuleId` e `categoryRuleVersion` quando o reembolso não tem override manual; cobrir reembolso importado antes da compra cujo original é `USER_OVERRIDE`/`USER_RULE` e conferir a origem no detalhe em `ImportIntegrityIT`/`TransactionCategoryProvenanceIT` per plan: §2, FR-027, FR-056, T039 (partial)

- [X] T167 [MEDIUM] [US3] [BE] Detectar decisões posteriores no desfazer de lote: `CategoryBatchService.undo` compara categoria/origem/regra, mas não a versão aplicada nem correções posteriores; registrar/verificar a versão aplicada (ou a última correção posterior) para não reverter categoria após um override/segundo lote que voltou à mesma categoria, mantendo `UNDO_SKIPPED`; cobrir em `CategorizationBatchIT` per FR-042, US3/AC6, plan: §4 (partial)

- [X] T168 [MEDIUM] [US1/US2] [FE] Exibir a moeda correta nos filtros e na correção: os chips mínimo/máximo de `TransactionsPage` usam `formatMoney(..., 'BRL')` e `TransactionFiltersDrawer`/`CorrectionDialog` rotulam “R$” mesmo com filtro `currency` USD ou transação USD; usar a moeda ativa/da transação ou rótulo neutro e testar USD nos componentes per FR-098, FR-106, INV-FIN-016 (partial)

- [X] T169 [MEDIUM] [US4] [BE/FE] Validar `matcherKind=TOKEN` como um único token: em `CategorizationRuleService.validate`, recusar valor normalizado com espaços ou com menos de 2 caracteres com código estável (`RULE_INVALID_MATCHER`) e orientar no `RuleFormDialog`; `LocalCategorizationService` compara com o conjunto de tokens e a regra atual nunca casaria; testar em `CategorizationRuleIT`/`RuleFormDialog.test.tsx` per FR-050 (partial)

- [X] T170 [MEDIUM] [US4] [FE] Completar os campos afetados na prévia de regra: `RulePreviewDialog` não exibe `batch.categoryName` nem `previousCategoryName`/origem anterior; mostrar categoria de destino, antes/depois e protegidos na amostra e na lista completa, sem N+1, per FR-036, FR-055, T104/T116 (partial)

- [X] T171 [LOW] [US4] [BE] Respeitar `max-active-rules=200` ao reativar/atualizar regra: `CategorizationRuleService.update`/`activate` chamam `rule.activate()` sem contar as ativas (somente `create` conta); bloquear com `RULE_TOO_MANY` quando a reativação exceder o limite e testar 200 ativas + inativa em `CategorizationRuleIT` per plan: scale/T066 (partial)

- [X] T172 [LOW] [US1] [FE] Tornar o rótulo acessível da busca condicional à cobertura: o `sr-only` “Buscar em todas as transações” em `TransactionsPage` contradiz `PARTIAL`/`UNKNOWN`/`REBUILDING`; usar rótulo neutro ou condicional e testar com `coverage` não-`FULL` em `Transactions.test.tsx`/axe per FR-008, FR-017, SC-016 (partial)

## Phase 15: Convergence

- [X] T173 [CRITICAL] [US2/US4] [BE] Ampliar `CategoryNatureGuard`/`CategoryMovementGuard` para reconhecer movimento interno confirmado (`internal_match CONFIRMED`/`reconciliationState=MATCHED`) mesmo quando as pernas continuam `DEBIT`/`CREDIT`, transferência importada resolvida para `TRANSFERENCIAS`/categoria de transferência e débito com descrição de pagamento de fatura; aplicar em `TransactionCorrectionService`, aplicação de regra no `TransactionImportService`, preview/apply de lote, `ManualTransactionService` e mudança de `kind`/reassociação/desativação de categoria; impedir `INCOME`/`EXPENSE` e impedir que mover uma categoria de transferência para `OTHER`/null remova a proteção. Cobrir par confirmado `DEBIT`/`CREDIT`, transferência importada “Same person transfer”, débito manual com descrição de fatura e `kind`→`OTHER`/reassociação em `TransactionCategoryProvenanceIT`/`InternalMatchIT`/`CategorizationRuleIT`/`CategorizationBatchIT`/`FinalFinancialRulesIT` per FR-031, FR-046, FR-096, INV-FIN-003, Constitution II (contradicts)

- [X] T174 [CRITICAL] [US4] [BE] Impedir que `TransactionImportService` reaplique regras locais a transações existentes `PROVIDER`/`DEFAULT_TAXONOMY` em sync/reimportação: avaliar `LocalCategorizationService` apenas para transações novas; qualquer aplicação retroativa deve passar por `category-batches` RULE com preview/confirmação e gravar `transaction_correction`. Cobrir regra criada/editada seguida de reimportação sem preview em `ImportIntegrityIT`/`CategorizationRuleIT` per FR-054, FR-055, FR-060, plan: §2 (contradicts)

- [X] T175 [HIGH] [US1] [BE] Garantir atomicidade entre persistência e índice na importação: envolver save+reindex em transação por transação (`TransactionTemplate`) ou reindexar no retry quando a transação estiver sem tokens; falha de indexação não pode deixar transação visível sem índice nem depender do backfill. Injetar falha do token store em `ImportIntegrityIT`/`TransactionSearchIT` e provar rollback/retry per FR-083, plan: §1.4 (partial)

- [X] T176 [HIGH] [US1] [BE] Distinguir descrição ausente de ciphertext ilegível em `TransactionSearchIndexService.reindex`: se `description_source` estiver ilegível, preservar tokens `SOURCE` existentes e registrar `DEGRADED`; se `description_effective` estiver ilegível com tokens existentes, registrar falha em vez de retornar silenciosamente; nunca apagar tokens por leitura falha. Testar ciphertext corrompido de source/effective em `SearchIndexBackfillIT`/`ImportIntegrityIT` per FR-083, FR-084, plan: §1.4 (partial)

- [X] T177 [HIGH] [US1] [BE] Fazer o backfill reparar estado `COMPLETED` na versão ativa com tokens faltantes: no claim/coverage, detectar `indexedCount < totalCount`/`processed_count < total_count` e marcar `DEGRADED`/`RUNNING` (ou incluir na cláusula de claim) para reindexar; provar com tokens removidos manualmente e com crash entre save e reindex per FR-081, FR-082, SC-015, docs/runbooks/restore.md (partial)

- [X] T178 [HIGH] [US1] [BE] Corrigir paginação por cursor na faixa de valor: aplicar a condição de cursor no SQL (como no caminho normal) ou comparar UUID na mesma ordem unsigned do PostgreSQL, em vez de `UUID.compareTo` signed em memória; testar datas iguais e UUIDs com bit alto em `TransactionSearchIT` per FR-013, FR-019 (contradicts)

- [X] T179 [HIGH] [US4] [BE] No `CategoryBatchService.apply` de `mode=RULE`, reavaliar a regra vencedora por item (ou versionar o conjunto de regras no preview) e recusar/marcar protegido quando a regra-alvo deixou de vencer após criação/edição de outra regra; retornar `BATCH_STALE`/`RULE_CONFLICT` sem aplicar. Cobrir regra de maior prioridade criada após o preview em `CategorizationRuleIT`/`CategorizationBatchIT` per FR-038, FR-051, FR-052, RISK-F04-05 (partial)

- [X] T180 [HIGH] [US1] [BE] Detectar key ring incompatível após restore mesmo com o mesmo `key_version`: persistir um fingerprint não sensível da chave de índice por versão (ex.: HMAC de sentinela) no estado/metadados (nova migration aditiva se necessário) e comparar no startup/coverage; divergência → `REBUILDING`/reindex antes de `FULL`. Cobrir restore com mesmo número de versão e material diferente em `BackupRestoreIT`, incluindo uma busca real após restore per FR-082 (missing)

- [X] T181 [HIGH] [US4] [BE] Fazer `SalaryCategoryBackfillService`/`CardPaymentCategoryBackfillService` pularem `category_source` `USER_RULE`/`USER_OVERRIDE` (não apenas `edited_fields`) e registrarem auditoria/histórico da alteração; cobrir crédito de salário classificado por regra e override legado em `TransactionCategoryProvenanceIT`/`CategorizationRuleIT` per FR-051, INV-FIN-007, plan: §2 (contradicts)

- [X] T182 [MEDIUM] [US4] [BE/FE] Corrigir o ciclo de vida da regra: permitir desativar/editar uma regra mesmo com categoria de destino inativa (validar categoria só ao ativar/aplicar), validar categoria/natureza ao reativar e refletir o estado corretamente na UI; testar `PATCH active=false` após desativação da categoria, reativação com categoria inválida e teclado/axe per FR-057, FR-062 (partial)

- [X] T183 [MEDIUM] [US3] [BE] Garantir isolamento por item no apply: usar savepoint/`REQUIRES_NEW`/transação por item para que falha de persistência de um registro não marque o lote inteiro rollback-only, e preservar o código estável (`CATEGORY_NATURE_CONFLICT`, `CATEGORY_INACTIVE` etc.) em `errorCode`; testar falha de persistência e natureza em `CategorizationBatchIT` per FR-041, T099 (partial)

- [X] T184 [MEDIUM] [US3] [BE] Excluir `SOURCE_REMOVED` dos candidatos e do apply em todos os modos de lote (`SELECTION`, `ALL_FILTER`, `SIMILAR`, `RULE`), conforme contrato; testar preview/apply com transação removida per FR-036, contracts/categorization.md §2.5 (contradicts)

- [X] T185 [MEDIUM] [US3] [BE/FE] Expor na prévia os campos afetados (categoria/origem) e as naturezas das categorias (`INCOME`/`EXPENSE`/`TRANSFER`/`OTHER`) além de moedas/status, no DTO/contrato e em `BatchPreviewDialog`/`RulePreviewDialog`; testar per FR-036, T134 (partial)

- [X] T186 [MEDIUM] [US4] [BE/FE] Corrigir `CategoryBatchService.winnerReason`/`Conflict` para explicar a vitória em relação aos competidores do mesmo candidato: regra única que casa, prioridade, especificidade, antiguidade e `id`; não comparar com vencedores de outros candidatos. Testar repetidamente e exibir no `RulePreviewDialog` per FR-052, SC-009 (partial)

- [X] T187 [MEDIUM] [US1] [BE] Fazer `SearchProperties.max-prefix-length`, `min-term-length` e `max-term-length` valerem no normalizador, indexação e consulta (ou remover/documentar como não configuráveis), mantendo defaults 20/2/64; testar alteração de propriedades per plan: §1.5, docs/operations.md (partial)

- [X] T188 [MEDIUM] [US1] [BE] Adicionar métricas `delta.search.backfill.*` (lotes, transações processadas, falhas, duração e status de cobertura) via `MeterRegistry`, sem termo/descrição/valor/HMAC; atualizar runbook e evidência. Testar nomes/tags e ausência de dados sensíveis per plan: §1.5, FR-081, Constitution XIV (missing)

- [X] T189 [MEDIUM] [US1] [FE] Corrigir `TransactionFiltersDrawer` para manter categoria e “sem categoria” mutuamente exclusivos: selecionar categoria limpa `uncategorized` e vice-versa, refletindo no chip/URL; adicionar teste de componente/axe per FR-018, FR-106, US1/AC2 (partial)

- [X] T190 [MEDIUM] [US1] [FE] Preservar a posição de paginação no histórico do navegador: “Carregar mais” deve usar push (ou history state) para que Back/Forward restaure a página anterior, mantendo `q`/filtros; testar `page=2`→Back per FR-009, US1/AC6 (contradicts)

- [X] T191 [MEDIUM] [US2] [FE] Sincronizar `CategoryQuickEdit` quando `transaction.categoryId` mudar (ex.: após reverter no detalhe/invalidação), para que o select não mostre/reaplique a categoria antiga; testar reverter→select→salvar per FR-029, FR-042 (partial)

- [X] T192 [MEDIUM] [US5] [FE] Completar a fila de reconciliação: paginar além dos 50 (cursor/`hasMore`), exibir `differenceDays` também quando as moedas diferem e anunciar sucesso de confirmar/rejeitar com `role=status`; testar per FR-064, FR-065, FR-069, SC-010, SC-016, SC-020 (partial)

- [X] T193 [MEDIUM] [US5] [BE] Adicionar garantia no banco de que uma transação só participa de um par `CONFIRMED` (índices únicos parciais por perna ou tabela/lock de pernas confirmadas), mantendo o 422 `MATCH_INCOMPATIBLE`; testar duas confirmações concorrentes/sobrepostas em `InternalMatchIT` e `MigrationIT` per FR-074 (partial)

- [X] T194 [LOW] [US1] [FE] Tornar o estado de erro da busca acionável (botão “Tentar novamente”/refetch, incluindo 429 com `Retry-After`), ajustar o texto vazio para `PARTIAL`/`UNKNOWN`/`REBUILDING`/`UNAVAILABLE` e não exibir “0 resultado(s)” durante o carregamento; testar em `Transactions.test.tsx`/E2E per FR-008, FR-010, FR-017, FR-020, SC-016 (partial)

- [X] T195 [LOW] [DOC] Alinhar contrato e documentação ao comportamento real: descrição de `TransactionPage.total` (não nulo também na lista/faixa), migrations `V022`–`V027` no `docs/review-checklist.md` e menções a `delta.search.backfill.*`; regenerar `schema.d.ts` e manter `openapi:check` limpo per FR-111, Constitution VII, Constitution XV (contradicts)

- [X] T196 [LOW] [QA] Ampliar evidência de acessibilidade: incluir `/categories/rules` e os drawers/dialogs `TransactionDetailDrawer`, `CorrectionDialog`, `BatchPreviewDialog`, `RulePreviewDialog` e `TransactionFiltersDrawer` na auditoria axe/teclado, com portais auditados (não apenas o container) e viewports 360/390/768/1024/1280/1440; corrigir achados per FR-048, FR-110, SC-017 (missing)

- [X] T197 [LOW] [QA] Completar evidência de aceitação: teste HTTP de 429 + `Retry-After` na busca, `SEARCH_TIMEOUT`, `PARTIAL` intermediário do backfill e busca real após restore; atualizar `qa-evidence.md` per FR-014, SC-015, SC-019, FR-082 (missing)

## Phase 16: Convergence

- [X] T198 [CRITICAL] [US2/US3/US4] [BE] Impedir que limpar a categoria ou trocá-la para `OTHER`/null remova a proteção de transferência interna/pagamento de fatura: `CategoryNatureGuard`/`CategoryMovementGuard` devem reconhecer a natureza histórica (categoria `TRANSFER` atual, `providerCategory` canônico, `reconciliationState=MATCHED`, tipo/descrição) em `TransactionCorrectionService.clearCategory`/mudança para `OTHER`, no preview/apply de lote, na aplicação de regra em `TransactionImportService` e em `CategoryService.deactivate` sem destino, recusando a operação ou mantendo um marcador durável que impeça uma correção/lote/regra posterior de atribuir `INCOME`/`EXPENSE` sem reconciliação; cobrir transferência importada “Same person transfer” (`DEBIT`/`CREDIT`) e desativação sem reassociação em `TransactionCategoryProvenanceIT`/`CategorizationBatchIT`/`CategorizationRuleIT`/`InternalMatchIT` per FR-031, FR-096, INV-FIN-003, Constitution II, T143, T173 (contradicts)

- [X] T199 [HIGH] [US3] [BE] Isolar a aplicação de cada item do lote em transação/savepoint próprio (ou `TransactionTemplate`/`REQUIRES_NEW`) e persistir o resultado do item fora da transação que falhou, para que falha de persistência/optimistic lock em um registro não marque o lote inteiro rollback-only nem reverta itens já aplicados; divergência concorrente deve resultar em `FAILED` com código estável ou `BATCH_STALE` explícito, nunca em 500 com perda do resultado parcial; testar falha de persistência/concorrência entre preview e apply em `CategorizationBatchIT` per FR-038, FR-041, SC-007, T183 (partial)

- [X] T200 [HIGH] [US5] [BE] Revalidar no `InternalMatchDecisionService.confirm` as duas pernas recarregadas contra os critérios vigentes da sugestão (contas distintas, sinais opostos, mesma moeda, janela e tolerância) e recusar `MATCH_INCOMPATIBLE` sem alterar match/transações quando a sugestão ficou obsoleta por sync ou edição; cobrir alteração de valor/data/sinal entre sugestão e confirmação em `InternalMatchIT` per FR-068, FR-069, FR-073, US5/AC5 (partial)

- [X] T201 [MEDIUM] [US1/US3] [BE] Aplicar o `SearchRateLimiter` também ao preview `ALL_FILTER` com `q`, retornando 429 `SEARCH_RATE_LIMITED` com `Retry-After` e sem criar lote, para que a busca via lote não contorne o limite de frequência; cobrir em `CategorizationBatchIT`/`TransactionSearchIT` per FR-092, FR-014, plan: §1.5 (partial)

- [X] T202 [LOW] [DOC] Atualizar a documentação de operação/evidência para o estado real: `docs/operations.md` (idempotência de lotes/regras, migrations `V022`–`V028` e baseline), `quickstart.md` (`V001`–`V028`) e `qa-evidence.md` (migrations `V022`–`V028`), mantendo `docs/review-checklist.md` coerente e sem prometer cobertura antiga per FR-115, Constitution XV, T195 (contradicts)

- [X] T203 [LOW] [US1] [FE] Usar rótulo acessível neutro na busca quando `coverage` ainda não foi confirmada (`null`), além de `PARTIAL`/`UNKNOWN`/`REBUILDING`/`UNAVAILABLE`, para não prometer “todas as transações” antes de conhecer a cobertura; adicionar caso em `Transactions.test.tsx`/axe per FR-008, FR-017, SC-016, T172 (partial)

- [X] T204 [LOW] [US5] [FE] Adicionar ação “Tentar novamente”/refetch e anúncio acessível ao erro do drawer de transação da reconciliação, em vez de apenas exibir a mensagem; testar em `ReconciliationPage.test.tsx` per Constitution XII, FR-064, SC-016, T082 (partial)
