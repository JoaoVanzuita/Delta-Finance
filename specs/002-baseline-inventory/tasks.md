---
description: "Task list for F00 baseline, inventory and guardrails"
---

# Tasks: F00 — Baseline, Inventário e Guardrails

**Input**: Design documents from `/specs/002-baseline-inventory/`

**Prerequisites**: plan.md (required), spec.md (required), research.md, data-model.md, contracts/, quickstart.md

**Tests**: A F00 é uma auditoria de preparação e não cria testes de produto. As tarefas de validação em cada história verificam evidência, schemas, links e reprodutibilidade; nenhuma tarefa de produto é adicionada.

**Organization**: as tarefas são agrupadas por história de usuário para permitir execução e validação independentes. As tarefas de inventário gravam evidências em arquivos separados e uma tarefa de consolidação monta o relatório final.

## Format: `[ID] [P?] [Story] [Type] Description`

- **[P]**: pode rodar em paralelo; grava arquivo diferente e não depende de tarefa incompleta.
- **[Story]**: US1–US6, conforme spec.md. Setup, Foundational e Polish não têm story.
- **[Type]**: `[ENV]`, `[BE]`, `[FE]`, `[DB]`, `[QA]`, `[UX]` ou `[DOC]`, conforme aplicável.
- Toda tarefa inclui caminho de saída e referência a FR/SC/AC.

## Path Conventions

- Feature e artefatos: `specs/002-baseline-inventory/`.
- Saída da baseline: `specs/002-baseline-inventory/baseline/`.
- Evidências de trabalho: `specs/002-baseline-inventory/baseline/evidence/`.
- Código existente: `server/`, `client/`, `docs/`, `.github/workflows/`; somente leitura.
- Nenhuma tarefa cria código, migration, endpoint, teste de produto ou alteração de UI.

## Task Rules

- Nenhuma tarefa é marcada `[x]` sem comando, captura ou leitura executada e revisada.
- Não implementar F01–F09, não refatorar, não redesenhar e não fazer cleanup oportunista.
- Não criar módulo de orçamento/recorrência antes de provar ausência ou localização alternativa.
- Tarefas de screenshot só podem ser concluídas depois que as imagens forem geradas, abertas e revisadas.
- Evidência estática, de execução e externa devem ser registradas separadamente.
- Nenhum dado real, segredo, token, Item ID integral ou valor financeiro sensível pode ser versionado.
- Tarefas [P] gravam arquivos distintos; consolidação e validação não são [P].

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: confirmar o snapshot, o ambiente e a estrutura documental da F00.

- [X] T001 [DOC] Confirmar branch, commit, estado da árvore e data; criar `specs/002-baseline-inventory/baseline/` com `visual/` e `evidence/{inventory,flows,invariants,qa,visual,adr}/`; registrar o snapshot em `specs/002-baseline-inventory/baseline/README.md` com `git rev-parse HEAD`, `git branch --show-current`, `git status --porcelain` e `date -Iseconds` (FR-001; SC-011).
- [X] T002 [P] [ENV] Registrar Java, Maven, Node, npm, Docker, Playwright/Chromium e disponibilidade de ferramentas em `specs/002-baseline-inventory/baseline/evidence/environment.md`; incluir versões e ausências de gitleaks/trivy/actionlint/age (FR-001, FR-022, FR-023; SC-011).
- [X] T003 [P] [DOC] Verificar a existência de `specs/001-finance/spec.md`, `plan.md`, `tasks.md`, `data-model.md`, `research.md`, `quickstart.md` e `contracts/openapi.yaml`; registrar caminhos e estado em `specs/002-baseline-inventory/baseline/evidence/source-inventory.md` (FR-002).
- [X] T004 [P] [DOC] Verificar os contratos da baseline em `specs/002-baseline-inventory/contracts/` e os caminhos do `quickstart.md`; registrar divergências ou arquivos ausentes em `specs/002-baseline-inventory/baseline/evidence/contracts-check.md` (FR-001; SC-006, SC-007).
- [X] T005 [P] [DOC] Fixar escopo, guardrails, critérios de ADR e política de arquivamento em `specs/002-baseline-inventory/baseline/baseline-guardrails.md`; enumerar os guardrails: preservação de sync/reconciliação/faturas/importação, migrations imutáveis, isolamento por usuário, proteção de dados, contrato de API e evidência antes de reescrita; registrar que F01–F09 e alterações de produto estão fora do escopo (FR-027, FR-028, FR-029; SC-009, SC-016).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: definir convenções, templates e mapa de fontes que todas as histórias usam.

**⚠️ CRITICAL**: nenhuma história começa antes de T006–T013.

- [X] T006 [DOC] Definir IDs estáveis, taxonomia `implemented`/`partial`/`not_found`/`uncertain`, classes `observed`/`inferred`/`hypothesis` e formato das seções em `specs/002-baseline-inventory/baseline/evidence/templates.md` (FR-004, FR-005, FR-013).
- [X] T007 [P] [DOC] Criar o esqueleto de `specs/002-baseline-inventory/baseline/inventory.json` com `schemaVersion`, commit, ambiente e lista de entradas, conforme `specs/002-baseline-inventory/contracts/inventory-entry.schema.json` (FR-004; contrato de inventário).
- [X] T008 [P] [DOC] Documentar o protocolo de busca, sinônimos PT/EN e superfícies em `specs/002-baseline-inventory/baseline/evidence/search-protocol.md` (FR-006, FR-007).
- [X] T009 [P] [DOC] Construir o mapa de fontes — módulos backend, áreas frontend, API, migrations, testes, CI e docs — em `specs/002-baseline-inventory/baseline/evidence/source-map.md` (FR-003, FR-008, FR-009, FR-010, FR-024).
- [X] T010 [P] [DOC] Criar o template de fluxo em `specs/002-baseline-inventory/baseline/baseline-flows.md` com gatilho, atores, estados, idempotência, retry, falhas, testes e extensões (FR-011; data-model).
- [X] T011 [P] [DOC] Criar o template da matriz de invariantes em `specs/002-baseline-inventory/baseline/baseline-invariants.md` com status, evidência, teste, risco e extensão (FR-014; data-model).
- [X] T012 [P] [DOC] Criar o template da baseline visual em `specs/002-baseline-inventory/baseline/baseline-visual.md`, incluindo manifesto, issues, exceções e política de arquivamento (FR-017–FR-021; data-model; contrato visual).
- [X] T013 [P] [DOC] Criar o template de QA em `specs/002-baseline-inventory/baseline/baseline-qa.md` com execuções, workflows, falhas conhecidas e blockers (FR-022–FR-026; data-model; contrato de QA).

