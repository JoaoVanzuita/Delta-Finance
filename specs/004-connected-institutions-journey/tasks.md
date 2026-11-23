# Tasks: F02 — Jornada de instituições conectadas

**Input**: Design documents from `specs/004-connected-institutions-journey/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/connections-api.md`, `contracts/onboarding-ui.md`, `quickstart.md`

**Tests**: Obrigatórios nesta feature. Cada história inclui testes de unidade,
componente, API/contrato, integração, E2E e/ou acessibilidade conforme o risco.
Não concentrar toda a validação no final.

**Organization**: Tasks organizadas por história de usuário. US1 é o MVP; US2 e
US3 são incrementos independentes depois da fundação compartilhada.

## Baseline e rastreabilidade

| ID | Por que se aplica | Tasks |
| --- | --- | --- |
| `INV-007` | Fila durável, scheduler, estados, retry e limite de conexões. | T013, T014, T015, T041 |
| `INV-008` | Credenciais Meu Pluggy, validação, cliente HTTP, cache/rate limit. | T006, T020, T027 |
| `INV-030` | Frontend de integração, lista, limite e status existentes. | T009, T023, T028, T029 |
| `INV-031` | Contrato OpenAPI e tipos gerados. | T016 |
| `FLOW-SYNC-CONNECTION` | Importação inicial, idempotência, retry e estados. | T013, T014, T015, T034 |
| `G3` | Não contatar Pluggy real; preservar dedup/idempotência. | T013, T014, T051 |
| `G4` | Migrations imutáveis; V020 é a última no estado atual. | T041 |
| `G5` | Isolamento por usuário em leituras/mutações. | T014, T034, T042, T045, T046 |
| `G6` | Client Secret write-only; Item ID mascarado; sem PII/segredo. | T006, T020, T027, T041, T042, T046, T054 |
| `G7` | Alteração de operação exige OpenAPI + `schema.d.ts`. | T016 |
| `G8` | Reutilizar página, fila, estados e qualidade F01. | T001, T009, T013 |
| `G9` | Snapshot datado; registrar delta sem reescrever baseline. | T001, T053 |
| `KF-001`–`KF-003` | Falhas preexistentes de `InvoiceIT`; comparar, não mascarar. | T002, T049 |

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo; arquivos diferentes, sem dependência pendente.
- **[Story]**: US1, US2 ou US3 apenas nas fases de história.
- Todo task tem caminho de arquivo e critério de conclusão observável.

---

## Path Conventions

- **Backend**: `server/src/main/java/com/deltafinance/` e testes em `server/src/test/java/com/deltafinance/`.
- **Frontend**: `client/src/features/` e testes em `client/src/features/*/__tests__/`.
- **E2E/screenshots**: `client/e2e/` e `client/screenshots/`.
- **Contrato**: `specs/001-finance/contracts/openapi.yaml` e `client/src/lib/api/schema.d.ts`.
- **Documentação da feature**: `specs/004-connected-institutions-journey/` e `docs/`.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Auditoria de reuso, baseline de testes e decisão registrada antes de
mexer em contrato ou UI.

- [x] T001 [P] [DOC] Auditar e registrar o contrato existente em `specs/004-connected-institutions-journey/research.md` e `contracts/connections-api.md`: operações de integração/conexão já existentes, campos de qualidade F01, limite, remoção e ausência comprovada de Pluggy Connect/descoberta de Items. Citar `INV-007`, `INV-008`, `INV-030`, `INV-031`, `FLOW-SYNC-CONNECTION` e `G3`–`G9`; resultado: decisão de reuso registrada e nenhum endpoint novo de descoberta. (Baseline 2026-11-22; G8/G9)
- [x] T002 [P] [QA] Executar a linha de base atual e registrar o resultado em `specs/004-connected-institutions-journey/quickstart.md`: `server/src/test/java/com/deltafinance/integration/{PluggyIntegrationSetupIT,ConnectionLimitIT,ConnectionRemovalIT,CredentialLifecycleIT,SecretHandlingIT,ConnectionQualityIT}.java`, `client/src/features/integration/__tests__/ConnectionsList.test.tsx`, `client/src/features/integration/__tests__/SyncStatus.test.tsx`, `client/src/features/integration/__tests__/ConnectionQualityDrawer.test.tsx` e `client/e2e/integration-setup.spec.ts`. Critério: resultados verdes ou falhas preexistentes identificadas sem classificá-las como regressão. (G3; KF-001–KF-003)
- [x] T003 [DOC] Criar `docs/adr/0007-asynchronous-initial-import.md` com contexto, decisão do parâmetro opcional `enqueueInitialImport`, alternativas rejeitadas, consequências, compatibilidade e rollback; criar `docs/adr/0008-connection-deletion-metadata.md` com a decisão `V021`, criptografia, retenção, exportação/expurgo e isolamento; depende de T001. (G7/G8; FR-026, FR-044)

**Checkpoint**: contrato auditado, baseline registrada e decisão assíncrona documentada.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Estado canônico, componentes compartilhados e shell da página central
que todas as histórias reutilizam.

**⚠️ CRITICAL**: nenhuma história começa antes desta fase.

