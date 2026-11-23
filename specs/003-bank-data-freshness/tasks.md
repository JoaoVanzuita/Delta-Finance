# Tasks: F01 — Semântica de atualização e qualidade dos dados bancários

**Input**: Design documents from `specs/003-bank-data-freshness/`

**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/connection-quality.md`, `quickstart.md`

**Tests**: Required. A F01 altera semântica visível, contrato e persistência; cada
história inclui testes unitários, de integração, contrato e/ou frontend na própria
fase. Não concentrar toda a validação no Polish.

**Organization**: Tasks are grouped by user story to enable independent
implementation and testing. Nenhuma task está concluída; este arquivo apenas
gera o plano executável.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: `[US1]`–`[US5]` para fases de história; Setup/Foundational/Polish não usam label de história
- Tags de camada: `[BE]`, `[FE]`, `[DB]`, `[UX]`, `[QA]`, `[DOC]`
- Todo task cita requisito/AC e caminho de arquivo confirmado no repositório

## Path Conventions

- Backend: `server/src/main/java/com/deltafinance/...`
- Backend tests: `server/src/test/java/com/deltafinance/...`
- Migrations: `server/src/main/resources/db/migration/`
- Frontend: `client/src/...`
- Frontend tests: `client/src/features/integration/__tests__/...`
- E2E: `client/e2e/...`
- Contrato: `specs/001-finance/contracts/openapi.yaml`
- Documentação da feature: `specs/003-bank-data-freshness/...`

## Baseline traceability

Snapshot: `specs/002-baseline-inventory/baseline/`, commit
`a6eef76310483596b8be504a909191811ec31b50`, 2026-11-22. A branch corrente
(`feature/roadmap-f01-bank-freshness`, commit `e681036`) foi rechecada em
2026-11-23: última migration `V019` (`V020` é a próxima livre), OpenAPI com 64
paths/87 operações, `PluggyItem` já expõe `lastUpdatedAt`,
`resourcesCollectedAt`, `products`, `hasResourcesPendingAuthorization` e
`nextAutoSyncAt`, e `SyncStateService` já classifica ação/erro. `T001` registra
a confirmação datada em `research.md`.

| ID | Relação com a F01 | Tasks |
| --- | --- | --- |
| `INV-003` | `SyncStateService` e fundações transversais de erro/auditoria reutilizados; a F01 não cria segundo mecanismo de estado | `T011`, `T019`, `T037` |
| `INV-004` | `FinancialAccount.lastSyncAt` é importação local, não origem | `T007`, `T019`, `T024` |
| `INV-007` | Conexões, fila durável e scheduler; fluxo e janelas preservados | `T019`, `T044`, `T066` |
| `INV-008` | Credenciais, cache, rate limit e cliente HTTP; a cobertura usa o mesmo cliente | `T014`, `T065` |
| `INV-031` | OpenAPI 3.1 com 64 paths/87 operações | `T021`, `T029`, `T038` |
| `FLOW-SYNC-CONNECTION` | Enfileiramento, importação, idempotência, retry e recuperação | `T013`, `T019`, `T026`, `T044`, `T045` |
| `FLOW-RECONCILE` | Janela histórica mensal de 12 meses; apenas provar que não muda (não é frescor) | `T066` |
| `INV-FIN-018` | Última sincronização relevante é local e por filtro | `T016`, `T020`, `T037` |
| `INV-FIN-019` | Falha isolada; dados já importados permanecem | `T044`, `T045`, `T046`, `T047` |
| `INV-FIN-020` | Rate limit/backoff e reprocessamento idempotente | `T012`, `T042`, `T046` |
| `INV-FIN-022` | Ausência em leitura completa não apaga histórico | `T009`, `T010`, `T014`, `T026`, `T031` |
| `INV-FIN-023` | Falha de investimentos não interrompe contas/cartões/transações | `T015` |
| `INV-FIN-025`/`INV-FIN-026` | Campos sensíveis cifrados; sem segredo/PII em log/erro/export | `T002`, `T057`, `T059` |
| roadmap `INV-02`/`INV-03` | Payload real e semântica de `lastUpdatedAt` pendentes (não confundir com `INV-003`) | `T002`, `T003` |
| `G1` | Preservar sync/reconciliação | `T019`, `T026`, `T044`, `T045` |
| `G3` | Preservar importação/idempotência/`PluggyStub` | `T002`, `T014`, `T026` |
| `G4` | Migrations imutáveis | `T004`, `T018` |
| `G5` | Isolamento por usuário | `T008`, `T016`, `T028`, `T057` |
| `G6` | Proteção de dados e segredos | `T002`, `T014`, `T057`, `T059` |
| `G7` | Contrato OpenAPI explícito | `T021`, `T029`, `T038` |
| `G8` | Evidência antes de reescrita | `T003`, `T015`, `T044` |
| `G9` | Snapshot datado | `T001`, `T003`, `T055`, `T056`, `T060` |
| `KF-001`–`KF-003` | Falhas preexistentes em `InvoiceIT` | `T060`, cobertas por `EXC-F01-001` |
| `QA-001` | Snapshot de `./mvnw verify` | `T060` |

## State mapping requested → API/spec

A política deriva os códigos internos solicitados e os expõe na API usando os
estados finais da spec (sem criar um segundo enum de conexão):

| Código solicitado | Estado API/spec | Observação |
| --- | --- | --- |
| `CURRENT` | `UPDATED` | “Provedor atualizado”/sincronização recente; não é origem bancária. |
| `WAITING_PROVIDER` | `POSSIBLY_OUTDATED` | Provedor sincronizou fora da cadência. |
| `LOCAL_IMPORT_PENDING` | `IMPORT_PENDING` | Job ativo de sync/reconciliação. |
| `PARTIAL` | `PARTIAL` | Importação/cobertura parcial. |
| `ACTION_REQUIRED` | `ACTION_REQUIRED` | Consentimento/autorização/credencial/Item. |
| `CONSENT_EXPIRED` | `ACTION_REQUIRED` + `reasonCode=CONSENT_EXPIRED` | Consentimento é condição de ação, não um novo `ConnectionStatus`. |
| `PROVIDER_ERROR` | `TEMPORARY_ERROR` + reason do provedor | Rate limit/timeout/indisponibilidade. |
| `UNKNOWN` | `UNKNOWN` | Evidência insuficiente; exige `reasonCode` (`PROVIDER_TIMESTAMP_MISSING`, `PROVIDER_TIMESTAMP_IN_FUTURE`, `COVERAGE_UNKNOWN` ou `NOT_YET_VERIFIED`). |
| — | `NO_DATA` | Estado adicional da spec para última conclusão `EMPTY`. |

`T011`/`T037` devem documentar e testar esse mapeamento; a UI usa os rótulos da
spec.

## Terminologia do prompt → modelo

O prompt de F01 cita `metadataObservedAt`; o modelo, o contrato e o plano
confirmados usam `metadata_checked_at`/`metadataCheckedAt` para o instante da
consulta bem-sucedida do Item (`GET /items/{id}`). Não criar coluna
`metadata_observed_at`: `T004`, `T007` e `T019` usam o nome canônico. O mesmo vale
para `metadataObservedAt` em texto de UI: o rótulo exibido continua “Consulta do
Delta”.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: preparar evidência, fixtures e controles antes de codar.

- [X] T001 [P] [DOC] Reconfirmar branch, commit, última migration (`V019`, próxima livre `V020`), contagem de paths/operações do OpenAPI (baseline 64/87), campos de `PluggyItem` e rótulos atuais de `ConnectionsList`/`SyncStatusPanel`; registrar a checagem datada em `specs/003-bank-data-freshness/research.md`. Requisitos: FR-001/FR-006; baseline `INV-031`, `G9`; critério: nota contém commit/data, próxima migration e nenhuma premissa não confirmada.
- [X] T002 [P] [QA] Estender `PluggyStub` em `server/src/test/java/com/deltafinance/support/PluggyStub.java` para controlar `lastUpdatedAt`, `nextAutoSyncAt`, `resourcesCollectedAt`, `hasResourcesPendingAuthorization`, `products`, `institutionName` e `consentExpiresAt`, lista genérica de recursos (ACCOUNT/CREDIT_CARD_ACCOUNT/tipos de investimento), estados `AVAILABLE`/`PENDING_AUTHORISATION`/`UNAVAILABLE`/`TEMPORARILY_UNAVAILABLE`, página vazia/truncada, campos presentes/ausentes/incompletos e timestamps nulos. Incluir cenários em que `consentExpiresAt`/`nextAutoSyncAt`/`institutionName` vêm ausentes depois de já terem sido conhecidos, para testar preservação (`T017`/`T046`). Requisitos: FR-002/FR-012; baseline `G3`, `G6`, roadmap `INV-02`/`INV-03`; critério: fixtures sanitizadas cobrem presente/ausente/parcial/nulo sem PII nem payload bruto.
- [X] T003 [DOC] Validar em execução real do Item proxy Meu Pluggy a presença/semântica de `lastUpdatedAt`, `resourcesCollectedAt`, `nextAutoSyncAt` e recursos; registrar payload sanitizado e fallback em `specs/003-bank-data-freshness/research.md` e `docs/runbooks/pluggy-acceptance.md`. Se não houver acesso, registrar a limitação e o comportamento `UNKNOWN`. Depende de T001 porque ambos editam `research.md`. Requisitos: FR-003/FR-005/FR-012; baseline roadmap `INV-02`/`INV-03`, `G8`, `G9`; critério: evidência datada ou fallback explícito, sem declarar semântica bancária não comprovada.

**Checkpoint**: fixtures e evidência preparadas; nenhuma premissa de provedor tratada como fato.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: modelo, persistência e serviços compartilhados que bloqueiam todas as histórias.

**⚠️ CRITICAL**: nenhuma história começa antes desta fase.

- [X] T004 [P] [DB] Criar a próxima migration aditiva confirmada em `T001` — hoje `server/src/main/resources/db/migration/V020__connection_quality_and_product_status.sql` (última existente `V019`) — com: colunas `provider_last_updated_at`, `metadata_checked_at`, `provider_resources_collected_at`, `resources_checked_at`, `resources_check_error_code`, `has_resources_pending_authorization`, `last_import_attempt_at`, `last_import_attempt_status`, `last_import_error_code`, `last_import_completed_at`, `last_import_completed_status` em `pluggy_connection`; tabela `connection_product_status` (`product` ∈ ACCOUNTS/CREDIT_CARDS/TRANSACTIONS; `origin_availability` incluindo NOT_APPLICABLE; contagens; `import_status`; `import_error_code`; `observed_at`; `checked_at`; campos padrão de `BaseEntity`; unique `(user_id, connection_id, product)`; FK composta `(user_id, connection_id)` com `on delete cascade`; checks). Sem backfill e sem editar V001–V019. Requisitos: FR-001/FR-006/FR-007/FR-011/FR-024; baseline `G4`, `INV-004`, `INV-007`; critério: migration aditiva aplica em banco vazio/migrado; depende T001; teste em T018.
- [X] T005 [P] [BE] Criar enums em `server/src/main/java/com/deltafinance/connections/domain/ConnectionProduct.java`, `ProductOriginAvailability.java`, `ProductImportStatus.java`, `ConnectionQualityState.java` e `ConnectionQualityAction.java`, com os valores definidos em `data-model.md` (incluindo `PARTIAL`, `NOT_SHARED`, `NOT_APPLICABLE`, `COMPLETE_CONNECTION`). Requisitos: FR-007/FR-011; baseline `INV-004`/`INV-007`; critério: enums compilam e não alteram `ConnectionStatus`/`SyncRunStatus`.
- [X] T006 [P] [BE] Criar `server/src/main/java/com/deltafinance/connections/config/ConnectionQualityProperties.java` (`delta.quality.provider-cadence`, `future-tolerance`; defaults 24h/2h) e registrar via `@EnableConfigurationProperties` no padrão de `SyncConfig`. Requisitos: FR-009; baseline `INV-007`; critério: scheduler/fila/janelas inalterados; property testável.
- [X] T007 [BE] Estender `server/src/main/java/com/deltafinance/connections/domain/PluggyConnection.java` com os 11 campos e transições de qualidade: `observeItem`, `recordCoverageCheck`, `recordImportAttempt`, e limpeza/reset de fatos na troca de itemId. Ajustar `updateProviderMetadata`/`observeItem` para preservar `institutionName`, `consentExpiresAt` e `nextAutoSyncAt` já conhecidos quando a resposta vier incompleta (campo ausente), sem preservar `providerLastUpdatedAt` ausente como se fosse atual: nesse caso `provider_last_updated_at` fica nulo e `metadata_checked_at` avança. Preservar `lastSyncAt`, `recordSync`, `markSyncing`, `releaseSync` e `defaultWindowFrom` sem mudança de semântica. Requisitos: FR-001/FR-002/FR-004/FR-005/FR-006/FR-024/FR-025; baseline `INV-004`, `FLOW-SYNC-CONNECTION`, `G1`/`G8`; depende T004/T005; testes: T017; critério: timestamps independentes, metadados conhecidos preservados em resposta incompleta e nenhum `clock.now()` no lugar de valor do provedor.
- [X] T008 [BE] Criar `server/src/main/java/com/deltafinance/connections/domain/ConnectionProductStatus.java` e `ConnectionProductStatusRepository.java` com métodos user-scoped `findByUserIdAndConnectionIdIn`, `findByUserIdAndConnectionIdAndProduct`, `deleteByUserIdAndConnectionId`; constraints/unique da V020. Requisitos: FR-011/FR-014/FR-028; baseline `G5`/`INV-FIN-015`; depende T004/T005; testes: T016/T031/T059; critério: nenhuma query sem `userId`; `ModuleBoundaryTest` verde.
- [X] T009 [BE] Criar `server/src/main/java/com/deltafinance/connections/application/ResourceCoverageSnapshot.java` e `ConnectionCoverageNormalizer.java`: mapear `ACCOUNT`→ACCOUNTS, `CREDIT_CARD_ACCOUNT`→CREDIT_CARDS, status/contagens, página completa/truncada, `resourcesCollectedAt` nulo/preenchido, endpoint não suportado; não persistir `resourceId`/payload. Requisitos: FR-012/FR-013; baseline `INV-FIN-022`, `G3`; depende T005; testes: T010; critério: lista vazia só é `NOT_SHARED` com página completa + `resourcesCollectedAt`.
- [X] T010 [QA] Criar `server/src/test/java/com/deltafinance/unit/connections/ConnectionCoverageNormalizerTest.java` cobrindo presente/ausente, status mistos, página truncada, lista vazia com/sem `resourcesCollectedAt`, conector não suportado e tipos desconhecidos. Requisitos: FR-012/FR-013; baseline `INV-FIN-022`; depende T009; critério: 100% dos casos do normalizador; nenhum `NOT_SHARED` inferido indevidamente.
- [X] T011 [BE] Criar `server/src/main/java/com/deltafinance/connections/application/ConnectionQualityPolicy.java` com precedência `ACTION_REQUIRED > TEMPORARY_ERROR > IMPORT_PENDING > PARTIAL > NO_DATA > UNKNOWN > POSSIBLY_OUTDATED > UPDATED`, estados/ações da spec e regra `UPDATED = provider sync recent`, nunca origem bancária. Reutilizar `SyncStateService.fromItem`/`fromException` e seus códigos estáveis para a classificação de ação/erro (consentimento, autorização, credencial, Item, rate limit/timeout/indisponibilidade), sem duplicar strings nem criar um segundo mecanismo de estado. Derivar também, como códigos internos de diagnóstico (não persistidos), `CURRENT`, `WAITING_PROVIDER`, `LOCAL_IMPORT_PENDING`, `PARTIAL`, `ACTION_REQUIRED`, `CONSENT_EXPIRED`, `PROVIDER_ERROR` e `UNKNOWN`, usando o mapeamento canônico de `data-model.md`/`contracts/connection-quality.md`; `CONSENT_EXPIRED` é `ACTION_REQUIRED` com `reasonCode` próprio; `UNKNOWN` exige `reasonCode` (`PROVIDER_TIMESTAMP_MISSING`, `PROVIDER_TIMESTAMP_IN_FUTURE`, `COVERAGE_UNKNOWN` ou `NOT_YET_VERIFIED`). Conexão nova nunca sincronizada, sem job, é `UNKNOWN`/`NOT_YET_VERIFIED`; com job é `IMPORT_PENDING`; `NO_DATA` somente após `EMPTY`. Requisitos: FR-007/FR-008/FR-009/FR-010/FR-016–FR-020; baseline `INV-003`, `FLOW-SYNC-CONNECTION`, `INV-FIN-018/019/020`; depende T005/T007/T008/T009; testes: T012/T042; critério: política pura/determinística, sem rede/banco, com mapeamento documentado e reuso comprovado de `SyncStateService`.
- [X] T012 [QA] Criar `server/src/test/java/com/deltafinance/unit/connections/ConnectionQualityPolicyTest.java` com matriz de timestamps nulos/futuros/antigos, `nextAutoSyncAt=null`, saúde × qualidade, cobertura parcial/desconhecida, `lastImportAttempt` vs `lastImportCompleted`, ação por produto, precedência, conexão nova (`UNKNOWN`/`NOT_YET_VERIFIED` ou `IMPORT_PENDING`) versus `EMPTY` (`NO_DATA`) e `reasonCode` de `UNKNOWN` (`PROVIDER_TIMESTAMP_MISSING`, `PROVIDER_TIMESTAMP_IN_FUTURE`, `COVERAGE_UNKNOWN`, `NOT_YET_VERIFIED`), além de confirmar que os códigos de ação/erro vêm de `SyncStateService`. Requisitos: FR-007–FR-010/FR-016–FR-020; baseline `INV-003`, `INV-FIN-018/019/020`; depende T011; critério: todos os estados/ações da spec cobertos.
- [X] T013 [BE] Criar `server/src/main/java/com/deltafinance/connections/application/ConnectionQualityRecorder.java` com `observeItem`, `recordCoverage`, `recordImportOutcome` e `clearProviderFactsForItemChange`; persistir `metadata_checked_at` mesmo com `lastUpdatedAt=null`; preservar linhas em falha; não chamar rede. Requisitos: FR-001/FR-006/FR-011/FR-024/FR-026; baseline `FLOW-SYNC-CONNECTION`, `INV-FIN-022`, `G1`/`G3`; depende T007/T008; testes: T031/T046/T047; critério: escrita idempotente e sanitizada.
- [X] T014 [BE] Criar `server/src/main/java/com/deltafinance/connections/application/ConnectionCoverageService.java`: ler `/items/{id}/resources` via `PluggyDataClient`/`PluggyAuthClient`, renovar 401 uma vez, mapear/normalizar, persistir contas/cartões; em falha transitória registrar `resources_checked_at`/erro e preservar cobertura; em rate-limit/cancelamento/autorização propagar para o fluxo existente; não persistir investimentos nem payload. Requisitos: FR-011–FR-013/FR-024/FR-026; baseline `INV-FIN-022`, `G1`/`G3`/`G6`; depende T009/T013; testes: T031/T046; critério: uma chamada por sync, sem segundo cliente HTTP.
- [X] T015 [P] [BE] Criar `server/src/main/java/com/deltafinance/investments/application/InvestmentCoverageService.java` (leitura em lote + `resetForItemChange`) e adicionar `findByUserIdAndConnectionIdIn` em `server/src/main/java/com/deltafinance/investments/domain/ProviderInvestmentSyncRepository.java`. Reutilizar `provider_investment_sync`; não duplicar investimentos na nova tabela. Requisitos: FR-011/FR-015; baseline `INV-FIN-023`, `G8`; testes: T031/T033; critério: cobertura de investimentos continua isolada e user-scoped.
- [X] T016 [BE] Criar `server/src/main/java/com/deltafinance/connections/application/ConnectionQualityService.java` com `summaries(userId, connections)`, `detail(userId, connectionId)` e `overall(userId, connections, summaries)`; carregar cobertura/ativos em lote, considerar apenas jobs `SYNC_CONNECTION`/`RECONCILE` com `connectionId`, validar posse por `findByIdAndUserId`. Requisitos: FR-007/FR-028; baseline `INV-FIN-018`, `G5`; depende T008/T011/T015; testes: T022/T031/T042; critério: leitura local, sem N+1 novo, 404 para terceiro.
- [X] T017 [QA] Criar `server/src/test/java/com/deltafinance/unit/connections/PluggyConnectionQualityTest.java` para transições de `PluggyConnection` (observação, cobertura, tentativa/conclusão, reset de itemId), preservação de `lastSyncAt`, preservação de `institutionName`/`consentExpiresAt`/`nextAutoSyncAt` conhecidos em resposta incompleta, `provider_last_updated_at` nulo quando o provedor não informa e ausência de timestamp inventado. Requisitos: FR-001/FR-002/FR-006/FR-025; baseline `INV-004`, `FLOW-SYNC-CONNECTION`; depende T007; critério: transições, resposta incompleta e nulos cobertos.
- [X] T018 [QA] Estender `server/src/test/java/com/deltafinance/integration/MigrationIT.java` para V020: colunas, tabela, checks, unique, FK composta, aplicação em banco vazio/migrado e reaplicação, sem alterar V001–V019. Requisitos: FR-001/FR-011; baseline `G4`; depende T004; critério: `MigrationIT` verde.

**Checkpoint**: schema, domínio, política, normalizador, recorder, cobertura e leitura de qualidade prontos; nenhuma história iniciada.

---

## Phase 3: User Story 1 — Distinguir as três referências temporais (Priority: P1) 🎯 MVP

**Goal**: o usuário vê separadamente sincronização no provedor, consulta do Delta e conclusão da importação local, com nulos explícitos e sem inventar datas.

**Independent Test**: `ConnectionQualityIT` + `ConnectionsList.test.tsx` provam que três timestamps distintos aparecem, nulos viram “não informado/não se aplica”, `nextAutoSyncAt=null` não gera erro e nenhum timestamp local ocupa o lugar da origem.

### Implementation and Tests for User Story 1

- [X] T019 [US1] [BE] Integrar `observeItem` em `PluggySyncService.sync`, `ConnectionService.add` e `ItemReconciliationService.reconcile` após `getItem` bem-sucedido, antes da validação de estado; persistir `metadata_checked_at` (o `metadataObservedAt` do prompt) mesmo com `lastUpdatedAt=null`; em resposta incompleta, preservar `institutionName`/`consentExpiresAt`/`nextAutoSyncAt` conhecidos; manter `SyncStateService.fromItem`/`apply` e o retry/backoff existentes sem criar segundo mecanismo; preservar `lastSyncAt`/janela 12m/7d. Arquivos: `server/src/main/java/com/deltafinance/connections/application/PluggySyncService.java`, `ConnectionService.java`, `ItemReconciliationService.java`; depende T007/T013; requisitos FR-001/FR-002/FR-003/FR-006, US1 AC1–AC6; baseline `INV-003`, `INV-004`, `INV-007`, `FLOW-SYNC-CONNECTION`, `G1`; testes T017/T022/T023; critério: timestamps independentes, nulos reais, metadados conhecidos preservados e fluxo de estado/retry inalterado.
- [X] T020 [US1] [BE] Criar/estender `server/src/main/java/com/deltafinance/connections/application/ConnectionQualitySummary.java` e `ConnectionView.java`; adicionar `quality` ao `ConnectionView`; `ConnectionService.list` usa mapa em lote e `toView` usa resumo de uma conexão. Requisitos FR-001/FR-006/FR-007/FR-010, US1 AC1/AC6; baseline `INV-004`, `INV-FIN-018`; depende T016/T019; testes T022/T023; critério: lista e detalhe com os mesmos timestamps/estado.
- [X] T021 [US1] [BE] Atualizar `specs/001-finance/contracts/openapi.yaml` com `ConnectionQualitySummary` e `Connection.quality` como campo opcional (ausente = “não informado”), sem renomear/remover `lastSyncAt` nem outros campos existentes; ajustar descrições de `lastSyncAt`/`Connection`; regenerar `client/src/lib/api/schema.d.ts` e o tipo em `client/src/lib/api/domains/integrations.ts`. Requisitos FR-001/FR-006, US1 AC1–AC6; baseline `INV-031`, `G7`; depende T020; testes T023/T059; critério: `openapi:check` e `ContractSurfaceIT` verdes, com consumidores antigos ainda válidos.
- [X] T022 [P] [US1] [QA] Criar `server/src/test/java/com/deltafinance/integration/ConnectionQualityIT.java` para `GET /connections` com três timestamps distintos, nulos, `nextAutoSyncAt=null`, `lastSyncAt` local, estado/qualidade independentes e resposta incompleta que preserva `consentExpiresAt`/`nextAutoSyncAt`/`institutionName` conhecidos; usar `PluggyStub` sanitizado. Requisitos FR-001–FR-006, US1 AC1–AC6; baseline `INV-004`, `FLOW-SYNC-CONNECTION`; depende T021; critério: 6 cenários da US1 cobertos, incluindo resposta incompleta.
- [X] T023 [P] [US1] [QA] Estender `server/src/test/java/com/deltafinance/api/IntegrationApiTest.java` para o JSON de `quality` (campos, nulos, `nextAutoSyncAt`), 401 sem sessão e ausência de itemId/segredo/payload. Requisitos FR-001/FR-006/FR-028/FR-030, US1 AC1–AC6; baseline `G5`/`G6`/`G7`; depende T021; critério: contrato do resumo validado.
- [X] T024 [P] [US1] [FE] Atualizar `client/src/features/integration/syncLabels.ts` e `client/src/features/integration/components/ConnectionsList.tsx` para exibir “Sincronização no provedor”, “Consulta do Delta” e “Importação local concluída”, com helpers e “não informado”/“não se aplica”; separar badge de saúde e qualidade; renomear `connectionStatusLabels.SYNCED` para “Sincronizada” (saúde), sem usar “Atualizado” local. Requisitos FR-001–FR-006, US1 AC1–AC6; baseline `INV-004`; depende T021; testes T025; critério: três rótulos inequívocos, nulos explícitos e saúde sem rótulo de frescor.
- [X] T025 [US1] [QA] Estender `client/src/features/integration/__tests__/ConnectionsList.test.tsx` para timestamps distintos/nulos, `nextAutoSyncAt=null`, saúde × qualidade, label de saúde “Sincronizada” e `expectNoA11yViolations`. Requisitos FR-001–FR-006/FR-029, US1 AC1–AC6, SC-001/SC-002/SC-008; depende T024; critério: testes de componente e axe verdes.

**Checkpoint**: US1 testável isoladamente; os três timestamps e o fallback conservador funcionam.

---

## Phase 4: User Story 2 — Entender a cobertura por produto e recurso (Priority: P1)

**Goal**: o usuário vê disponibilidade na origem e importação local por produto, sem confundir cobertura com saúde da conexão.

**Independent Test**: `ConnectionCoverageIT` + `ConnectionQualityDrawer.test.tsx` provam accounts/cards/investments/transactions, `NOT_SHARED` só com página completa + `resourcesCollectedAt`, `UNKNOWN` em lista vazia/truncada e 404 para outro usuário.

### Implementation and Tests for User Story 2

- [X] T026 [US2] [BE] Integrar `ConnectionCoverageService.collect`/`ConnectionQualityRecorder.recordCoverage` nos três fluxos (`PluggySyncService.sync`, `ConnectionService.add`, `ItemReconciliationService.reconcile`), após T019 e antes de `AccountImportService.importAccounts`, mantendo `InvestmentImportService`/`TransactionImportService` na ordem existente; falha transitória de cobertura não derruba importação financeira; rate-limit/cancelamento/autorização preservam o mecanismo existente. Arquivos: `PluggySyncService.java`, `ConnectionService.java`, `ItemReconciliationService.java`; depende T014/T019; requisitos FR-011–FR-013/FR-026, US2 AC1–AC7; baseline `INV-FIN-022`, `G1`/`G3`; testes T031/T046/T047; critério: cobertura persistida, dados financeiros preservados e ordem determinística.
- [X] T027 [US2] [BE] Criar `server/src/main/java/com/deltafinance/connections/application/ConnectionProductQuality.java` e `ConnectionQualityDetail.java` e estender `ConnectionQualityService.detail`; compor accounts/cards da nova tabela, transactions como `NOT_APPLICABLE` + import local, investments de `ProviderInvestmentSync`; ordem determinística. Requisitos FR-011/FR-014/FR-015, US2 AC1–AC6; depende T016/T026; testes T031/T036; critério: quatro produtos com dimensões separadas.
- [X] T028 [US2] [BE] Adicionar `GET /api/v1/connections/{id}/quality` em `server/src/main/java/com/deltafinance/connections/api/ConnectionController.java` chamando `ConnectionQualityService.detail(authenticatedUser.requireId(), id)`; 200/401/404, sem body e sem refresh. Requisitos FR-011/FR-028/FR-030, US2 AC1–AC7; baseline `G5`/`G7`; depende T027; testes T030/T031; critério: 404 para outro usuário, nenhum itemId/payload.
- [X] T029 [US2] [BE] Atualizar OpenAPI com path `/connections/{id}/quality` e schemas `ConnectionProductQuality`, `ConnectionQualityDetail`, `ConnectionCoverageSummary`; regenerar `client/src/lib/api/schema.d.ts`; adicionar `connectionsApi.quality` em `client/src/lib/api/domains/integrations.ts`, `queryKeys.connectionQuality` em `client/src/lib/query-keys.ts` e invalidação em `client/src/lib/invalidation.ts`. Requisitos FR-011/FR-014, US2 AC1–AC6; baseline `INV-031`, `G7`; depende T028; testes T030/T031; critério: `openapi:check` e `ContractSurfaceIT` verdes.
- [X] T030 [P] [US2] [QA] Estender `server/src/test/java/com/deltafinance/integration/ContractSurfaceIT.java` (novo path) e `server/src/test/java/com/deltafinance/api/IntegrationApiTest.java` (200/401/404, JSON sem itemId/segredo). Requisitos FR-011/FR-028/FR-030, US2 AC1–AC7; baseline `G5`/`G6`/`G7`; depende T029; critério: path/erros/segurança validados.
- [X] T031 [P] [US2] [QA] Criar `server/src/test/java/com/deltafinance/integration/ConnectionCoverageIT.java` cobrindo accounts/cards/investments/transactions, pending/unavailable/unknown, lista vazia com `resourcesCollectedAt` nulo vs preenchido, página truncada, falha de recursos preservando cobertura, segunda sync idempotente, dois usuários isolados e lista/detalhe consistentes. Requisitos FR-011–FR-015/FR-028, US2 AC1–AC7, SC-010; baseline `INV-FIN-022`/`INV-FIN-023`; depende T026/T027/T029; critério: matriz da US2 coberta.
- [X] T032 [US2] [BE] Em `server/src/main/java/com/deltafinance/connections/application/ItemReconciliationService.java` (`reconcile`), ao trocar itemId, limpar `connection_product_status` e resetar `provider_investment_sync` via `InvestmentCoverageService.resetForItemChange` antes da nova coleta; preservar posições/histórico. Requisitos FR-011/FR-026, US2 AC3/AC6; baseline `INV-FIN-022`, `G8`; depende T015/T026; testes T033; critério: cobertura do consentimento antigo não aparece.
- [X] T033 [P] [US2] [QA] Estender `server/src/test/java/com/deltafinance/integration/ItemIdChangeIT.java` para cobertura antiga limpa/reiniciada, nova evidência substituindo, posições/histórico preservados. Requisitos FR-011/FR-026, US2 AC3/AC6; depende T032; critério: troca de itemId sem cobertura enganosa.
- [X] T034 [P] [US2] [FE] Adicionar labels de disponibilidade/importação em `client/src/features/integration/syncLabels.ts` e resumo de cobertura no card de `client/src/features/integration/components/ConnectionsList.tsx`; o card deve considerar `quality.actionRequired`/`quality.action` para cobertura pendente ou indisponível, inclusive com conexão saudável, e oferecer o botão “Ver qualidade e cobertura”; não usar zero quando desconhecido. Requisitos FR-011/FR-013/FR-014, US2 AC1–AC6; depende T024/T029; testes T036; critério: cobertura visível, ação de cobertura pendente acionável e estados explícitos.
- [X] T035 [US2] [FE] Criar `client/src/features/integration/components/ConnectionQualityDrawer.tsx` e integrá-lo ao `ConnectionsList.tsx`; buscar `GET /connections/{id}/quality` sob demanda, mostrar timestamps primários e, em detalhe técnico avançado/disclosure, `providerResourcesCollectedAt`/`resourcesCheckedAt`, produtos/contagens/ações, transações como dependentes e investimentos; drawer acessível. Requisitos FR-011–FR-015/FR-029, US2 AC1–AC6; baseline UX/AC; depende T034; testes T036; critério: detalhe progressivo com rótulos inequívocos, sem card aninhado e com timestamps técnicos sob disclosure.
- [X] T036 [US2] [QA] Criar `client/src/features/integration/__tests__/ConnectionQualityDrawer.test.tsx` para cobertura completa/parcial/desconhecida, transações não-recurso, investimentos, erro/falha preservando dados, teclado e `expectNoA11yViolations`. Requisitos FR-011–FR-015/FR-029, US2 AC1–AC6, SC-010; depende T035; critério: drawer e a11y verdes.

**Checkpoint**: US2 testável isoladamente; cobertura por produto não se confunde com saúde.

---

## Phase 5: User Story 3 — Reconhecer e resolver o que exige ação (Priority: P1)

**Goal**: consentimento expirado, credencial, Item, erro temporário, pendência, parcial e desconhecido têm estados/ações distintas.

**Independent Test**: `ConnectionQualityStatesIT`, `SyncStatus.test.tsx`, `ConnectionStateIT` e `SyncJobIT` provam cada estado, ação e ausência de promessa de refresh.

### Implementation and Tests for User Story 3

- [X] T037 [US3] [BE] Adicionar `overallQuality` a `server/src/main/java/com/deltafinance/connections/api/SyncStatusResponse.java`/`server/src/main/java/com/deltafinance/connections/api/SyncController.java` e mapear `ConnectionQualitySummary`/ações na `server/src/main/java/com/deltafinance/connections/application/ConnectionQualityService.java`; usar precedência conservadora, a tabela de mapeamento de estados e contadores por estado; reutilizar os códigos de `SyncStateService` para motivos de ação/erro; não alterar `ConnectionStatus`. Requisitos FR-007/FR-008/FR-010/FR-016–FR-020, US3 AC1–AC7; baseline `INV-003`, `FLOW-SYNC-CONNECTION`, `INV-FIN-019`/`020`; depende T016/T020/T026; testes T041/T042/T043; critério: estado geral/ações corretos e sem segundo mecanismo de classificação.
- [X] T038 [US3] [BE] Atualizar OpenAPI `SyncStatus.overallQuality` (campo opcional; ausência = consumidor antigo/não informado) e schemas de contadores; regenerar `client/src/lib/api/schema.d.ts` sem remover campos existentes. Requisitos FR-007/FR-016, US3 AC1–AC7; baseline `INV-031`/`G7`; depende T037; testes T041/T059; critério: contrato/tipos sincronizados e compatíveis com consumidores antigos.
- [X] T039 [US3] [FE] Atualizar `client/src/features/integration/components/SyncStatusPanel.tsx`: usar `overallQuality`, incluir `quality.actionRequired` nas ações, separar erro temporário de ação/consentimento, rotular tentativa/sucesso local e remover “Atualizado” baseado em sucesso local. Requisitos FR-007/FR-008/FR-016–FR-020, US3 AC1–AC7; baseline `FLOW-SYNC-CONNECTION`; depende T038; testes T041; critério: painel reflete backend e não promete refresh.
- [X] T040 [P] [US3] [FE] Atualizar `client/src/features/integration/pages/IntegrationSetupPage.tsx` para usar `overallQuality` da query `syncStatus` cacheada por `SyncStatusPanel`, com fallback `UNKNOWN`. Requisitos FR-007/FR-016, US3 AC1–AC7; depende T038; testes T041; critério: badge geral coerente sem nova chamada.
- [X] T041 [US3] [QA] Estender `client/src/features/integration/__tests__/SyncStatus.test.tsx` para overallQuality, ação necessária vs erro temporário vs pendente vs parcial vs desconhecido, rótulos locais e ausência de “Atualizado” local. Requisitos FR-007/FR-016–FR-020, US3 AC1–AC7, SC-004/SC-005/SC-010; depende T039/T040; critério: matriz de UI da US3.
- [X] T042 [P] [US3] [QA] Criar `server/src/test/java/com/deltafinance/integration/ConnectionQualityStatesIT.java` com matriz de consentimento/autorização/credencial/Item, erro temporário, pendência, parcial, desconhecido, `nextAutoSyncAt=null`, ação por cobertura, conexão nova (`UNKNOWN`/`NOT_YET_VERIFIED` ou `IMPORT_PENDING`) versus `EMPTY` (`NO_DATA`) e mapeamento dos códigos `CURRENT`, `WAITING_PROVIDER`, `LOCAL_IMPORT_PENDING`, `PARTIAL`, `ACTION_REQUIRED`, `CONSENT_EXPIRED`, `PROVIDER_ERROR` e `UNKNOWN` para os estados de API/spec. Requisitos FR-016–FR-020, US3 AC1–AC7; baseline `INV-FIN-019`/`020`, `FLOW-SYNC-CONNECTION`; depende T037/T038; critério: 9 cenários da US3 cobertos.
- [X] T043 [P] [US3] [QA] Estender `server/src/test/java/com/deltafinance/integration/ConnectionStateIT.java` (consentimento expirado, sem importação, dados preservados) e `server/src/test/java/com/deltafinance/integration/SyncJobIT.java` (job ativo → pendente; 429/Retry-After → erro temporário; enfileiramento repetido). Requisitos FR-016–FR-018/FR-027, US3 AC1–AC3, US4 AC6; baseline `FLOW-SYNC-CONNECTION`, `INV-FIN-019`/`020`; depende T037; critério: estados de ação e retry preservados.

**Checkpoint**: US3 testável isoladamente; cada condição tem ação/estado próprio.

---

## Phase 6: User Story 4 — Preservar o último dado válido (Priority: P1)

**Goal**: falha, vazio ou parcial não apaga/zera dados nem cobertura anterior; o resumo degrada para erro/parcial/desconhecido.

**Independent Test**: `ConnectionQualityPreservationIT` + `SyncRecoveryIT` provam preservação de contas/transações/investimentos, cobertura anterior, timestamp de origem não avançado e idempotência.

### Implementation and Tests for User Story 4

- [X] T044 [US4] [BE] Em `server/src/main/java/com/deltafinance/connections/application/PluggySyncService.java`, registrar tentativa/status e preservar cobertura/fatos em `fail`/`interrupted`; não avançar `last_import_completed_at` nem `provider_last_updated_at` em falha; manter `SyncRun`, retry, backoff e recovery. Requisitos FR-024–FR-027, US4 AC1–AC6; baseline `INV-007`, `FLOW-SYNC-CONNECTION`, `INV-FIN-019`, `G1`; depende T013/T019/T026; testes T046/T047; critério: falha não apaga dados nem inventa sucesso.
- [X] T045 [US4] [BE] Aplicar o mesmo registro/preservação nos caminhos de falha de `server/src/main/java/com/deltafinance/connections/application/ConnectionService.java` e `ItemReconciliationService.java` (item failure, exceção de importação, troca de itemId); não zerar saldos nem remover cobertura anterior. Requisitos FR-024–FR-027, US4 AC1–AC6; baseline `INV-FIN-019`/`022`, `G1`; depende T013/T019/T026/T032; testes T046/T047; critério: add/reconcile preservam dados.
- [X] T046 [P] [US4] [QA] Criar `server/src/test/java/com/deltafinance/integration/ConnectionQualityPreservationIT.java` cobrindo falha do provedor, lista vazia, leitura truncada, 429/Retry-After, importação parcial, timestamp de origem não avançado, cobertura anterior preservada, resposta incompleta preservando `consentExpiresAt`/`nextAutoSyncAt` conhecidos, segunda sync idempotente, saldo não zero e ausência de payload bruto/`resourceId` persistido. Requisitos FR-024–FR-027, US4 AC1–AC6, SC-006; baseline `INV-FIN-019`/`020`/`022`; depende T044/T045; critério: matriz de preservação coberta.
- [X] T047 [P] [US4] [QA] Estender `server/src/test/java/com/deltafinance/integration/SyncRecoveryIT.java` com asserções de qualidade: falha/lista vazia/credenciais/truncamento preservam contas/transações/investimentos e cobertura anterior; `lastSyncAt` local não vira origem. Requisitos FR-024/FR-025/FR-027, US4 AC1–AC5; baseline `INV-FIN-019`/`022`, `G1`/`G3`; depende T044/T045; critério: regressão existente continua verde com novas asserções.
- [X] T048 [P] [US4] [FE] Ajustar `client/src/features/integration/components/ConnectionsList.tsx` e `client/src/features/integration/components/ConnectionQualityDrawer.tsx` para explicar erro/parcial/vazio com “dados anteriores preservados” e nunca exibir saldo/cobertura como zero; o card/drawer deve respeitar `quality.actionRequired` e `quality.action`; não prometer atualização. Requisitos FR-024/FR-026, US4 AC1–AC3/AC7; depende T034/T035; testes T049; critério: copy, ação e estados não induzem zero.
- [X] T049 [US4] [QA] Adicionar testes em `client/src/features/integration/__tests__/ConnectionsList.test.tsx` e/ou `client/src/features/integration/__tests__/ConnectionQualityDrawer.test.tsx` para falha/parcial/vazio, dados preservados, conexão saudável com cobertura pendente e ação visível, e ausência de zero artificial. Requisitos FR-024/FR-026, US4 AC1–AC3/AC7, US2 AC4, SC-006; depende T048; critério: UI de preservação/ação coberta.

**Checkpoint**: US4 testável isoladamente; falha/ausência não apagam nem zeram.

---

## Phase 7: User Story 5 — Solicitar verificação local sem promessa de refresh (Priority: P2)

**Goal**: a ação manual verifica/importa o que já está disponível e deixa claro que não atualiza a instituição; sem endpoint novo/refresh.

**Independent Test**: `ConnectionsList.test.tsx`, `integration-setup.spec.ts`, `IntegrationApiTest` e a11y provam copy, idempotência, preservação do `PATCH /connections/{id}` (itemId), ausência de refresh de Item proxy e ausência de quota.

### Implementation and Tests for User Story 5

- [X] T050 [US5] [FE] Renomear a ação manual em `client/src/features/integration/components/ConnectionsList.tsx` para “Verificar dados disponíveis”; helper “Consulta e importa o que o provedor já disponibilizou. Não solicita atualização imediata à instituição.”; mensagem de sucesso sem promessa de refresh; manter `connectionsApi.syncConnection` (POST existente). Requisitos FR-021/FR-022, US5 AC1–AC5; baseline `G7`; depende T024/T034/T048; testes T051/T052/T054; critério: copy inequívoca e endpoint inalterado.
- [X] T051 [US5] [QA] Estender `client/src/features/integration/__tests__/ConnectionsList.test.tsx` para novo rótulo/copy, ausência de “Sincronizar agora”/“Atualizar banco”, estado pendente e repetição idempotente. Requisitos FR-021/FR-022, US5 AC1–AC3, SC-004; depende T050; critério: copy e ação comprovadas.
- [X] T052 [P] [US5] [QA] Atualizar `client/e2e/integration-setup.spec.ts` com cenário de ação manual: rótulo/helper, fila, resultado local, nenhuma afirmação de refresh e nenhum PATCH/refresh de Item proxy. Requisitos FR-021–FR-023, US5 AC1–AC5; baseline `G7`; depende T050; critério: E2E do fluxo verde.
- [X] T053 [P] [US5] [QA] Provar no backend que nenhuma operação nova de refresh do Item proxy foi adicionada e que `GET /connections/{id}/quality` é somente leitura; inspecionar `PluggyDataClient`/`PluggyAuthClient` e confirmar que não existe chamada de refresh/update de Item (o cliente só lê `getItem`/`listItemResources`); preservar e testar o `PATCH /connections/{id}` existente (itemId/reautorização), `PUT /connections/{id}/display-name`, `PUT /connections/{id}/reserved-balance-treatment`, `DELETE /connections/{id}` e `POST /connections/{id}/sync`. Em `server/src/test/java/com/deltafinance/integration/ContractSurfaceIT.java`/`server/src/test/java/com/deltafinance/api/IntegrationApiTest.java`, confirmar que a única operação nova é `GET /connections/{id}/quality` e que nenhum cliente chama endpoint de refresh/update de Item proxy. Requisitos FR-023, US5 AC4–AC5; baseline `INV-031`/`G7`; depende T028; critério: operações existentes preservadas, nenhuma operação nova de refresh e ausência comprovada de chamada de refresh de Item.
- [X] T054 [US5] [QA] Adicionar verificação de acessibilidade/teclado para a CTA e o helper em `client/src/features/integration/__tests__/ConnectionsList.test.tsx` e, quando o detalhe for afetado, em `client/src/features/integration/__tests__/ConnectionQualityDrawer.test.tsx`, com `expectNoA11yViolations`. Depende de T051 porque ambos editam `ConnectionsList.test.tsx`; executar em sequência. Requisitos FR-029, US5 AC6, SC-009; depende T050/T051; critério: CTA acessível e não dependente de cor.

**Checkpoint**: US5 testável isoladamente; ação manual não promete refresh.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: documentação, privacidade/exportação, regressões completas e auditoria final.

- [X] T055 [P] [DOC] Atualizar `docs/features.md`, `docs/screens.md`, `docs/operations.md` e `docs/runbooks/pluggy-acceptance.md` com semântica dos três timestamps, cobertura, estados, `nextAutoSyncAt=null`, limites e ação manual; não declarar semântica bancária comprovada sem roadmap `INV-02`/`INV-03`. Baseline `G9`; requisitos FR-001–FR-023; critério: documentação reflete o comportamento real.
- [X] T056 [P] [DOC] Criar `docs/adr/0006-connection-quality-and-freshness.md` (contexto, decisão, alternativas, consequências) sobre `lastUpdatedAt` = sync do provedor, cobertura por recursos, política separada e proibição de refresh manual; `docs/adr/` está ausente (`GAP-ADR`), criar sem reescrever ADRs históricos. Baseline `G9`; critério: ADR revisável.
- [X] T057 [BE] Incluir os novos campos/tabela em `server/src/main/java/com/deltafinance/privacy/application/ExportDatasetCatalog.java` e `server/src/main/java/com/deltafinance/privacy/application/AccountDeletionService.java` (ou cascade explícito); confirmar em `server/src/main/java/com/deltafinance/connections/application/ConnectionService.java` (`remove`) que `deleteHistory=true` remove a nova tabela por cascade e `deleteHistory=false` preserva a conexão/qualidade histórica; não exportar itemId/token/payload bruto. Requisitos FR-028/FR-030; baseline `G5`/`G6`, `INV-FIN-026`; testes T058; critério: exportação/exclusão/retensão completas.
- [X] T058 [QA] Estender `server/src/test/java/com/deltafinance/integration/ExportIT.java`, `server/src/test/java/com/deltafinance/integration/ConnectionRemovalIT.java` e testes de exclusão/isolamento em `server/src/test/java/com/deltafinance/integration/IsolationIT.java`/`server/src/test/java/com/deltafinance/integration/FinalIsolationIT.java` para o novo dataset/campos, dois usuários e os modos `deleteHistory=true/false` (cascade vs. retenção de qualidade). Requisitos FR-028/FR-030; baseline `G5`/`G6`; depende T057; critério: exportação/exclusão/retensão sem vazamento.
- [X] T059 [QA] Executar e registrar `server/src/test/java/com/deltafinance/architecture/ModuleBoundaryTest.java`, `server/src/test/java/com/deltafinance/integration/SecretHandlingIT.java`, `server/src/test/java/com/deltafinance/integration/LanHttpSecurityIT.java`, `server/src/test/java/com/deltafinance/integration/MigrationIT.java` e `server/src/test/java/com/deltafinance/integration/ContractSurfaceIT.java`; confirmar repositórios user-scoped, ausência de ciclos, migrations e contrato. Baseline `G4`/`G5`/`G6`/`G7`, `INV-FIN-015`, `INV-FIN-026`; depende de todas as fases; critério: gates verdes.
- [X] T060 [QA] Executar `cd server && ./mvnw verify` a partir de `server/pom.xml`; aplicar a exceção temporária `EXC-F01-001`, comparar `InvoiceIT` com `KF-001`–`KF-003` do snapshot 2026-11-22 e registrar data/contagens em `specs/003-bank-data-freshness/quickstart.md`; confirmar que as três falhas permanecem idênticas e que nenhuma falha nova aparece. Se houver divergência ou falha nova, bloquear a F01. Baseline `QA-001`, `KF-001`–`KF-003`; critério: exceção aplicada, diferença documentada e nenhuma regressão F01.
- [X] T061 [QA] Executar `cd client && npm run verify && npm run format:check` e `npm run openapi:check`; confirmar `client/src/lib/api/schema.d.ts` limpo e `tsc`/ESLint/Vitest/build verdes. Baseline `G7`, `QA-002`/`QA-005`; depende de T021/T029/T038; critério: gates frontend verdes.
- [X] T062 [QA] Executar `npm run test:e2e`, `npm run screenshots` e auditoria axe/teclado nos breakpoints afetados; atualizar `client/e2e/integration-setup.spec.ts`, `client/e2e/a11y.spec.ts` e `client/e2e/a11y-app.spec.ts` com campos opcionais. Requisitos FR-029, SC-009; baseline visual; critério: E2E/a11y/screenshots verdes e evidência visual.
- [X] T063 [QA] Executar validação de usabilidade com 5 participantes (SC-003/SC-007): distinguir “sincronização no provedor”, “importação local” e “desconhecido”; identificar produtos pendentes/indisponíveis em ≤30s; registrar em `specs/003-bank-data-freshness/quickstart.md`. Se não houver participantes, registrar limitação e não declarar os SC cumpridos. Requisitos FR-001/FR-011; baseline `G9`; critério: evidência ou limitação registrada.
- [X] T064 [DOC] Validar e atualizar `specs/003-bank-data-freshness/quickstart.md` conforme comandos/gates reais; anexar resultados de `T059`–`T063` e `T065`–`T066` e orientar próxima fase. Baseline `G9`; critério: quickstart reproduzível com evidências de todos os gates.
- [X] T065 [QA] Verificar custo/limite da chamada adicional de `/resources`: confirmar uma chamada por sync por conexão, uso do rate limiter existente, ausência de contagem local de cotas e comportamento em 429; registrar em `specs/003-bank-data-freshness/research.md`/`docs/operations.md`. Requisitos FR-023/FR-026; baseline `INV-008`/`INV-FIN-020`; critério: trade-off medido, sem quota local.
- [X] T066 [QA] Provar que scheduler e janelas existentes continuam iguais: revisar diff de `server/src/main/java/com/deltafinance/connections/application/SyncScheduler.java`, `server/src/main/java/com/deltafinance/connections/application/SyncJobService.java`, `server/src/main/java/com/deltafinance/connections/config/SyncProperties.java` e `server/src/main/java/com/deltafinance/connections/application/PluggySyncService.java` (`defaultWindowFrom`); confirmar que `ConnectionQualityProperties` não altera `SyncProperties`, não cria novo `@Scheduled` e não muda cadência; executar `SyncJobIT`/`SyncRecoveryIT`; confirmar carga inicial de 12 meses, janela diária de 7 dias, reconciliação mensal, retry/backoff, `Retry-After`, recovery e idempotência inalterados. Baseline `INV-007`, `FLOW-SYNC-CONNECTION`, `FLOW-RECONCILE`, `G1`/`G3`; requisitos FR-024–FR-027; critério: diff/testes comprovam ausência de reescrita e mesmas janelas.
- [X] T067 [QA] Auditoria final de escopo/traceabilidade em `specs/003-bank-data-freshness/tasks.md`/`plan.md`: conferir FR-001–FR-030, SC-001–SC-010, US1–US5 ACs, dependências, arquivos compartilhados, exceção `EXC-F01-001` registrada/aprovada, ausência de tarefa de reescrita de fila/scheduler, ausência de quota Open Finance, ausência de refresh manual e ausência de F02/F03. Baseline `G1`/`G8`/`G9`; critério: matriz completa, exceção formal registrada e sem tasks circulares ou paralelismo inseguro.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: `T001`–`T003`; `T001`/`T002` podem iniciar juntos; `T003` depois de `T001` porque ambos editam `research.md`.
- **Foundational (Phase 2)**: `T004`–`T018`; depende de Setup; **bloqueia todas as histórias**.
- **US1 (Phase 3)**: `T019`–`T025`; depende de Foundational (`T004`–`T018`).
- **US2 (Phase 4)**: `T026`–`T036`; depende de Foundational e de US1 (`T019`–`T024`).
- **US3 (Phase 5)**: `T037`–`T043`; depende de Foundational e US1/US2 (`T016`, `T020`, `T026`).
- **US4 (Phase 6)**: `T044`–`T049`; depende de Foundational, US1 e US2 (`T019`, `T026`, `T027`).
- **US5 (Phase 7)**: `T050`–`T054`; depende de US1/US2 UI (`T024`, `T034`, `T048`).
- **Polish (Phase 8)**: `T055`–`T067`; depende de todas as histórias.

### Story Dependencies (real file constraints)

- US1 → US2 → US4 são sequenciais porque compartilham
  `PluggySyncService.java`, `ConnectionService.java` e
  `ItemReconciliationService.java`.
- US3 depende da API/resumo de US1/US2 para `SyncStatus.overallQuality`.
- US5 depende da UI de timestamps/cobertura para a copy manual.
- Cada história tem seu próprio arquivo de teste de integração
  (`ConnectionQualityIT`, `ConnectionCoverageIT`,
  `ConnectionQualityStatesIT`, `ConnectionQualityPreservationIT`) para
  permitir gate independente.

### Within Each Story

- Testes/validações da história são executados após a implementação mínima e
  antes do checkpoint; testes unitários de classes novas podem ser escritos
  junto da classe, mas devem falhar antes da correção quando aplicável.
- Models/domain antes de services; services antes de endpoints/UI.
- Nenhuma task de história depende de uma task de Polish.

## Shared-file constraints

| Arquivo compartilhado | Tasks | Regra |
| --- | --- | --- |
| `specs/003-bank-data-freshness/research.md` | `T001`, `T003`, `T065` | Sequencial; `T003` depois de `T001`; `T065` por último. |
| `PluggySyncService.java` | `T019`, `T026`, `T044` | Executar em sequência; não marcar [P] entre elas. |
| `ConnectionService.java` | `T019`, `T020`, `T026`, `T045`, `T057` | Executar em sequência; `T020` antes de `T026`; `T057` por último. |
| `ItemReconciliationService.java` | `T019`, `T026`, `T032`, `T045` | Executar em sequência; `T032` depois de `T026`. |
| `specs/001-finance/contracts/openapi.yaml` | `T021`, `T029`, `T038` | Uma alteração por vez; regenerar `schema.d.ts` após cada uma. |
| `client/src/features/integration/syncLabels.ts` | `T024`, `T034` | `T034` depois de `T024`. |
| `ConnectionsList.tsx` | `T024`, `T034`, `T035`, `T048`, `T050` | Executar em sequência; não paralelizar. |
| `ConnectionQualityDrawer.tsx` | `T035`, `T048` | `T048` depois de `T035`. |
| `client/src/features/integration/__tests__/ConnectionsList.test.tsx` | `T025`, `T049`, `T051`, `T054` | Executar em sequência; `T054` depois de `T051`; não marcar `[P]` entre elas. |
| `client/src/features/integration/__tests__/ConnectionQualityDrawer.test.tsx` | `T036`, `T049`, `T054` | Sequencial quando a mesma task editar o arquivo. |
| `SyncStatusPanel.tsx` | `T039` | Sem conflito com tasks paralelas de teste. |
| `PluggyStub.java` | `T002` | Base para todas as fixtures; concluir antes dos testes de integração. |

## Parallel examples

### US1

```bash
# Após T021:
Task T022: ConnectionQualityIT (backend)
Task T023: IntegrationApiTest summary (backend, arquivo diferente)
Task T024: labels/ConnectionsList (frontend)
# T025 depois de T024
```

### US2

```bash
# Após T029:
Task T030: ContractSurfaceIT/IntegrationApiTest
Task T031: ConnectionCoverageIT
Task T034: labels/card de cobertura
# T035 depois de T034; T036 depois de T035
```

### US3

```bash
# Após T038:
Task T039: SyncStatusPanel
Task T040: IntegrationSetupPage
# Depois:
Task T041: SyncStatus.test.tsx
Task T042: ConnectionQualityStatesIT
Task T043: ConnectionStateIT/SyncJobIT
```

### US4

```bash
# Após T045:
Task T046: ConnectionQualityPreservationIT
Task T047: SyncRecoveryIT
Task T048: copy de preservação (frontend)
# T049 depois de T048
```

### US5

```bash
# Após T050:
Task T051: ConnectionsList.test.tsx (frontend)
Task T052: integration-setup.spec.ts
Task T053: prova backend de ausência de refresh
# T054 depois de T051 (mesmo arquivo de teste)
```

## Implementation Strategy

### MVP First — US1

1. Concluir Setup + Foundational.
2. Concluir US1 (`T019`–`T025`).
3. Rodar `ConnectionQualityIT`, `IntegrationApiTest` e
   `ConnectionsList.test.tsx`.
4. Demonstrar os três timestamps e o fallback conservador sem cobertura
   detalhada.

### Incremental Delivery

1. US1: semântica temporal e resumo.
2. US2: cobertura por produto + endpoint/drawer.
3. US3: estados/ações e painel geral.
4. US4: preservação em falha/vazio/parcial.
5. US5: copy da ação manual sem promessa de refresh.
6. Polish: privacidade/exportação, docs/ADR, regressões completas, screenshots,
   usabilidade e auditoria.

### Parallel Team Strategy

- Setup/Foundational: um desenvolvedor backend + um de fixtures/QA; tasks [P]
  podem dividir enums/props/normalizador/testes.
- US1→US2→US4: sequencial por causa dos mesmos arquivos de sync; testes de
  arquivos diferentes podem rodar em paralelo.
- US3: frontend (`SyncStatusPanel`/`IntegrationSetupPage`) e testes de estado
  podem rodar em paralelo após a API de `overallQuality`.
- US5: copy/E2E/a11y podem rodar em paralelo após a copy definida.

## Cobertura do agrupamento solicitado (A–E)

| Grupo | Cobertura |
| --- | --- |
| A. Contrato e evidência da Pluggy | `T001`–`T003`, `T009`–`T010`, `T021`, `T029`, `T038`, `T056` |
| B. Persistência e domínio | `T004`–`T008`, `T013`–`T018`, `T057` |
| C. Integração e aplicação | `T019`–`T020`, `T026`–`T027`, `T037`–`T038`, `T044`–`T045`, `T066` |
| D. API e frontend | `T021`, `T024`–`T025`, `T028`–`T029`, `T034`–`T036`, `T039`–`T040`, `T048`–`T054` |
| E. Regressão e qualidade | `T022`–`T023`, `T030`–`T031`, `T041`–`T047`, `T059`–`T066` |

## Requirements → tasks

| Requisito | Tasks |
| --- | --- |
| FR-001 | `T007`, `T019`, `T020`, `T022`, `T024`, `T026`, `T031` |
| FR-002 | `T007`, `T019`, `T022`, `T024` |
| FR-003 | `T003`, `T007`, `T019`, `T022`, `T024` |
| FR-004 | `T007`, `T019`, `T024` |
| FR-005 | `T007`, `T022`, `T024` |
| FR-006 | `T007`, `T019`, `T020`, `T022`, `T024` |
| FR-007 | `T011`, `T016`, `T037`, `T039`, `T042` |
| FR-008 | `T011`, `T012`, `T037`, `T039` |
| FR-009 | `T006`, `T011`, `T012` |
| FR-010 | `T011`, `T016`, `T020`, `T037` |
| FR-011 | `T008`, `T009`, `T014`, `T016`, `T026`, `T027`, `T031`, `T034`, `T035` |
| FR-012 | `T009`, `T010`, `T014`, `T026`, `T031` |
| FR-013 | `T009`, `T014`, `T026`, `T031`, `T035` |
| FR-014 | `T008`, `T027`, `T031`, `T034` |
| FR-015 | `T011`, `T015`, `T027`, `T031` |
| FR-016 | `T011`, `T037`, `T039`, `T042`, `T043` |
| FR-017 | `T011`, `T037`, `T039`, `T042` |
| FR-018 | `T011`, `T037`, `T039`, `T042`, `T043` |
| FR-019 | `T011`, `T037`, `T039`, `T042` |
| FR-020 | `T011`, `T037`, `T039`, `T042` |
| FR-021 | `T050`, `T051`, `T052` |
| FR-022 | `T050`, `T051`, `T052` |
| FR-023 | `T052`, `T053`, `T065`, `T067` |
| FR-024 | `T044`, `T045`, `T046`, `T047`, `T048` |
| FR-025 | `T044`, `T045`, `T046`, `T047` |
| FR-026 | `T014`, `T026`, `T032`, `T046`, `T048` |
| FR-027 | `T044`, `T045`, `T046`, `T047` |
| FR-028 | `T008`, `T016`, `T023`, `T028`, `T058`, `T059` |
| FR-029 | `T024`, `T036`, `T039`, `T054`, `T062` |
| FR-030 | `T002`, `T021`, `T023`, `T028`, `T058`, `T059` |

## Success criteria → tasks

| Critério | Tasks |
| --- | --- |
| SC-001 | `T022`, `T024`, `T025` |
| SC-002 | `T012`, `T022`, `T025` |
| SC-003 | `T063` |
| SC-004 | `T039`, `T041`, `T042`, `T051` |
| SC-005 | `T012`, `T042`, `T043` |
| SC-006 | `T046`, `T047`, `T049` |
| SC-007 | `T063` |
| SC-008 | `T022`, `T025`, `T042` |
| SC-009 | `T054`, `T062` |
| SC-010 | `T022`, `T031`, `T041` |

## User Story acceptance coverage

| História | Critérios | Tasks |
| --- | --- | --- |
| US1 | AC1–AC6 | `T019`, `T022`, `T024`, `T025` |
| US2 | AC1–AC7 | `T026`, `T031`, `T032`, `T033`, `T034`, `T035`, `T036` |
| US3 | AC1–AC9 | `T037`, `T039`, `T040`, `T041`, `T042`, `T043` |
| US4 | AC1–AC6 | `T044`, `T045`, `T046`, `T047`, `T048`, `T049` |
| US5 | AC1–AC6 | `T050`, `T051`, `T052`, `T053`, `T054` |

## High-risk tasks

| Task | Risco | Arquivos/dependências | Testes obrigatórios |
| --- | --- | --- | --- |
| `T004` | Schema aditivo/constraints | Próxima migration (hoje V020); T001 | `T018` `MigrationIT` |
| `T007` | Semântica de timestamps, resposta incompleta e janela | `PluggyConnection.java`; T004/T005 | `T017` `PluggyConnectionQualityTest` |
| `T008` | Isolamento/consulta user-scoped | `ConnectionProductStatus.java`, repository; T004/T005 | `T031`/`T059` |
| `T011` | Precedência de estados e reuso de `SyncStateService` | `ConnectionQualityPolicy.java`; T005/T007/T008/T009 | `T012`, `T042` |
| `T014` | Chamada externa/rate limit/preservação | `ConnectionCoverageService.java`; T009/T013 | `T031`, `T046` |
| `T019` | Wiring nos três fluxos, timestamps e resposta incompleta | `PluggySyncService.java`, `ConnectionService.java`, `ItemReconciliationService.java`; T007/T013 | `T017`, `T022`, `T046` |
| `T026` | Cobertura + importação/ordem | mesmos três fluxos; T014/T019; ordem T019→cobertura→AccountImportService | `T031`, `T046`, `T047` |
| `T028`–`T029` | Novo endpoint/contrato | `ConnectionController.java`, OpenAPI, `schema.d.ts`; T027 | `T030`, `T031`, `T059` |
| `T037`–`T038` | Estado geral/contrato | `SyncStatusResponse.java`, `SyncController.java`, OpenAPI; T016/T020/T026 | `T041`, `T042`, `T059` |
| `T044`–`T045` | Preservação em falha | `PluggySyncService.java`, `ConnectionService.java`, `ItemReconciliationService.java`; T013/T019/T026 | `T046`, `T047` |
| `T057` | Exportação/exclusão/retensão da nova tabela | `ExportDatasetCatalog.java`, `AccountDeletionService.java`, `ConnectionService.java`; T004 | `T058` (`ExportIT`/`ConnectionRemovalIT`), `T059` |

## Out of Scope (não gerar tasks)

- Reescrever fila, `SyncJobService`, scheduler, retry/backoff, recuperação,
  cancelamento ou idempotência.
- Criar endpoint/ação de refresh manual de Item proxy.
- Contabilizar cotas Open Finance localmente.
- Remover dados válidos em falha/lista vazia/parcial.
- Corrigir `KF-001`–`KF-003` ou refatorar faturas.
- Implementar onboarding F02, Dashboard/navegação F03, webhooks, Pluggy Connect
  ou descoberta automática de Items.
- Declarar a semântica bancária de `lastUpdatedAt` comprovada sem evidência real.

## Generation validation

- **Requisitos**: 30/30 FRs mapeados na tabela “Requirements → tasks”.
- **Critérios de sucesso**: 10/10 SCs mapeados.
- **Histórias**: US1–US5 com critérios AC cobertos e testes independentes.
- **IDs**: 67 tasks sequenciais, sem duplicidade ou lacuna.
- **Dependências**: sem ciclos; histórias sequenciais onde compartilham arquivos.
- **Paralelismo**: `[P]` somente em arquivos distintos; arquivos compartilhados
  listados na seção “Shared-file constraints”.
- **Regressão**: testes de sync, preservação, isolamento, contrato, migração,
  frontend, a11y e E2E distribuídos nas histórias e no Polish.
- **Baseline**: IDs citados apenas com relação explicada; `KF-*` comparado, não
  corrigido; nenhuma task de reescrita de fila/scheduler ou quota Open Finance.
- **Escopo**: nenhuma task de F02/F03, refresh manual, webhook ou Pluggy Connect.

## Notes

- Tasks são marcadas `[P]` apenas quando não editam os mesmos arquivos, contratos,
  migrations, fixtures ou componentes compartilhados.
- Testes de integração novos usam arquivos separados por história para permitir
  gates independentes.
- Toda task de comportamento existente alterado cita `INV-*`, `FLOW-*`,
  `INV-FIN-*`, `G*`, `KF-*` ou `QA-*` pertinente.
- Nenhuma task deve ser marcada concluída sem executar os testes/gates
  aplicáveis e registrar evidência sanitizada.
- A baseline é snapshot de 2026-11-22; o código atual prevalece. Atualizações de
  evidência devem ser datadas, sem sobrescrever silenciosamente o snapshot.
- Execução de 2026-11-23: `./mvnw verify` terminou com 263 testes e exatamente
  `KF-001`–`KF-003`; `npm run test` 222/222, `npm run test:e2e` 91/91,
  `npm run screenshots` 230/230, `npm run format:check`, `typecheck` e `lint`
  verdes. `npm run openapi:check` acusa diff local esperado enquanto
  `openapi.yaml` e `schema.d.ts` não forem commitados. Validação de usabilidade
  com 5 participantes não foi executada; SC-003/SC-007 permanecem não
  declarados.

---

## Phase 9: Convergence

- [X] T068 [FE] Corrigir o fallback de `overallSyncState` para nunca rotular sucesso local como “Atualizado”: quando `overallQuality` estiver ausente ou `UNKNOWN`, usar “Sincronização local concluída”/“Conectado” com tom neutro, sem afirmar frescor da origem; em `client/src/features/integration/components/SyncStatusPanel.tsx`, rotular “Última tentativa local” e “Última sincronização local bem-sucedida”. Atualizar `client/src/features/integration/__tests__/SyncStatus.test.tsx` para provar que `lastSuccessfulSyncAt` local não vira “Atualizado” e que `overallQuality` continua tendo precedência. Requisitos FR-006, US1 AC6, US3 AC1–AC7; T039; gap `partial`; critério: nenhuma renderização usa data local como frescor do provedor.

- [X] T069 [FE] Não exibir contagens zero como fato quando a cobertura for `UNKNOWN`/`ERROR`: em `client/src/features/integration/components/ConnectionQualityDrawer.tsx`, ocultar/rotular contagens de produto desconhecido e mostrar “cobertura não verificada” em vez de “0 disponível/0 pendente”; em `client/src/features/integration/components/ConnectionsList.tsx`, não resumir produtos desconhecidos como “0 conhecido/0 pendente”. Adicionar casos em `ConnectionQualityDrawer.test.tsx` e `ConnectionsList.test.tsx` para `originAvailability=UNKNOWN` e `coverageState=UNKNOWN`. Requisitos FR-013/FR-014, US2 AC3; T034/T035; gap `partial`; critério: ausência de evidência nunca aparece como zero produto.

- [X] T070 [FE] Expor os contadores de `overallQuality` no painel: adicionar em `client/src/features/integration/components/SyncStatusPanel.tsx` uma linha/grade com `updatedCount`, `possiblyOutdatedCount`, `unknownCount`, `importPendingCount`, `partialCount`, `temporaryErrorCount`, `actionRequiredCount` e `noDataCount`, com rótulos inequívocos; manter o fallback para API antiga sem inventar contadores. Estender `SyncStatus.test.tsx`. Requisitos FR-007/FR-008, US3 AC1–AC9; plano “SyncStatus” e T037/T039; gap `partial`; critério: contadores do backend aparecem sem recálculo no frontend.

- [X] T071 [FE] Completar a tabela de produtos do drawer: em `client/src/features/integration/components/ConnectionQualityDrawer.tsx`, incluir `observedAt`, `checkedAt`, contagem total, indisponíveis e `errorCode` por produto (com fallback “não informado”), mantendo transações como `NOT_APPLICABLE` e investimentos compostos. Atualizar `ConnectionQualityDrawer.test.tsx` para os quatro produtos e dados ausentes. Requisitos FR-011/FR-014/FR-015, US2 AC1–AC6; plano/data-model (`ConnectionProductQuality`) e T035; gap `partial`; critério: cada produto exibe evidência temporal, contagens e erro sem payload bruto.

- [X] T072 [BE] Distinguir campo ausente de campo presente com valor nulo ao observar o Item: adicionar flags de presença (`consentExpiresAtPresent`, `nextAutoSyncAtPresent`) ao parsing de `PluggyModels.PluggyItem`/`PluggyDataClient.getItem` e usar em `PluggyConnection.observeItem`/`updateProviderMetadata`, de modo que `nextAutoSyncAt` nulo explícito limpe a data anterior e exiba “não se aplica”, enquanto campo ausente preserve o valor conhecido. Cobrir em `PluggyConnectionQualityTest` e `ConnectionQualityIT` (Item proxy com próximo sync nulo e com campo ausente). Requisitos FR-005, US1 AC5; T007/T019; gap `partial`; critério: data antiga não sobrevive a `null` explícito do provedor.

- [X] T073 [BE] Alinhar `observed_at` de transações ao data-model: em `ConnectionQualityRecorder.recordCoverage`, gravar `observedAt = null` para `TRANSACTIONS` e manter `resourcesCollectedAt` apenas para contas/cartões; ajustar `ConnectionCoverageNormalizerTest`/`ConnectionCoverageIT` para provar que transações não recebem timestamp de recurso. Requisitos FR-004/FR-012, US2 AC6; data-model `connection_product_status`; T009/T013; gap `contradicts`; critério: transações nunca exibem `resourcesCollectedAt` como se fosse recurso próprio.

- [X] T074 [BE] Priorizar `CONSENT_EXPIRED` pelo código estável: em `ConnectionQualityPolicy.actionRequiredReason`, verificar `lastErrorCode=CONSENT_EXPIRED` antes de mapear `ConnectionStatus.AUTHORIZATION_EXPIRED`, garantindo razão/ação de consentimento mesmo quando `consentExpiresAt` não estiver preenchido. Adicionar caso em `ConnectionQualityPolicyTest` e `ConnectionQualityStatesIT`. Requisitos FR-016/FR-017, US3 AC1; T011/T042; gap `partial`; critério: consentimento expirado nunca degrada para erro genérico de autorização.

- [X] T075 [FE] Explicar preservação de dados em erro/parcial na visão da conexão: em `ConnectionsList.tsx` e `ConnectionQualityDrawer.tsx`, quando `quality.state` for `TEMPORARY_ERROR`, `PARTIAL` ou cobertura `ERROR`, incluir texto explícito de que “os dados anteriores foram preservados” e que a cobertura anterior continua consultável, sem prometer atualização. Cobrir em `ConnectionsList.test.tsx`/`ConnectionQualityDrawer.test.tsx`. Requisitos FR-024/FR-026, US4 AC1–AC3; T048; gap `partial`; critério: erro/parcial não sugere ausência ou zero de dados.

---

## Phase 10: Convergence

- [X] T076 [FE] Exibir o estado geral `UNKNOWN` no painel quando houver conexão sem evidência de frescor: em `overallSyncState`, só usar o fallback local quando `overallQuality.state=UNKNOWN` e `reasonCode=NO_CONNECTIONS`; para os demais `UNKNOWN`, mostrar “Frescor da origem desconhecido” com motivo e sem afirmar atualização. Adicionar casos em `SyncStatus.test.tsx` para `NO_CONNECTIONS` e `PROVIDER_TIMESTAMP_MISSING`/`COVERAGE_UNKNOWN`. Requisitos FR-007/FR-020, US3 AC6; T068/T070; gap `contradicts`; critério: um estado desconhecido real nunca é ocultado por “Sincronização local concluída”.

- [X] T077 [FE] Não inventar contadores zero quando os campos opcionais de `overallQuality` estiverem ausentes: em `SyncStatusPanel.tsx`, renderizar “não informado”/omitir contadores sem valor em vez de `value ?? 0`, preservando o fallback de API antiga; ajustar `SyncStatus.test.tsx` para `overallQuality` sem contadores. Requisitos FR-014, plano `SyncStatus`; T070; gap `contradicts`; critério: ausência de contador não vira zero.

- [X] T078 [FE] Corrigir contagens ausentes/desconhecidas nas visões de cobertura: em `ConnectionQualityDrawer.tsx`, não exibir `0 produto(s) conhecido(s)/0 pendente(s)` quando `coverageState=UNKNOWN/ERROR` e usar “não informado” para `resourceCount`/contagens ausentes e para datas ausentes de produto (mantendo “não se aplica” apenas em transações/`nextAutoSyncAt`); em `ConnectionsList.tsx`, usar “não informado” quando `coverageSummary` estiver ausente em vez de `?? 0`. Cobrir `ConnectionQualityDrawer.test.tsx` e `ConnectionsList.test.tsx` com contagens e `coverageSummary` ausentes e `coverageState=UNKNOWN`. Requisitos FR-013/FR-014, US2 AC3; T069/T071; gap `partial`; critério: nenhuma evidência ausente vira zero ou `undefined` na UI.