**Checkpoint**: convenções, templates e mapa de fontes prontos; histórias podem começar.

---

## Phase 3: User Story 1 — Inventário verificável de capacidades (Priority: P1) 🎯 MVP

**Goal**: produzir inventário completo, rastreável e classificado de backend, frontend, API, migrations, testes, CI e docs.

**Independent Test**: selecionar dez entradas, rastrear cada uma até arquivo/teste/rota e verificar duas entradas `not_found`/`uncertain` com busca ou pergunta aberta.

### Evidência de backend

- [X] T014 [P] [US1] [BE] Inventariar `auth`, `security` e `shared`, incluindo entidades, controllers, serviços, eventos, queries e testes em `server/src/main/java/com/deltafinance/{auth,security,shared}` e `server/src/test/java/com/deltafinance`; registrar apenas os testes específicos do domínio e alinhar o mapa consolidado com T028 em T031; registrar em `specs/002-baseline-inventory/baseline/evidence/inventory/backend-auth-security-shared.md` (FR-003, FR-004, FR-009; US1 AC1).
- [X] T015 [P] [US1] [BE] Inventariar `accounts`, `transactions` e `categories`, incluindo regras, endpoints, eventos/listeners, queries e testes; registrar apenas os testes específicos do domínio e alinhar o mapa consolidado com T028 em T031; registrar em `specs/002-baseline-inventory/baseline/evidence/inventory/backend-accounts-transactions-categories.md` (FR-003, FR-004, FR-009; US1 AC1).
- [X] T016 [P] [US1] [BE] Inventariar `connections`, `integrations` e `shared/sync`, incluindo fila, scheduler, retries, estados, eventos/listeners, queries e testes; registrar apenas os testes específicos do domínio e alinhar o mapa consolidado com T028 em T031; registrar em `specs/002-baseline-inventory/baseline/evidence/inventory/backend-connections-integrations-sync.md` (FR-003, FR-004, FR-009; US1 AC1).
- [X] T017 [P] [US1] [BE] Inventariar `invoices`, `reconciliation` e `reporting`, incluindo geração, pagamentos, conciliação, agregações, eventos/listeners, queries e testes; registrar apenas os testes específicos do domínio e alinhar o mapa consolidado com T028 em T031; registrar em `specs/002-baseline-inventory/baseline/evidence/inventory/backend-invoices-reconciliation-reporting.md` (FR-003, FR-004, FR-009; US1 AC1).
- [X] T018 [P] [US1] [BE] Inventariar `investments`, `wealth`, `goals`, `privacy` e `maintenance`, incluindo entidades, serviços, eventos/listeners, queries e testes; registrar apenas os testes específicos do domínio e alinhar o mapa consolidado com T028 em T031; registrar em `specs/002-baseline-inventory/baseline/evidence/inventory/backend-investments-wealth-goals-privacy.md` (FR-003, FR-004, FR-009; US1 AC1).

### Evidência de dados e contrato

- [X] T019 [P] [US1] [DB] Inventariar migrations `V001`–`V019` em `server/src/main/resources/db/migration/`, mapeando tabelas, constraints, índices e domínio; registrar em `specs/002-baseline-inventory/baseline/evidence/inventory/migrations.md` (FR-003, FR-009, FR-010; US1 AC1).
- [X] T020 [P] [US1] [BE] Inventariar os 64 paths/87 operações de `specs/001-finance/contracts/openapi.yaml`, mapeando cada operação para módulo/inventário ou lacuna; registrar em `specs/002-baseline-inventory/baseline/evidence/inventory/openapi.md` (FR-003, FR-010; US1 AC1).

### Evidência de frontend

- [X] T021 [P] [US1] [FE] Inventariar rotas, navegação, layouts, auth e settings em `client/src/app/`, `client/src/components/layout/` e `client/src/features/{auth,settings}`; incluir query keys e chamadas de API por área; registrar apenas os testes específicos da área e alinhar o mapa consolidado com T029 em T031; registrar em `specs/002-baseline-inventory/baseline/evidence/inventory/frontend-routes-layout-auth-settings.md` (FR-003, FR-008; US1 AC1).
- [X] T022 [P] [US1] [FE] Inventariar `accounts`, `cards`, `invoices` e `transactions` em `client/src/features/`, incluindo páginas, componentes, hooks, query keys, chamadas de API e testes; registrar apenas os testes específicos da área e alinhar o mapa consolidado com T029 em T031; registrar em `specs/002-baseline-inventory/baseline/evidence/inventory/frontend-money-flows.md` (FR-003, FR-008; US1 AC1).
- [X] T023 [P] [US1] [FE] Inventariar `dashboard`, `reporting` e `reconciliation` em `client/src/features/`, incluindo gráficos, drill-down, estados, query keys, chamadas de API e testes; registrar apenas os testes específicos da área e alinhar o mapa consolidado com T029 em T031; registrar em `specs/002-baseline-inventory/baseline/evidence/inventory/frontend-dashboard-reconciliation.md` (FR-003, FR-008; US1 AC1).
- [X] T024 [P] [US1] [FE] Inventariar `investments`, `wealth`, `goals` e `privacy` em `client/src/features/`, incluindo páginas, drawers, estados, query keys, chamadas de API e testes; registrar apenas os testes específicos da área e alinhar o mapa consolidado com T029 em T031; registrar em `specs/002-baseline-inventory/baseline/evidence/inventory/frontend-investments-wealth-goals-privacy.md` (FR-003, FR-008; US1 AC1).
- [X] T025 [P] [US1] [FE] Inventariar `client/src/lib/api`, `query-keys`, `format`, componentes `client/src/components/ui` e contrato gerado `client/src/lib/api/schema.d.ts`; registrar em `specs/002-baseline-inventory/baseline/evidence/inventory/frontend-api-contracts.md` (FR-008, FR-010; US1 AC1).