- [x] T004 [P] [FE] Criar `client/src/features/integration/journeyState.ts` com função pura de precedência para os rótulos da FR-053, usando `IntegrationStatus`, `ConnectionStatus`, `ConnectionQualityState` e `ApiError.code`; criar `client/src/features/integration/__tests__/journeyState.test.ts` com tabela de configuração/credenciais → código/limite → ação necessária → importação pendente → parcial → erro temporário → sem dados → desconhecido → pronta. Critério: nenhum estado persistido novo e todos os rótulos da FR-053 cobertos. (FR-038, FR-048, FR-053)
- [x] T005 [P] [FE] Evoluir `client/src/features/integration/components/ConnectionLimitNotice.tsx` com variante compacta/informativa (`used`, `limit`, `checkedAt`, estado atingido) sem apresentar limite como limite de contas; adicionar `client/src/features/integration/__tests__/ConnectionLimitNotice.test.tsx` para limite atingido/não atingido e data de referência. (FR-022, FR-046)
- [x] T006 [P] [FE] Extrair `client/src/features/integration/components/AdvancedPluggyCredentialsSection.tsx` de `CredentialsDialog.tsx`, reutilizando `SecretField` e as mutações de validar/salvar; atualizar `CredentialsDialog.tsx` como wrapper; criar `client/src/features/integration/__tests__/AdvancedPluggyCredentialsSection.test.tsx` cobrindo credenciais inválidas preservando as anteriores, secret write-only, limpeza após salvar/fechar e ausência de `localStorage`/`sessionStorage`. (FR-007–FR-012; G6)
- [x] T007 [P] [FE] Adicionar a rota filha `settings/integration/connect` em `client/src/app/router.tsx` e o lazy import em `client/src/app/lazy-pages.ts`, com `client/src/features/integration/pages/ConnectionOnboardingPage.tsx` placeholder; criar `client/src/features/integration/__tests__/ConnectionOnboardingPage.test.tsx` para rota, deep link e `from`/`step` iniciais. (FR-003, FR-049)
- [x] T008 [P] [FE] Criar `client/src/features/integration/components/ConnectInstitutionLink.tsx` com `from` tipado e link para `/settings/integration/connect`; criar `client/src/features/integration/__tests__/ConnectInstitutionLink.test.tsx` com rótulo “Conectar instituição”, `from` e acessibilidade. (FR-001, FR-002, FR-005)
- [x] T009 [FE] Evoluir `client/src/features/integration/pages/IntegrationSetupPage.tsx` para o shell de `ConnectedInstitutionsPage`: título “Instituições conectadas”, CTA primária com `ConnectInstitutionLink`, `ConnectionsList`/`SyncStatusPanel` existentes, `AdvancedPluggyCredentialsSection` recolhível e remoção do formulário inline de Item ID (`ConnectionForm.tsx` absorvido por `ConnectionCodeStep`); criar `client/src/features/integration/__tests__/ConnectedInstitutionsPage.test.tsx` para uma CTA primária, seção avançada e ausência de formulário duplicado. Depende de T006, T007 e T008. (FR-004, FR-008, FR-052; INV-030)
- [x] T010 [P] [FE] Atualizar `client/src/components/layout/navigation.ts` e `client/src/features/settings/components/SettingsNav.tsx` para o rótulo curto “Instituições”, mantendo a rota `/settings/integration`; ajustar `client/src/components/layout/__tests__/AppShell.test.tsx` e `client/src/app/__tests__/layouts.test.tsx`. (FR-004)
- [x] T011 [P] [FE] Criar `client/src/features/integration/components/ConnectionCreatedBanner.tsx` e `client/src/features/integration/__tests__/ConnectionCreatedBanner.test.tsx` para `?connected=1`, mensagem de importação em segundo plano, dispensa sem storage e link para o resultado. (FR-026–FR-028, FR-037)

**Checkpoint**: estados, credenciais, rota, shell, navegação e banner compartilhados prontos.

---

## Phase 3: User Story 1 — Conectar uma instituição a partir do contexto (Priority: P1) 🎯 MVP

**Goal**: A pessoa inicia em Contas, Cartões ou Dashboard vazio, entende o Meu
Pluggy, configura credenciais quando necessário, informa o Item ID, valida o
Item e tem a importação inicial enfileirada sem bloqueio de navegação.

**Independent Test**: Partir dos três pontos de entrada com API stubada e Item
válido; concluir credenciais/código; verificar `201`, conexão criada, job
enfileirado, navegação imediata e ausência de secret/Item ID integral em URL,
storage e DOM. Repetir com Item inválido, limite e duplicidade.

### Tests and Implementation for User Story 1