### Busca dirigida e evidência de testes/CI/docs

- [X] T026 [P] [US1] [QA] Executar a busca por orçamento, recorrência, lançamentos programados, compromissos, forecasting e projeção com os termos e superfícies de `search-protocol.md`; registrar comandos, ocorrências e evidência negativa em `specs/002-baseline-inventory/baseline/evidence/inventory/search-budget-recurrence.md` (FR-006; US1 AC3).
- [X] T027 [US1] [DOC] Classificar as ocorrências da busca, separar infraestrutura de agendamento (sync, snapshots, retenção, query budget) de feature de usuário e registrar a conclusão em `specs/002-baseline-inventory/baseline/evidence/inventory/search-conclusion.md` (FR-006, FR-007; US1 AC2, US1 AC3).
- [X] T028 [P] [US1] [QA] Inventariar os testes backend em `server/src/test/java/com/deltafinance/`, mapeando suíte → domínio → evidência; registrar em `specs/002-baseline-inventory/baseline/evidence/inventory/tests-backend.md` (FR-003, FR-009, FR-022; US1 AC1).
- [X] T029 [P] [US1] [QA] Inventariar testes frontend em `client/src/**/__tests__` e E2E em `client/e2e/`, mapeando suíte → rota/fluxo; registrar em `specs/002-baseline-inventory/baseline/evidence/inventory/tests-frontend.md` (FR-003, FR-008, FR-023; US1 AC1).
- [X] T030 [P] [US1] [DOC] Inventariar workflows `.github/workflows/{ci,security,release}.yml`, docs de arquitetura/operação/segurança/UX e referências ADR-0004/ADR-0005; registrar lacunas em `specs/002-baseline-inventory/baseline/evidence/inventory/ci-docs-adr.md` (FR-002, FR-024, FR-027; US1 AC4).

### Consolidação e validação da US1

- [X] T031 [US1] [DOC] Consolidar T014–T030 em `specs/002-baseline-inventory/baseline/baseline-feature-inventory.md` com resumo por status, entradas ID/status/evidência, referências cruzadas, log de busca e lacunas (FR-003–FR-010, FR-030; US1 AC1–US1 AC4).
- [X] T032 [US1] [DOC] Construir `specs/002-baseline-inventory/baseline/inventory.json` a partir do relatório consolidado e validar contra `contracts/inventory-entry.schema.json`; conferir IDs, `gap`, `searchLog`, `openQuestion` e `nextStep` (FR-004, FR-005; contrato de inventário).
- [X] T033 [US1] [QA] Validar dez entradas do inventário, rastrear cada evidência até arquivo/teste/rota e revisar duas entradas `not_found`/`uncertain`; registrar o resultado em `specs/002-baseline-inventory/baseline/evidence/inventory-validation.md` (SC-001, SC-008, SC-010, SC-014; US1 AC1–US1 AC3).

**Checkpoint**: o inventário é reutilizável isoladamente e sustenta o MVP da F00.

---

## Phase 4: User Story 2 — Fluxos financeiros críticos documentados (Priority: P1)

**Goal**: documentar o comportamento observado de `SYNC_CONNECTION`, `RECONCILE` e `RECALCULATE_INVOICE`.

**Independent Test**: seguir cada fluxo do gatilho até um teste/evidência e identificar ao menos um ponto de extensão.

- [X] T034 [P] [US2] [BE] Documentar `SYNC_CONNECTION` a partir de `SyncScheduler`, `SyncJobService`, `PluggySyncService`, `SyncStateService` e testes de sync; registrar em `specs/002-baseline-inventory/baseline/evidence/flows/sync-connection.md` (FR-011, FR-013; US2 AC1, US2 AC3).
- [X] T035 [P] [US2] [BE] Documentar `RECONCILE` a partir de `SyncScheduler`, `SyncJobService`, janela de reconciliação e testes; registrar em `specs/002-baseline-inventory/baseline/evidence/flows/reconcile.md` (FR-011, FR-013; US2 AC1, US2 AC3).
- [X] T036 [P] [US2] [BE] Documentar `RECALCULATE_INVOICE` e confirmar o caminho real de recálculo em `InvoiceBalanceService`, listeners e testes; marcar o fluxo nominal como `uncertain`/`not_found` se não houver enfileiramento/handler dedicado; registrar em `specs/002-baseline-inventory/baseline/evidence/flows/recalculate-invoice.md` (FR-011, FR-012, FR-013; US2 AC2).
- [X] T037 [US2] [DOC] Consolidar T034–T036 em `specs/002-baseline-inventory/baseline/baseline-flows.md` com gatilho, atores, pré-condições, passos, estados, idempotência, retry, cancelamento, falhas, observabilidade, testes e extensões (FR-011, FR-012, FR-016; US2 AC1–US2 AC3).
- [X] T038 [US2] [QA] Validar os três fluxos: cada passo cita arquivo/teste, cada fluxo tem ao menos um ponto de extensão e o caminho real de `RECALCULATE_INVOICE` está explícito; registrar em `specs/002-baseline-inventory/baseline/evidence/flows/validation.md` (SC-004; US2 AC1–US2 AC3).

**Checkpoint**: fluxos críticos rastreáveis e independentes do inventário geral.

---

## Phase 5: User Story 3 — Invariantes financeiras e pontos de extensão (Priority: P1)

**Goal**: mapear as invariantes do roadmap e da especificação base para código, testes, riscos e extensões.

**Independent Test**: selecionar cinco invariantes, localizar a regra e o teste, e verificar lacunas explícitas.

- [X] T039 [P] [US3] [DOC] Extrair as invariantes do roadmap e de `specs/001-finance/spec.md` para `specs/002-baseline-inventory/baseline/evidence/invariants/source.md`, com ID e enunciado verificável (FR-014, FR-015; US3 AC1).
- [X] T040 [P] [US3] [BE] Mapear invariantes de transações, transferências, faturas, pagamentos e estornos para código/testes; registrar em `specs/002-baseline-inventory/baseline/evidence/invariants/transactions-invoices.md` (FR-014, FR-015; US3 AC1, US3 AC3).
- [X] T041 [P] [US3] [BE] Mapear invariantes de relatórios, multi-moeda, pendentes, reembolsos e agregações; registrar em `specs/002-baseline-inventory/baseline/evidence/invariants/reporting.md` (FR-014, FR-015; US3 AC1).
- [X] T042 [P] [US3] [BE] Mapear invariantes de sync, idempotência, deduplicação, reconciliação e preservação de histórico; registrar em `specs/002-baseline-inventory/baseline/evidence/invariants/sync-reconciliation.md` (FR-014, FR-015; US3 AC1).
- [X] T043 [US3] [DOC] Consolidar T039–T042 em `specs/002-baseline-inventory/baseline/baseline-invariants.md` com status `covered`/`partial`/`not_covered`/`uncertain`, evidência, teste, risco e extensão (FR-014, FR-015, FR-016; US3 AC1, US3 AC2).
- [X] T044 [US3] [QA] Validar cobertura contra roadmap/spec base: 100% das invariantes presentes, regra sem teste marcada `partial`, nenhuma regra alterada; registrar em `specs/002-baseline-inventory/baseline/evidence/invariants/validation.md` (SC-005; US3 AC2–US3 AC4).

**Checkpoint**: invariantes financeiras rastreáveis e prontas para referência por F01–F09.

---

## Phase 6: User Story 4 — Baseline visual reproduzível (Priority: P2)

**Goal**: capturar a interface atual com fixtures sintéticas, manifesto verificável e problemas por rota, sem redesign.

**Independent Test**: executar `npm run screenshots`, conferir a matriz planejada/gerada e abrir as imagens; nenhum dado real aparece.

- [X] T045 [P] [US4] [UX] Confirmar determinismo e cobertura de `client/screenshots/db.ts` e `client/screenshots/mockApi.ts`; registrar fixtures, datas e ausências em `specs/002-baseline-inventory/baseline/evidence/visual/fixtures.md` (FR-019; US4 AC3).
- [X] T046 [P] [US4] [UX] Conferir a matriz de `client/screenshots/captures.ts` e `client/e2e/auditRoutes.ts`: rotas, viewports 1280/1440, 768, 360/390, temas claro/escuro e exceções; registrar em `specs/002-baseline-inventory/baseline/evidence/visual/matrix.md` (FR-017, FR-021; US4 AC1, US4 AC5).
- [X] T047 [US4] [UX] Executar `cd client && npm run screenshots` e registrar comando, ambiente, data, commit e resultado em `specs/002-baseline-inventory/baseline/evidence/visual/run.md`; não marcar concluída sem os PNGs gerados (FR-017, FR-018; US4 AC1).
- [X] T048 [US4] [QA] Validar `client/screenshots-output/manifest.json` contra a matriz planejada e criar `specs/002-baseline-inventory/baseline/visual/manifest.json` com commit, ambiente, comando por captura, SHA-256 e issues; conferir `run.planned`/`run.generated` (FR-018; US4 AC2).
- [X] T049 [US4] [QA] Arquivar a matriz completa com `mkdir -p /tmp/opencode && tar -czf "/tmp/opencode/delta-f00-screenshots-$(git rev-parse --short HEAD).tar.gz" -C client screenshots-output` (ou artefato de CI equivalente); gerar `sha256sum` do arquivo e registrar caminho, retenção e fallback em `specs/002-baseline-inventory/baseline/evidence/visual/archive.md` (FR-018, FR-019; SC-006).
- [X] T050 [US4] [UX] Copiar para `specs/002-baseline-inventory/baseline/visual/` o conjunto curado por família de fluxo central em desktop claro, mobile claro e desktop escuro quando disponível; registrar arquivos e hashes em `specs/002-baseline-inventory/baseline/evidence/visual/curation.md` (FR-018, FR-019; US4 AC2, US4 AC3).
- [X] T051 [US4] [UX] Abrir e revisar as capturas por rota/viewport/tema; registrar problemas em `specs/002-baseline-inventory/baseline/baseline-visual.md` com ID, severidade, evidência, status e `fixStatus: not_applied` (FR-020, FR-021; US4 AC4, US4 AC5).
- [X] T052 [US4] [QA] Revisar screenshots, fixtures e manifesto contra dados reais, credenciais, tokens, Item IDs e valores sensíveis; registrar em `specs/002-baseline-inventory/baseline/evidence/visual/redaction.md` (FR-019; SC-012; US4 AC3).
- [X] T053 [US4] [QA] Validar `specs/002-baseline-inventory/baseline/visual/manifest.json` contra `contracts/visual-baseline.schema.json`, conferir exceções e hashes; se o validador JSON Schema não estiver disponível, fazer checagem estrutural manual e registrar a limitação no mesmo arquivo; registrar em `specs/002-baseline-inventory/baseline/evidence/visual/schema-validation.md` (FR-018, FR-021; SC-006).