- [x] T012 [US1] [BE] Adicionar o parâmetro opcional `enqueueInitialImport` (default `false`) em `server/src/main/java/com/deltafinance/connections/api/ConnectionController.java` e na assinatura de `ConnectionService.add` em `server/src/main/java/com/deltafinance/connections/application/ConnectionService.java`, sem alterar o comportamento padrão; atualizar `server/src/test/java/com/deltafinance/api/IntegrationApiTest.java` para default, 401 e 422. (FR-018, FR-023; G7; US1 AC1, AC3)
- [x] T013 [US1] [BE] Implementar o caminho `enqueueInitialImport=true` em `ConnectionService.add`: não executar `AccountImportService`, `InvestmentImportService` nem `TransactionImportService.importInitial`; não criar `SyncRun` de importação no cadastro; preservar `observeItem`/metadados de frescor, mas não coletar recursos/cobertura no request; marcar integração ativa; enfileirar `SYNC_CONNECTION` via `SyncJobService.enqueueConnection`; criar `server/src/test/java/com/deltafinance/integration/ConnectionInitialImportIT.java` cobrindo `201`, `ACTIVE`, `IMPORT_PENDING`/`SYNCING`/`SYNCED`, `coverageState=UNKNOWN` antes do worker, `accountCount=0`, job ativo, `processNext` importando/gravando `SYNCED` e reprocessamento/retry sem duplicar dados. (FR-026–FR-031; INV-007; FLOW-SYNC-CONNECTION; G3/G8; US1 AC4)
- [x] T014 [US1] [BE] Adicionar a `ConnectionInitialImportIT.java` os cenários de Item inválido/malformado/de outra aplicação, credenciais inválidas, duplicidade, limite atingido, provedor indisponível e usuário sem sessão; critério: nenhuma conexão criada, nenhum dado importado e erro sanitizado. (FR-019–FR-025, FR-047; G5; US1 AC5–AC8)
- [x] T015 [US1] [BE] Adicionar a `ConnectionInitialImportIT.java` os cenários de Item válido com consentimento/autorização pendente (conexão apenas em ação necessária, sem job) e falha de enfileiramento após persistência (sem conexão órfã); critério: estados explícitos, sem importação e sem `SyncRun` duplicado. (FR-020, FR-026; G3; US1 AC8)
- [x] T016 [P] [US1] [BE] Atualizar `specs/001-finance/contracts/openapi.yaml` com o parâmetro `enqueueInitialImport` em `POST /connections` e a descrição da resposta assíncrona; regenerar `client/src/lib/api/schema.d.ts`; executar `openapi:lint`/`openapi:check`; ajustar `ContractSurfaceIT` se necessário. (FR-018, FR-026; G7; INV-031; US1 AC1)
- [x] T017 [US1] [FE] Estender `client/src/lib/api/domains/integrations.ts` para `addConnection(itemId, { enqueueInitialImport })` mantendo a chamada antiga compatível; criar `client/src/lib/api/__tests__/integrations.test.ts` para query param, body e ausência de Item ID em URL/storage. Depende de T016. (FR-018, FR-026; G6; US1 AC4)
- [x] T018 [US1] [FE] Criar `client/src/features/integration/components/ConnectionOnboardingWizard.tsx` e `OnboardingStepIndicator.tsx` com etapas `intro` → `credentials` (condicional) → `code`, sincronização com `from`/`step` na URL, normalização de etapa e retomada; criar `client/src/features/integration/__tests__/ConnectionOnboardingWizard.test.tsx` para navegação, reload e foco inicial. Depende de T004, T007, T008 e T009. (FR-003, FR-013–FR-016, FR-049, FR-051; US1 AC1, AC9)
- [x] T019 [US1] [FE] Criar `client/src/features/integration/components/ConnectionCodeStep.tsx` com instrução Meu Pluggy, campo “Código da conexão” (ajuda “também chamado de Item ID”), exemplo, colagem, limite antes do envio, erro de Item no campo, duplicidade e foco no primeiro erro; cobrir em `client/src/features/integration/__tests__/ConnectionOnboardingWizard.test.tsx`. Depende de T005, T017 e T018. (FR-013–FR-019, FR-022, FR-025; US1 AC5–AC7)
- [x] T020 [US1] [FE] Integrar `AdvancedPluggyCredentialsSection` à etapa `credentials` do wizard; testar primeira utilização, pulo quando configurada, validação antes de salvar, erro preservando a configuração anterior e ausência de secret no browser. Depende de T006 e T018. (FR-007–FR-012; G6; US1 AC1, AC8)
- [x] T021 [US1] [FE] Implementar o submit do wizard chamando `addConnection(itemId, { enqueueInitialImport: true })`, invalidando `invalidateIntegrationViews` e navegando para `/settings/integration?connected=1&from=...` com `location.state` do ID interno; testar navegação imediata, nenhum bloqueio durante importação e ausência de secret/Item ID em URL/storage. Depende de T017–T020. (FR-026–FR-028, FR-030; US1 AC4)
- [x] T022 [US1] [FE] Integrar `ConnectionCreatedBanner` ao shell da página central após `?connected=1`, lendo `location.state` sem persistir dado sensível e com fallback para a lista após reload. Depende de T009, T011 e T021. (FR-026–FR-028, FR-037; US1 AC4)
- [x] T023 [P] [US1] [FE] Alterar `client/src/features/accounts/pages/AccountsPage.tsx` para “Conectar instituição” como CTA primária e “Nova conta manual” secundária; `client/src/features/cards/pages/CardsPage.tsx` para “Conectar instituição” primária e “Ver contas” secundária; criar `client/src/features/dashboard/components/DashboardEmptyOnboarding.tsx` e usar em `DashboardPage.tsx` apenas quando não houver conexões nem dados importados; atualizar `AccountsPage.test.tsx`, `CardsPage.test.tsx` e `client/src/features/dashboard/__tests__/Dashboard.test.tsx`. Depende de T007–T009. (FR-001, FR-002; US1 AC1, AC3, AC4, AC10)
- [x] T024 [US1] [FE] Criar `client/src/features/integration/__tests__/ConnectionOnboardingWizard.a11y.test.tsx` com `expectNoA11yViolations`, teclado, foco após avançar/voltar, `aria-live`, `aria-current="step"` e alvos de toque. Depende de T018–T021. (FR-051; US1 AC1, AC9)
- [x] T025 [US1] [QA] Criar `client/e2e/integration-onboarding.spec.ts` para o caminho feliz de US1: Contas → wizard → credenciais → código → `201` → navegação → retomada; incluir Cartões com dados e Dashboard vazio, registrar o tempo entre a CTA e a conexão criada/job enfileirado e comparar com os limites de SC-002 (3 min com credenciais prontas; 8 min configurando credenciais, excluindo espera do provedor); verificar ausência de secret/Item ID integral em DOM, URL, `localStorage` e `sessionStorage`. Depende de T021–T023. (US1 AC1–AC4, AC9; SC-002; FR-001–FR-030)
- [x] T026 [US1] [QA] Adicionar ao `client/e2e/integration-onboarding.spec.ts` os cenários de US1: credenciais inválidas preservando anteriores, Item inválido, duplicidade, limite atingido, Dashboard com dados sem CTA primária e retomada sem segredo. Depende de T025. (US1 AC5–AC8, AC10; FR-019–FR-024)
- [x] T027 [US1] [QA] Adicionar ao `client/e2e/integration-onboarding.spec.ts` e `client/e2e/a11y.spec.ts` a auditoria de segurança/acessibilidade de US1: axe, teclado, foco, responsividade, sessão expirada, ausência de `Client Secret`, Item ID integral, `apiKey` e `connectToken`, e ausência de `itemId`, `accountId` e `Connect Token` como texto principal. Depende de T025 e T026. (FR-005, FR-010, FR-017, FR-050, FR-051; G6; US1 AC9)