**Checkpoint**: baseline visual reproduzível, sem redesign e sem dados reais.

---

## Phase 7: User Story 5 — Baseline de build, testes e CI (Priority: P2)

**Goal**: registrar o que passa, o que falha e o que não pode ser executado no ambiente atual.

**Independent Test**: repetir os comandos registrados e comparar resultados, durações e limitações.

- [X] T054 [P] [US5] [QA] Executar `cd server && ./mvnw verify` e registrar comando, ambiente, duração, contagens e falhas em `specs/002-baseline-inventory/baseline/evidence/qa/backend.md` (FR-022; SC-007; US5 AC1).
- [X] T055 [P] [US5] [QA] Executar `cd client && npm run verify` e registrar comando, ambiente, duração, contagens e falhas em `specs/002-baseline-inventory/baseline/evidence/qa/frontend.md`; antes de executar, confirmar `client/src/lib/api/schema.d.ts` limpo com `git diff --exit-code -- client/src/lib/api/schema.d.ts`; se já estiver sujo, registrar blocker no mesmo arquivo e não restaurar; depois, repetir a checagem e, se houver diff, registrar blocker no mesmo arquivo, restaurar somente se o arquivo estava limpo no snapshot com `git restore --source=HEAD -- client/src/lib/api/schema.d.ts` e não concluir a task até resolver (FR-023, FR-029; SC-007, SC-009; US5 AC1).
- [X] T056 [US5] [QA] Executar `cd client && npm run format:check` e registrar resultado em `specs/002-baseline-inventory/baseline/evidence/qa/format.md` (FR-023; US5 AC1).
- [X] T057 [US5] [QA] Executar `cd client && npm run test:e2e` e registrar resultado, contagens e limitações em `specs/002-baseline-inventory/baseline/evidence/qa/e2e.md` (FR-023; SC-007; US5 AC1).
- [X] T058 [US5] [QA] Executar `cd client && npm run openapi:check`, `./deploy/scripts/check-version.sh` e as validações de Compose do `quickstart.md`; antes de executar, confirmar `client/src/lib/api/schema.d.ts` limpo com `git diff --exit-code -- client/src/lib/api/schema.d.ts`; se já estiver sujo, registrar blocker em `specs/002-baseline-inventory/baseline/evidence/qa/contracts-compose.md` e não restaurar; depois, repetir a checagem e, se houver diff, registrar blocker em `specs/002-baseline-inventory/baseline/evidence/qa/contracts-compose.md`, restaurar somente se o arquivo estava limpo no snapshot com `git restore --source=HEAD -- client/src/lib/api/schema.d.ts` e não concluir a task até resolver (FR-001, FR-022, FR-023, FR-029; SC-007, SC-009; US5 AC1).
- [X] T059 [P] [US5] [DOC] Inventariar `.github/workflows/ci.yml`, `security.yml` e `release.yml` com gatilhos, jobs, comandos, artefatos e permissões; registrar equivalentes locais em `specs/002-baseline-inventory/baseline/evidence/qa/ci.md` (FR-024; SC-015; US5 AC2).
- [X] T060 [US5] [DOC] Consolidar T054–T059 em `specs/002-baseline-inventory/baseline/baseline-qa.md` e `specs/002-baseline-inventory/baseline/qa-baseline.json`, incluindo resultados de ArchUnit, MigrationIT, Spotless/Checkstyle/SpotBugs e cobertura JaCoCo, além de falhas preexistentes, testes instáveis, bloqueios e limitações (FR-022–FR-026; SC-007, SC-013; US5 AC1–US5 AC4).
- [X] T061 [US5] [QA] Validar `specs/002-baseline-inventory/baseline/qa-baseline.json` contra `contracts/qa-baseline.schema.json`; garantir que `blocked`/`not_run` tenham motivo e que nenhuma verificação não executada esteja como `passed`; se o validador não estiver disponível, fazer checagem estrutural manual e registrar a limitação no mesmo arquivo; registrar em `specs/002-baseline-inventory/baseline/evidence/qa/schema-validation.md` (FR-025, FR-026; contrato de QA; US5 AC3).
- [X] T062 [US5] [QA] Revisar logs, relatórios e JSONs de QA contra PII, segredos, tokens, Item IDs e valores financeiros; registrar em `specs/002-baseline-inventory/baseline/evidence/qa/redaction.md` (SC-012; US5 AC1).

**Checkpoint**: baseline de QA reproduzível e distingue falha preexistente de bloqueio ambiental.

---

## Phase 8: User Story 6 — Decisões registradas apenas quando necessárias (Priority: P3)

**Goal**: criar ADR somente para decisões que não podem esperar.

**Independent Test**: revisar cada ADR e confirmar contexto, decisão, alternativas, consequências e evidência; se nenhum existir, a justificativa está registrada.

- [X] T063 [US6] [DOC] Revisar inventário, fluxos, invariantes, visual e QA em busca de decisões que bloqueiem reprodutibilidade ou F01–F09; registrar o scan em `specs/002-baseline-inventory/baseline/evidence/adr/decision-scan.md` (FR-027; US6 AC1, US6 AC2).
- [X] T064 [US6] [DOC] Se houver decisão necessária, criar `docs/adr/ADR-000X-<slug>.md` com status, data, contexto, decisão, alternativas, consequências e evidência; se não houver, registrar "nenhum ADR necessário" em `specs/002-baseline-inventory/baseline/baseline-guardrails.md` (FR-027; SC-017; US6 AC1–US6 AC3).
- [X] T065 [US6] [QA] Validar critérios, links e campos de cada ADR; confirmar que nenhum ADR registra fato já decidido no código; registrar em `specs/002-baseline-inventory/baseline/evidence/adr/validation.md` (SC-017; US6 AC2, US6 AC3).

**Checkpoint**: decisões registradas sem prescrever arquitetura especulativa.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: reconciliar artefatos, validar reprodutibilidade e fechar a baseline.

- [X] T066 [DOC] Reconciliar IDs, status e referências entre inventário, fluxos, invariantes, visual e QA; atualizar `specs/002-baseline-inventory/baseline/README.md` e `baseline-guardrails.md` (FR-030; SC-010).
- [X] T067 [P] [QA] Validar links relativos, âncoras e IDs estáveis em todos os artefatos de `specs/002-baseline-inventory/baseline/`; registrar em `specs/002-baseline-inventory/baseline/evidence/validation-links.md` (SC-010, SC-014).
- [X] T068 [P] [QA] Validar sintaxe e schemas dos JSONs de `baseline/` contra `contracts/`; se o validador não existir, fazer checagem estrutural manual e registrar a limitação em `specs/002-baseline-inventory/baseline/evidence/validation-schemas.md` (contratos; SC-001, SC-005).
- [X] T069 [P] [QA] Executar varredura de PII, segredos, tokens, Item IDs e valores financeiros em `specs/002-baseline-inventory/baseline/`; revisar ocorrências e registrar em `specs/002-baseline-inventory/baseline/evidence/validation-redaction.md` (SC-012).
- [X] T070 [P] [QA] Conferir `git status`/`git diff` e confirmar que somente documentação, evidência e ADRs foram adicionados; nenhum código, migration, OpenAPI, UI ou deployment, em especial `client/src/lib/api/schema.d.ts`; registrar em `specs/002-baseline-inventory/baseline/evidence/validation-no-code-change.md` (FR-029; SC-009).
- [X] T071 [DOC] Produzir em `specs/002-baseline-inventory/baseline/baseline-guardrails.md` o sumário de blockers/riscos reais para F01–F09, com impacto, evidência, owner e próximo passo; mapear cada guardrail de T005 à evidência que o sustenta (preservação de sync/reconciliação/faturas/importação, migrations imutáveis, isolamento por usuário, proteção de dados, contrato de API e evidência antes de reescrita) (FR-016, FR-028, FR-030; SC-013, SC-016).
- [X] T072 [QA] Executar o dry-run de reprodução do `quickstart.md`; responder a cinco perguntas representativas de F01–F09 usando apenas o baseline — metadado de atualização, recálculo de fatura, existência de orçamento, busca sobre dados criptografados e teste de transferências —; considerar aprovado somente se os comandos forem reproduzíveis, o manifesto/contagens conferirem, não houver PII/segredos, as diferenças estiverem registradas e as cinco perguntas forem respondidas apenas com o baseline; registrar comandos, evidências e limitações em `specs/002-baseline-inventory/baseline/evidence/quickstart-validation.md` e as respostas em `specs/002-baseline-inventory/baseline/evidence/reuse-validation.md` (SC-006, SC-007, SC-010).
- [X] T073 [QA] Auditar o Definition of Done contra SC-001–SC-017, o checklist 16/16 e o diff sem alteração de produto, incluindo `client/src/lib/api/schema.d.ts`; considerar o DoD condicional até a verificação final de checksums de T074 e registrar o resultado em `specs/002-baseline-inventory/baseline/README.md` (SC-001–SC-017).
- [X] T074 [QA] Gerar `specs/002-baseline-inventory/baseline/evidence/checksums.sha256` para os artefatos versionados de `specs/002-baseline-inventory/baseline/` (excluindo o próprio `checksums.sha256`; `spec.md`, `plan.md` e `tasks.md` ficam fora salvo decisão explícita) após T073 e confirmação de T070; se T070 falhar, registrar blocker e não gerar checksums; esta é a última escrita da baseline (FR-001, FR-018; SC-006).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 primeiro; T002–T005 podem rodar em paralelo depois de T001.
- **Foundational (Phase 2)**: T006 primeiro; T007–T013 em paralelo depois de T006. Bloqueia todas as histórias.
- **US1 (Phase 3)**: T014–T026 e T028–T030 em paralelo depois de T009; T027 depende de T026; T031 depende de T014–T030; T032 depende de T031; T033 depende de T032.
- **US2 (Phase 4)**: T034–T036 em paralelo depois de T010; T037 depende de T034–T036; T038 depende de T037.
- **US3 (Phase 5)**: T039–T042 em paralelo depois de T011; T043 depende de T039–T042; T044 depende de T043.
- **US4 (Phase 6)**: T045–T046 em paralelo depois de T012; T047 depende de T045–T046; T048 depende de T047; T049–T050 dependem de T048; T051 depende de T047–T048; T052 depende de T051; T053 depende de T048 e T051.
- **US5 (Phase 7)**: T054, T055 e T059 podem rodar em paralelo depois do Setup/Foundational; T056 depende de T055; T057 depende de T055–T056; T058 depende de T055; T060 depende de T054–T059; T061–T062 dependem de T060.
- **US6 (Phase 8)**: T063 depende de T031, T037, T043 e T060; T064 depende de T063; T065 depende de T064.
- **Polish (Phase 9)**: T066 depende de T031, T037, T043, T053, T060 e T064; T067, T068, T069 e T070 podem rodar em paralelo depois de T066; T071 depende de T066, T060 e T064; T072 depende de T066 e T071; T073 depende de T067–T072; T074 depende de T073 e é a última escrita.

### User Story Dependencies

- US1 (P1): começa após Foundational; não depende de US2–US6.
- US2 (P1): começa após Foundational; não depende de US1, mas o inventário pode citar os fluxos.
- US3 (P1): começa após Foundational; não depende de US1/US2, mas o inventário e os fluxos podem citar as invariantes.
- US4 (P2): começa após Foundational; não depende de US1–US3.
- US5 (P2): começa após Foundational; não depende de US1–US4.
- US6 (P3): depende dos achados de US1, US2, US3 e US5; não deve inventar decisão antes das evidências.