**Checkpoint**: US1 funcional e testável isoladamente; MVP demonstrável.

---

## Phase 4: User Story 2 — Entender o resultado da conexão (Priority: P1)

**Goal**: Após a conexão, a pessoa vê instituição, contas/cartões separados,
cobertura, sincronização no provedor e conclusão da importação local, sem
confundir conexão, conta, cartão, frescor e importação.

**Independent Test**: Com uma conexão de teste e qualidade stubada, abrir o
resultado nos estados pendente, concluído, parcial, vazio e desconhecido;
verificar rótulos, contagens separadas, timestamps e ausência de zero artificial.

### Tests and Implementation for User Story 2

- [x] T028 [P] [US2] [FE] Criar `client/src/features/integration/components/ConnectionResultSummary.tsx` usando `connectionsApi.connectionQuality(id)` e `Connection`; exibir instituição, `resourceCount` de `ACCOUNTS`/`CREDIT_CARDS`, cobertura, `providerLastUpdatedAt`, `metadataCheckedAt`, `lastImportCompletedAt/Status` e estado canônico; criar `client/src/features/integration/__tests__/ConnectionResultSummary.test.tsx` cobrindo pendente, concluído, parcial, vazio, desconhecido e falha do detalhe. (FR-033–FR-039; US2 AC1–AC6)
- [x] T029 [P] [US2] [FE] Criar `client/src/features/integration/components/InstitutionConnectionCard.tsx` a partir do conteúdo de `ConnectionsList.tsx`, com nome, código mascarado, estado, produtos, timestamps, ação e limite; incluir “Verificar dados disponíveis” com texto que não promete refresh da origem; substituir o card inline em `ConnectionsList.tsx`; rotular `accountCount` como “contas e cartões importados”; atualizar `client/src/features/integration/__tests__/ConnectionsList.test.tsx`. (FR-032, FR-033, FR-036, FR-041; US2 AC1, AC7)
- [x] T030 [P] [US2] [FE] Criar `client/src/features/integration/components/ConnectionIssueAction.tsx` mapeando ação necessária, erro temporário, importação pendente e parcial para um próximo passo único; criar `client/src/features/integration/__tests__/ConnectionIssueAction.test.tsx`. (FR-038; US2 AC6, AC8)
- [x] T031 [US2] [FE] Integrar `ConnectionResultSummary` ao shell da página central após `?connected=1`, com `location.state` do ID, fallback para lista após reload, invalidação e refetch enquanto `IMPORT_PENDING`/job ativo; atualizar `client/src/features/integration/__tests__/ConnectedInstitutionsPage.test.tsx` para pending, complete, partial, empty e unknown. Depende de T022, T028, T029 e T030. (FR-026–FR-037; US2 AC2, AC3)
- [x] T032 [US2] [FE] Adicionar a11y/estado aos testes de `ConnectionResultSummary`, `InstitutionConnectionCard` e `ConnectionIssueAction`: `expectNoA11yViolations`, leitura de timestamps, “não informado”, “sem dados encontrados” e ausência de zero artificial. Depende de T028–T030. (FR-035, FR-039, FR-051; US2 AC1–AC6)
- [x] T033 [US2] [QA] Adicionar ao `client/e2e/integration-onboarding.spec.ts` os estados de resultado de US2: importação pendente, concluída, parcial, vazia e desconhecida; verificar contas/cartões separados, `accountCount` rotulado, timestamps distintos e nenhuma data local substituindo o provedor. Depende de T031. (FR-033–FR-039; US2 AC1–AC8)
- [x] T034 [P] [US2] [BE] Estender `server/src/test/java/com/deltafinance/integration/ConnectionQualityIT.java` para a conexão criada pelo caminho assíncrono: qualidade do titular, 404 para outro usuário, `IMPORT_PENDING` → estado terminal e ausência de Item ID integral. Depende de T013. (FR-033, FR-047; G5; US2 AC7)

**Checkpoint**: US2 funcional e testável com a página central; nenhuma métrica de cálculo financeiro alterada.

---

## Phase 5: User Story 3 — Administrar uma instituição conectada (Priority: P2)

**Goal**: A pessoa renomeia, atualiza autorização, entende o limite, desativa
preservando histórico ou exclui definitivamente, com consequências explícitas e
sem confundir desativação com exclusão.

**Independent Test**: Com uma conexão existente, renomear/restaurar, atualizar
autorização, desativar, reativar e excluir; verificar estado, histórico,
metadados, limite e isolamento.

### Tests and Implementation for User Story 3