### Within Each User Story

- Evidência em arquivos separados primeiro; consolidação depois; validação por último.
- Nenhuma task é marcada concluída sem comando/leitura/captura revisada.
- Consolidação e validação não são [P] porque editam o mesmo artefato final.

### Parallel Opportunities

- Setup: T002, T003, T004 e T005 em paralelo depois de T001.
- Foundational: T007–T013 em paralelo depois de T006.
- US1: T014–T026 e T028–T030 em paralelo; T027 depende de T026; T031–T033 sequenciais.
- US2: T034–T036 em paralelo; T037–T038 sequenciais.
- US3: T039–T042 em paralelo; T043–T044 sequenciais.
- US4: T045–T046 em paralelo; T047–T053 sequenciais.
- US5: T054, T055 e T059 em paralelo; T056–T058 sequenciais; T060–T062 sequenciais.
- Polish: T067, T068, T069 e T070 em paralelo depois de T066; T071 depois de T066; T072 depois de T071; T073 depois de T067–T072; T074 por último.

---

## Parallel Example: User Story 1

```text
T014 [P] [US1] [BE] backend auth/security/shared
T015 [P] [US1] [BE] backend accounts/transactions/categories
T016 [P] [US1] [BE] backend connections/integrations/sync
T017 [P] [US1] [BE] backend invoices/reconciliation/reporting
T018 [P] [US1] [BE] backend investments/wealth/goals/privacy
T019 [P] [US1] [DB] migrations V001–V019
T020 [P] [US1] [BE] OpenAPI paths/operations
T021 [P] [US1] [FE] frontend routes/layout/auth/settings
T022 [P] [US1] [FE] frontend money flows
T023 [P] [US1] [FE] frontend dashboard/reconciliation
T024 [P] [US1] [FE] frontend planning/privacy
T025 [P] [US1] [FE] frontend API/contracts
T026 [P] [US1] [QA] search budget/recurrence
T028 [P] [US1] [QA] backend tests
T029 [P] [US1] [QA] frontend tests/E2E
T030 [P] [US1] [DOC] CI/docs/ADR references
```

Consolidação: T031 depende de todas as evidências acima; T032 e T033 são sequenciais.

### Parallel Example: User Stories 2–5

```text
US2: T034 [P] SYNC_CONNECTION | T035 [P] RECONCILE | T036 [P] RECALCULATE_INVOICE
US3: T039 [P] invariants source | T040 [P] transactions/invoices | T041 [P] reporting | T042 [P] sync/reconciliation
US4: T045 [P] fixtures | T046 [P] route/viewport/theme matrix
US5: T054 [P] backend verify | T055 [P] frontend verify | T059 [P] CI inventory
Polish: T067 [P] links/IDs | T068 [P] schemas | T069 [P] redaction | T070 [P] no-code diff
```

US6 é sequencial: T063 → T064 → T065. T047–T053, T056–T058, T060–T062, T071–T074 também são sequenciais.

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Completar Setup (T001–T005) e Foundational (T006–T013).
2. Executar US1 (T014–T033).
3. **PARAR e VALIDAR**: o inventário responde às perguntas de escopo de F01–F09 e cita evidência real.
4. A baseline já é reutilizável, mesmo sem os fluxos, invariantes e baseline visual completos.

### Incremental Delivery

1. Setup + Foundational → convenções e fontes prontas.
2. US1 → inventário verificável (MVP da F00).
3. US2 + US3 → fluxos e invariantes rastreáveis.
4. US4 + US5 → baseline visual e QA/CI reproduzíveis.
5. US6 → ADRs somente se necessários.
6. Polish → reconciliação, checksums, redaction e Definition of Done.

### Parallel Team Strategy

Após o Foundational, US1–US5 podem ser distribuídas entre pessoas diferentes. US1 tem muitas tarefas de evidência paralelas; US2/US3 dependem de seus templates; US4/US5 dependem do harness e do ambiente. US6 deve esperar os achados das demais. Nenhuma pessoa altera código de produto.

---

## Notes

- `[P]` significa arquivo de saída distinto e ausência de dependência incompleta.
- Tarefas de consolidação e validação não são `[P]` porque editam o mesmo artefato final.
- Todas as tasks citam FR/SC/AC e um caminho de saída.
- Nenhuma task cria migration, endpoint, módulo ou teste de produto.
- Nenhum dado real, segredo ou valor financeiro sensível é versionado.
- Se uma execução falhar ou ficar bloqueada, registrar o blocker e não marcar a task como concluída.

---

## Coverage Audit

### User Stories and Acceptance Criteria

| Story | ACs cobertos | Tasks |
| --- | --- | --- |
| US1 | AC1–AC4 | T014–T033 |
| US2 | AC1–AC3 | T034–T038 |
| US3 | AC1–AC4 | T039–T044 |
| US4 | AC1–AC5 | T045–T053 |
| US5 | AC1–AC4 | T054–T062 |
| US6 | AC1–AC3 | T063–T065 |

### Functional Requirements

| Requirements | Tasks |
| --- | --- |
| FR-001, FR-002 | T001–T005, T073, T074 |
| FR-003–FR-005 | T006, T007, T009, T014–T033 |
| FR-006, FR-007 | T008, T026, T027 |
| FR-008–FR-010 | T009, T014–T025, T031 |
| FR-011–FR-013 | T010, T034–T038 |
| FR-014–FR-016 | T011, T039–T044, T071 |
| FR-017–FR-021 | T012, T045–T053, T074 |
| FR-022–FR-026 | T002, T054–T062 |
| FR-027 | T005, T063–T065 |
| FR-028–FR-030 | T005, T031, T066, T070, T071, T073 |

### Success Criteria