- [x] T035 [US3] [FE] Integrar a variante compacta de `client/src/features/integration/components/ConnectionLimitNotice.tsx` à página central e ao wizard, com `used`/`limit`/`checkedAt`, mensagem de limite do conector e ação “administrar/remover” quando atingido; testar em `client/src/features/integration/__tests__/ConnectionLimitNotice.test.tsx` e `client/src/features/integration/__tests__/ConnectedInstitutionsPage.test.tsx` que `ITEM_UNAVAILABLE` libera vaga e `ACTION_REQUIRED`/`AUTHORIZATION_EXPIRED`/`CREDENTIAL_FAILURE` continuam ocupando. Depende de T005, T009 e T018. (FR-022, FR-046; US3 AC6)
- [x] T036 [US3] [FE] Implementar renomear/restaurar nome local em `client/src/features/integration/components/InstitutionConnectionCard.tsx`/`client/src/components/DisplayNameEditor.tsx`, preservando o nome original e sem alterar o provedor; adicionar testes em `client/src/features/integration/__tests__/InstitutionConnectionCard.test.tsx`. Depende de T029. (FR-040; US3 AC1)
- [x] T037 [US3] [FE] Implementar “Atualizar autorização”/Item ID na conexão existente via `connectionsApi.updateConnection`, validando antes de substituir, mantendo a anterior em erro e reconciliando histórico sem duplicar; adicionar testes em `client/src/features/integration/__tests__/InstitutionConnectionCard.test.tsx`. Depende de T029. (FR-042; US3 AC2)
- [x] T038 [US3] [FE] Extrair `client/src/features/integration/components/ConnectionRemovalDialog.tsx` de `client/src/features/integration/components/ConnectionsList.tsx` com as duas consequências explícitas, texto de notas/categorizações como metadados históricos, ação segura como padrão e confirmação deliberada para exclusão; criar `client/src/features/integration/__tests__/ConnectionRemovalDialog.test.tsx` com foco, teclado e axe. Depende de T029. (FR-043–FR-045; US3 AC3, AC5)
- [x] T039 [US3] [FE] Integrar limite atingido, desativação e reativação no card/página: bloquear nova conexão com ação, refletir conexão indisponível, liberar vaga apenas para `ITEM_UNAVAILABLE` e permitir reautorização da mesma conexão; testar em `client/src/features/integration/__tests__/InstitutionConnectionCard.test.tsx`/`client/src/features/integration/__tests__/ConnectedInstitutionsPage.test.tsx`. Depende de T035, T036 e T038. (FR-043, FR-046; US3 AC3, AC4, AC6)
- [x] T040 [US3] [FE] Integrar `ConnectionIssueAction` às ações administrativas de consentimento/autorização/credencial/Item, com próximo passo específico e sem erro genérico; testar em `client/src/features/integration/__tests__/InstitutionConnectionCard.test.tsx`. Depende de T030, T036 e T037. (FR-041; US3 AC7)
- [x] T041 [P] [US3] [DB][BE] Implementar a preservação de metadados históricos de exclusão: confirmar que a última migration é `V020` e criar `server/src/main/resources/db/migration/V021__connection_deletion_metadata.sql` com `id`, `user_id` (FK `app_user` com `on delete cascade`), `connection_id`, `transaction_fingerprint` (HMAC), `category_id`, `category_name_enc` (cifrado), `notes_enc` (cifrado) e `created_at`, além de índice por usuário; atualizar `server/src/main/java/com/deltafinance/connections/application/ConnectionService.java` (`remove`) para arquivar notas/categorização antes de apagar as transações importadas; não expor nas APIs de conexão; incluir o dataset em `server/src/main/java/com/deltafinance/privacy/application/ExportDatasetCatalog.java` e expurgar em `server/src/main/java/com/deltafinance/privacy/application/AccountDeletionService.java`; cobrir em `server/src/test/java/com/deltafinance/integration/MigrationIT.java` e teste unitário de criptografia/escopo. (FR-044; G4/G6; US3 AC5)
- [x] T042 [US3] [BE] Estender `server/src/test/java/com/deltafinance/integration/ConnectionRemovalIT.java`: desativar preserva histórico/relatórios, excluir apaga transações importadas, metadados históricos permanecem sem efeito em saldos/relatórios, contas/categorias/lançamentos manuais e outras conexões preservados, sem Item ID/segredo. Depende de T041. (FR-044–FR-045, FR-047; G5/G6; US3 AC3, AC5)
- [x] T043 [US3] [QA] Adicionar ao `client/e2e/integration-onboarding.spec.ts` os fluxos de US3: renomear/restaurar, atualizar autorização, limite atingido, desativar, reativar e excluir, com confirmação de consequências distintas, teclado e axe. Depende de T036–T042. (FR-040–FR-047; US3 AC1–AC8)
- [x] T044 [US3] [QA] Adicionar testes de estado/limite para conexão desativada: vaga liberada apenas em `ITEM_UNAVAILABLE`, status de ação/credencial/autorização continuando a ocupar, reativação com código válido, histórico transacional/relatórios visível e exclusão sem recompô-los; cobrir em `server/src/test/java/com/deltafinance/integration/ConnectionRemovalIT.java` e `client/src/features/integration/__tests__/ConnectedInstitutionsPage.test.tsx`. Depende de T039 e T042. (FR-043, FR-046; US3 AC3, AC4, AC6)
- [x] T045 [P] [US3] [BE] Adicionar a `server/src/test/java/com/deltafinance/integration/ConnectionRemovalIT.java` os cenários cross-user de administração: renomear/restaurar, atualizar Item ID, desativar, excluir e consultar qualidade de conexão de outro titular retornam 404 sem revelar nome, Item ID mascarado ou estado. Depende de T042. (FR-047; G5; US3 AC8)
- [x] T046 [P] [US3] [BE] Adicionar a `server/src/test/java/com/deltafinance/integration/ExportIT.java` e `server/src/test/java/com/deltafinance/integration/AccountLifecycleIT.java` a verificação dos metadados históricos: notas e nomes de categorias aparecem na exportação do titular, o fingerprint/HMAC não é exportado, a exclusão da conta remove as linhas por cascade e outro usuário não acessa os dados. Depende de T041. (FR-044, FR-047; G5/G6; US3 AC5, AC8)

**Checkpoint**: US3 funcional; desativação e exclusão têm consequências distintas e testadas.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Documentação, evidência visual, gates completos e auditoria de escopo/segurança.

- [x] T047 [DOC] Atualizar `docs/features.md`, `docs/screens.md`, `docs/security.md` e `docs/review-checklist.md` com a jornada, estados canônicos, componentes, limite, desativação/exclusão, acessibilidade, política de retenção/exportação dos metadados históricos e uma auditoria de copy/termos proibidos (`itemId`, `accountId`, `Connect Token`, nomes de endpoint) no texto principal; não documentar Item ID/segredo real. (G9; FR-004–FR-053)
- [x] T048 [QA] Atualizar `client/screenshots/captures.ts`, `client/screenshots/db.ts` e `client/screenshots/mockApi.ts` com capturas da página central, wizard (intro/credentials/code/validação), resultado pendente/concluído/parcial, limite, Dashboard vazio e diálogo de remoção; executar `npm run screenshots -- --grep "integration"` e sanitizar a evidência. (G6/G9; FR-033–FR-046)
- [x] T049 [QA] Rodar `cd server && ./mvnw verify`; comparar `InvoiceIT` com `KF-001`–`KF-003`; confirmar `MigrationIT`, `ConnectionInitialImportIT`, `ConnectionQualityIT`, `ConnectionRemovalIT`, `ConnectionLimitIT`, `CredentialLifecycleIT`, `SecretHandlingIT` e ArchUnit verdes. (G3–G9; KF-001–KF-003)
- [x] T050 [QA] Rodar `cd client && npm run verify && npm run format:check`; confirmar typecheck, lint, testes, build e `openapi:check` verdes. (G7; FR-051)
- [x] T051 [QA] Rodar `cd client && npm run test:e2e -- integration-onboarding.spec.ts integration-setup.spec.ts a11y.spec.ts`; confirmar fluxos US1/US2/US3, teclado, foco, axe, responsividade e ausência de secret/Item ID. (FR-051; G6)
- [x] T052 [QA] Rodar a regressão de componentes e E2E existentes após a mudança de rótulos/hierarquia: `client/src/features/integration/__tests__/ConnectionsList.test.tsx`, `client/src/features/integration/__tests__/SyncStatus.test.tsx`, `client/src/features/integration/__tests__/ConnectionQualityDrawer.test.tsx`, `client/e2e/integration-setup.spec.ts`, `client/src/components/layout/__tests__/AppShell.test.tsx` e `client/src/features/dashboard/__tests__/Dashboard.test.tsx`; corrigir apenas regressões da F02. (G3/G8)
- [x] T053 [DOC] Fazer a auditoria final de cobertura em `specs/004-connected-institutions-journey/quickstart.md`: todo FR/AC tem task, não há endpoint de descoberta, não há F03, a baseline foi citada apenas onde relevante e as tasks de teste cobrem credenciais, Item inválido, job, limite e remoções. Incluir o roteiro de validação de usabilidade/KPI para SC-001, SC-005, SC-007, SC-008 e SC-012 (manual/pós-lançamento) e registrar a instrumentação de tempo de SC-002 em T025. (G8/G9; SC-001/002/005/007/008/012)
- [x] T054 [QA] Executar varredura final de segurança/PII em `client/screenshots-output/`, fixtures, specs e logs de teste: nenhum Client Secret, Item ID integral, API Key, token, PII ou valor financeiro real; confirmar que `localStorage`/`sessionStorage` e URL do wizard não contêm dados sensíveis. (G6)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: independente; T003 depende de T001.
- **Foundational (Phase 2)**: depende de T001–T003; T009 depende de T006–T008.
- **US1 (Phase 3)**: depende de Foundational; T012 → T013 → T014/T015; T016 após T012; T017 após T016; T018 após T004/T007/T008/T009; T019 após T005/T017/T018; T020 após T006/T018; T021 após T017–T020; T022 após T009/T011/T021; T023 após T007–T009; T024 após T018–T021; T025 após T021–T023; T026 após T025; T027 após T025/T026.
- **US2 (Phase 4)**: depende de Foundational e T013/T022; T028–T030 podem ser paralelos; T031 após T022/T028–T030; T032 após T028–T030; T033 após T031; T034 após T013.
- **US3 (Phase 5)**: depende de Foundational, US2 (T029/T030) e T005/T009/T018; T035 após T005/T009/T018; T036/T037/T038 após T029; T039 após T035/T036/T038; T040 após T030/T036/T037; T041 pode rodar em paralelo com frontend (arquivos diferentes), mas exige confirmar V020; T042 após T041; T043 após T036–T042; T044 após T039/T042; T045 após T042; T046 após T041; T045/T046 podem rodar em paralelo (arquivos diferentes).
- **Polish (Phase 6)**: depende de todas as histórias desejadas; T047–T054 após US1–US3.

### User Story Dependencies

- **US1 (P1)**: base do MVP; não depende de US2/US3.
- **US2 (P1)**: pode ser testada com fixture de conexão existente; a integração visual usa o shell e o banner de US1. Não altera contrato além do já feito em US1.
- **US3 (P2)**: depende dos componentes de card/list de US2 e do limite compartilhado; a migration/remoção é independente do wizard, mas integra a mesma página.

### Within Each User Story

- Testes de contrato/API antes do endpoint quando aplicável.
- Backend/API antes do cliente frontend.
- Componentes/estado antes da integração na página.
- Testes de componente antes do E2E.
- Nenhuma task marca conclusão; todas permanecem `[ ]`.

## Parallel Opportunities