| Criteria | Tasks |
| --- | --- |
| SC-001–SC-005 | T031–T044, T068, T073, T074 |
| SC-006–SC-010 | T004, T033, T045–T053, T055, T058, T066, T070, T072, T073, T074 |
| SC-011–SC-017 | T001, T002, T048, T052, T059, T060–T065, T067, T069, T071, T073, T074 |

SC-010 tem validação explícita em T072 (cinco perguntas e `reuse-validation.md`);
SC-009 é protegido por T055, T058, T070 e T073.

### Audit Results

- **Cobertura de requisitos**: FR-001–FR-030 aparecem em pelo menos uma task; SC-001–SC-017 aparecem no mapa e no Definition of Done.
- **SC-010 e reuso**: T072 responde a cinco perguntas representativas usando apenas a baseline e registra em `reuse-validation.md`.
- **Guarda de `schema.d.ts`**: T055/T058 verificam e restauram o arquivo gerado; T070/T073 confirmam o diff limpo; T074 não gera checksums se T070 falhar.
- **Tasks órfãs**: nenhuma; Setup/Foundational/Polish também citam FR/SC.
- **Dependências circulares**: nenhuma; todas as dependências apontam para IDs anteriores.
- **Tasks grandes demais**: as maiores são consolidações (T031, T037, T043, T060, T066) e foram mantidas como um único artefato final por história.
- **Tasks [P] que editam o mesmo arquivo**: nenhuma; tasks [P] gravam evidências em arquivos distintos. Consolidações e validações não são [P].
- **Screenshots**: T047 só pode ser concluída após os PNGs serem gerados; T051 exige revisão visual real.
- **Sem alteração de produto**: nenhuma task cria código, migration, endpoint, UI ou deployment.

---

## Phase 10: Convergence

**Purpose**: fechar as lacunas encontradas entre `spec.md`, `plan.md`, `tasks.md` e o pacote de baseline atual, sem reescrever tasks anteriores.

**Checkpoint**: inventário frontend completo e rastreável, busca reproduzível nas dez superfícies, metadados do inventário sem placeholders e autoavaliação/checksums reconciliados.

- [X] T075 [US1] [FE] Completar o inventário da área frontend `categories`, ausente em `INV-017`–`INV-030`: criar entrada estável com evidência de `client/src/features/categories/` (`CategoriesPage`, `CategoryIcon`, `visuals.ts`, `queryKeys.categories`, chamadas `categoriesApi` de GET/POST/PATCH/DELETE e testes `CategoriesPage.test.tsx`/`visuals.test.ts`), registrar em `specs/002-baseline-inventory/baseline/evidence/inventory/` e consolidar em `baseline/baseline-feature-inventory.md` e `baseline/inventory.json` per FR-008, SC-001, US1/AC1 (missing).
- [X] T076 [US1] [FE] Corrigir `related.routes` (`/017`–`/030`) e `related.tests` (`client/src/**/__tests__`) das 14 entradas frontend em `specs/002-baseline-inventory/baseline/inventory.json`, usando rotas reais de `client/src/app/router.tsx` e caminhos de teste específicos; validar que toda rota começa com `/` e existe no router e que todo teste citado existe, per FR-008, US1/AC1 (contradicts).
- [X] T077 [US1] [FE] Documentar a área frontend `integration` no inventário: rota `/settings/integration`, componentes (`ConnectionForm`, `ConnectionsList`, `CredentialsDialog`, `SecretField`, `SyncStatusPanel`, `ConnectionLimitNotice`), query keys (`integration`, `connections`, `syncStatus`, `syncRuns`), chamadas (`integrationsApi`, `connectionsApi`, `syncApi`) e testes (`ConnectionsList.test.tsx`, `SyncStatus.test.tsx`); corrigir as observações de `INV-030` per FR-008, US1/AC1 (partial).
- [X] T078 [US1] [QA] Completar a evidência de busca por orçamento, recorrência, lançamentos programados, compromissos e forecasting: executar e registrar os termos e sinônimos de `search-protocol.md` que faltam (`spending limit`, `limite de gastos`, `repeating`, `obligation`, `bill due`, `conta a pagar`, `budgeting`, `previsão`, `agendamento`) e a superfície de configuração (`.env.example`, `compose*.yaml`, `application*.yml`, `Dockerfile*`); classificar os novos hits e atualizar `baseline/evidence/inventory/search-budget-recurrence.md`, `search-conclusion.md` e os cinco `searchLog` per FR-006, SC-003, SC-014 (partial).
- [X] T079 [US1] [DOC] Substituir o `searchLog` copiado de orçamento/recorrência em `INV-043` por uma busca específica de ADR (`ADR-0001`, `ADR-0004`, `ADR-0005`, `adr/`, `docs/adr`), com termos, superfícies, comandos e conclusão próprios, mantendo `not_found` apenas para a ausência comprovada de `docs/adr/`; atualizar `baseline/evidence/inventory-validation.md` per FR-004, FR-005, FR-013, SC-014 (contradicts).
- [X] T080 [US5] [QA] Registrar uma segunda execução de `npm run verify`, `npm run test:e2e` e `npm run screenshots` — ou justificar explicitamente por que uma execução mais a configuração determinística basta — comparando resultados, durações e diferenças em `specs/002-baseline-inventory/baseline/baseline-qa.md`, `qa-baseline.json` e evidências de `baseline/evidence/qa/` per SC-007, US5/AC1 (partial).
- [X] T081 [DOC] Reconciliar a autoavaliação após T075–T080: atualizar a contagem de entradas (50→51 ou a real), `specs/002-baseline-inventory/baseline/README.md`, DoD/SC-001, tabelas de validação de schema/links/IDs e `baseline-feature-inventory.md`; regenerar `baseline/evidence/checksums.sha256` como última escrita, após todas as demais correções, per SC-001, SC-009, FR-030, T074 (contradicts).