- T001/T002 em paralelo; T003 após T001.
- T004–T008, T010 e T011 em paralelo; T009 após T006–T008.
- T016 pode rodar em paralelo com T013/T014/T015 (contrato vs Java), após T012.
- T023 pode rodar em paralelo com T018 (páginas vs wizard), após T009.
- T028–T030 em paralelo; T034 em paralelo com T028–T032.
- T041 (backend/migration) em paralelo com T035–T040 (frontend), arquivos diferentes.
- T045/T046 em paralelo após T042/T041 (arquivos de teste diferentes).
- T049/T050 podem rodar em paralelo (backend vs frontend), mas ambos dependem das histórias concluídas.
- Não paralelizar tarefas que editam `ConnectionService.java`, `ConnectionInitialImportIT.java`, `ConnectionOnboardingWizard.tsx` ou `ConnectionsList.tsx` simultaneamente.

## Parallel Example: User Story 1

```text
# Backend contract and Java can run in parallel after T012:
Task T016: OpenAPI + schema.d.ts
Task T013: ConnectionService async branch

# After foundational shell:
Task T018: wizard shell
Task T023: entry points in Accounts/Cards/Dashboard

# After wizard steps:
Task T024: component a11y tests
Task T021: async submit/navigation
```

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete T001–T011 (Setup + Foundational).
2. Complete T012–T027 (US1).
3. **STOP and VALIDATE**: run T025–T027; the user can start from Contas/Cartões/Dashboard, configure credentials, validate Item ID, enqueue import and navigate.
4. Demo/deploy the MVP if ready.

### Incremental Delivery

1. Setup + Foundational → shared page/state/credentials/route ready.
2. US1 → first connection journey works.
3. US2 → result/coverage/freshness becomes trustworthy.
4. US3 → administration, limit and removal complete the journey.
5. Polish → docs, screenshots, full gates and security audit.

### Parallel Team Strategy

- Developer A: backend/API (T012–T016, T041–T042, T045–T046).
- Developer B: wizard/entry points (T018–T024).
- Developer C: result/card (T028–T032).
- Developer D: admin/removal (T035–T040) after US2 components.
- QA: E2E/a11y/screenshots (T025–T027, T033, T043–T044, T048–T052) after each story checkpoint.

## Requirements Coverage

| Requirements | Tasks |
| --- | --- |
| FR-001–FR-002 (entradas/CTA) | T023, T025, T026 |
| FR-003 (origem/retorno) | T018, T021 |
| FR-004 (visão central) | T009, T010 |
| FR-005–FR-006 (linguagem/contagens) | T018, T019, T028, T029, T038 |
| FR-007–FR-012 (credenciais) | T006, T020, T024, T027 |
| FR-013–FR-017 (autorização/código/máscara) | T018, T019, T021, T027 |
| FR-018–FR-025 (validação/criação) | T012–T015, T019, T026 |
| FR-026–FR-032 (importação inicial) | T013–T015, T021, T022, T031, T033 |
| FR-033–FR-039 (resultado) | T028–T034 |
| FR-040–FR-047 (administração) | T035–T046 |
| FR-048–FR-053 (estados/retomada/a11y) | T004, T009, T018, T023, T024, T027, T028, T032, T043, T051 |
| US1 AC1–AC10 | T023–T027 |
| US2 AC1–AC8 | T028–T034 |
| US3 AC1–AC8 | T035–T046 |
| Baseline/guardrails | T001, T002, T013, T016, T041, T042, T045, T046, T049, T053, T054 |

## Success Criteria Coverage

| Success criterion | Tasks |
| --- | --- |
| SC-001 (conclusão sem ajuda) | T023, T025, T026, T053 (manual) |
| SC-002 (tempo até conexão/importação) | T021, T025, T053 (instrumentação) |
| SC-003 (Item inválido sem conexão) | T014, T026 |
| SC-004 (navegação após 5 s) | T021, T025, T027 |
| SC-005 (resultado em 30 s) | T028, T033, T053 (manual) |
| SC-006 (secret/Item ID não expostos) | T006, T020, T027, T046, T054 |
| SC-007 (desativação vs exclusão) | T038, T043, T053 (manual) |
| SC-008 (limite não é limite de contas) | T035, T043, T053 (manual) |
| SC-009 (WCAG/teclado/leitor de tela) | T024, T032, T043, T051 |
| SC-010 (estado visível durante importação) | T021, T031, T033 |
| SC-011 (vazio/parcial preserva dados) | T013, T031, T033 |
| SC-012 (redução de suporte) | T053 (KPI pós-lançamento) |

**Nota sobre métricas:** SC-002 é instrumentado no E2E de T025 e detalhado em
T053; SC-001, SC-005, SC-007, SC-008 e SC-012 são métricas de usabilidade/KPI
pós-lançamento e têm roteiro manual em T053, não uma task de build.

## Notes

- `[P]` indica arquivos diferentes e ausência de dependência pendente; não usar
  como permissão para editar o mesmo componente/contrato em paralelo.
- Nenhuma task cria endpoint de descoberta/listagem de Items, Connect Token ou
  fluxo comercial de Pluggy Connect.
- Nenhuma task altera scheduler, fila, retry, deduplicação ou cálculo
  financeiro; o único ajuste de API é o parâmetro opcional de importação
  inicial.
- A migration `V021` só deve ser criada após confirmar que `V020` é a última no
  repositório; nunca editar migration aplicada.
- Execução concluída por `/speckit.implement` em 2026-11-23. Os gates de
  cliente (`verify`, `format:check`, E2E F02) passaram; o backend manteve
  apenas as falhas preexistentes `KF-001`–`KF-003` de `InvoiceIT`.

---

## Phase 7: Convergence

- [x] T055 Corrigir zero artificial durante `IMPORT_PENDING`: em `client/src/features/integration/components/InstitutionConnectionCard.tsx` e `ConnectionResultSummary.tsx`, exibir “em andamento”/último estado conhecido para `accountCount` e contagens agregadas quando a jornada estiver em importação pendente; adicionar testes em `InstitutionConnectionCard.test.tsx` e `ConnectionResultSummary.test.tsx` garantindo ausência de zero inventado (FR-027, FR-037, SC-010; contradicts).
- [x] T056 Manter o estado “Conexão indisponível” visível no cartão quando `Connection.status=ITEM_UNAVAILABLE`, em vez de substituí-lo pelo rótulo genérico de qualidade; ajustar `InstitutionConnectionCard.tsx` e testes para exibir o estado de indisponibilidade junto ao próximo passo de reautorização (FR-041, FR-043; contradicts).
- [x] T057 Ajustar o polling de `ConnectionResultSummary.tsx` para parar o `refetchInterval` quando a qualidade atingir estado terminal e revalidar ao focar a janela, conforme decisão de plano; cobrir com teste de componente/fake timers (plan: polling decision; partial).
- [x] T058 Adicionar ação única de administrar/remover conexões ao `ConnectionLimitNotice` compacto da página central quando o limite for atingido, reutilizando o padrão do wizard; testar em `ConnectedInstitutionsPage.test.tsx` (FR-046, T035; partial).
- [x] T059 Instrumentar no `client/e2e/integration-onboarding.spec.ts` o tempo entre a CTA inicial e a conexão criada/job enfileirado, registrando o valor e comparando com os limites de SC-002 (3 min com credenciais prontas; 8 min configurando credenciais, excluindo espera do provedor) (SC-002, T025; missing).
- [x] T060 Completar o E2E de US1 em `client/e2e/integration-onboarding.spec.ts` com entrada por Cartões com dados, credenciais inválidas preservando as anteriores e limite atingido; verificar que nenhuma conexão é criada nos cenários de erro (T026, US1/AC5–AC8; partial).
- [x] T061 Adicionar ao E2E o resultado concluído de US2 com contagens separadas de contas/cartões, cobertura e timestamps distintos, comparando com os estados pendente/parcial/vazio/desconhecido já cobertos (T033, US2/AC1–AC6; partial).
- [x] T062 Adicionar ao E2E os fluxos administrativos restantes de US3: restaurar nome original, limite atingido com ação de administrar/remover, reativação por novo código válido e auditoria de teclado/axe no diálogo de remoção (T043, US3/AC1–AC8; partial).
- [x] T063 Ampliar a auditoria de segurança em `client/e2e/integration-onboarding.spec.ts`: sessão expirada sem segredo remanescente na tela, layout responsivo (360/390 px), navegação por teclado/foco e ausência de `apiKey`, `connectToken`, `itemId`, `accountId` ou “Connect Token” como texto principal no DOM (T027, FR-050, FR-051; partial).
- [x] T064 Oferecer ação secundária explícita “Voltar” no wizard (`ConnectionOnboardingWizard.tsx`/`ConnectionCodeStep.tsx`/etapa de credenciais) respeitando a etapa anterior sem perder `from`, mantendo uma única CTA primária por etapa; cobrir em `ConnectionOnboardingWizard.test.tsx` (plan: wizard focus/navigation; partial).
- [x] T065 Estender `server/src/test/java/com/deltafinance/integration/ExportIT.java` e `ConnectionRemovalIT.java` para verificar que o nome da categoria arquivada é exportado ao titular, que o fingerprint/HMAC não é exportado e que outro usuário não acessa os metadados (FR-044, T046, G6; partial).
- [x] T066 Adicionar a `server/src/test/java/com/deltafinance/integration/ConnectionRemovalIT.java` o cenário de reativação de conexão desativada (`ITEM_UNAVAILABLE`) por novo código válido em `PATCH /connections/{id}`, confirmando mesmo ID local, contas reativadas e histórico sem duplicação (US3/AC4, T044; partial).
- [x] T067 Exibir no cartão de instituição a “última tentativa” de importação (`lastImportAttemptAt`/status) além da última conclusão, com “não informado” quando ausente; atualizar `InstitutionConnectionCard.test.tsx` (FR-041, T029; partial).

---

## Phase 8: Convergence

- [x] T068 Exibir na etapa `code` do wizard um resumo compacto da configuração Meu Pluggy quando `clientIdMasked` já existir (Client ID mascarado + estado) e uma ação secundária para revisar credenciais sem perder `from`/`step`, reutilizando `AdvancedPluggyCredentialsSection` ou a etapa `credentials`; cobrir em `ConnectionOnboardingWizard.test.tsx` (FR-012, plan: wizard/credentials; partial).
- [x] T069 Completar o roteiro de screenshots em `client/screenshots/captures.ts`/`mockApi.ts` com a etapa de credenciais, resultado pendente, resultado parcial e limite atingido, usando dados fictícios sanitizados; executar `npm run screenshots -- --grep "29-integration"` e verificar ausência de segredo/Item ID integral (T048, FR-033–FR-046; partial).
- [x] T070 Adicionar ao `client/e2e/integration-onboarding.spec.ts` um cenário de retomada: preencher o código, recarregar a página e confirmar que `from`/`step=code` permanecem, o campo volta vazio e nenhum dado sensível foi para URL/storage, sem criar conexão duplicada (T025, T026, FR-049; partial).
- [x] T071 Ampliar a verificação responsiva do E2E para 390 px e para a página central, confirmando ausência de overflow horizontal e que CTA, resumo, limite e ações continuam visíveis/operáveis (T063, FR-051; partial).
- [x] T072 Estender `server/src/test/java/com/deltafinance/integration/ConnectionRemovalIT.java` para provar que, após desativação, transações, faturas e relatórios do período histórico continuam consultáveis, enquanto as contas `UNAVAILABLE` deixam de compor os saldos correntes (FR-043, FR-045, T042; partial).
