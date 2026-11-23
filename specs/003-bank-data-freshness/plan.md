# Implementation Plan: F01 — Semântica de atualização e qualidade dos dados bancários

**Branch**: `feature/roadmap-f01-bank-freshness` | **Date**: 2026-11-22 | **Spec**: [`spec.md`](./spec.md)

**Input**: Feature specification from `specs/003-bank-data-freshness/spec.md`

**Nota**: este plano não implementa código. Ele define o modelo, o fluxo, os
contratos, a migração, a compatibilidade, os testes e as mudanças de UI para a
F01.

## Summary

A F01 adiciona uma camada de **qualidade e cobertura** por conexão sem alterar a
fila, o scheduler, o retry/backoff, a recuperação de jobs, a idempotência, a
janela inicial de 12 meses, a janela diária de 7 dias ou a reconciliação mensal.

A solução:

1. persiste fatos independentes na conexão: sincronização informada pelo
   provedor, consulta de metadados pelo Delta, coleta/verificação da lista de
   recursos e tentativa/conclusão da importação local;
2. normaliza a cobertura de contas, cartões e transações em uma nova tabela,
   reutilizando `provider_investment_sync` para investimentos;
3. deriva um estado de qualidade por política própria, sem sobrecarregar
   `ConnectionStatus`;
4. expõe um resumo em `Connection`, um detalhe somente leitura em
   `GET /connections/{id}/quality` e uma síntese em `SyncStatus.overallQuality`;
5. atualiza a UI de conexões/sincronização para separar saúde da conexão,
   frescor do provedor, consulta do Delta, importação local e cobertura por
   produto, com linguagem que não promete refresh bancário.

## Technical Context

**Language/Version**: Java 25; Spring Boot 4.1.x; Spring Security; Spring Data
JPA; TypeScript 6; React 19; Vite; Tailwind CSS 4.

**Primary Dependencies**: PostgreSQL 18 + Flyway; TanStack Query; OpenAPI 3.1;
JUnit 5; Testcontainers; MockWebServer/`PluggyStub`; Vitest; Testing Library;
Playwright; axe.

**Storage**: PostgreSQL. Nova migration aditiva `V020` após `V019`; nenhuma
migration antiga editada.

**Testing**: testes unitários de política/normalização; integração com
Testcontainers e `PluggyStub`; contrato (`ContractSurfaceIT`, OpenAPI);
migração; frontend (Vitest/Testing Library); E2E Playwright; a11y axe.

**Target Platform**: servidor Linux self-hosted via Docker Compose; SPA web
responsiva; instalação familiar/LAN, sem finalidade comercial.

**Project Type**: aplicação web existente com `server/` (monólito modular
Spring Boot) e `client/` (SPA React).

**Performance Goals**:

- leitura de qualidade sem chamada externa: `GET /connections` e
  `GET /connections/{id}/quality` usam apenas dados locais;
- lista de conexões com consultas em lote para cobertura e jobs ativos, sem
  N+1 novo;
- uma chamada adicional de `/items/{id}/resources` por sincronização
  (trade-off documentado), reutilizando o rate limiter existente.

**Constraints**:

- não reescrever `SyncScheduler`, `SyncJobService`, fila, retry/backoff,
  recuperação de jobs ou idempotência;
- não criar endpoint de atualização manual de Item proxy;
- não contabilizar cotas Open Finance localmente;
- não remover dados válidos em falha/lista vazia/parcial;
- não guardar payload bruto, `resourceId`, itemId integral, token ou valor
  financeiro;
- `lastSyncAt` permanece com o significado atual e continua alimentando a janela
  de 12 meses/7 dias;
- `providerLastUpdatedAt` é “sincronização no provedor”, não “atualização
  bancária”;
- `nextAutoSyncAt=null` é normal/não aplicável;
- cobertura de recursos vazia só é conclusiva com página completa e
  `resourcesCollectedAt` preenchido.

**Scale/Scope**: instalação familiar, limite padrão de 5 conexões por usuário
(`delta.pluggy.connection-limit`), múltiplos usuários independentes, sem
compartilhamento de conexões. A feature é operacional e de leitura; não altera
regras financeiras.

## Baseline e evidência

Snapshot: `specs/002-baseline-inventory/baseline/`, commit
`a6eef76310483596b8be504a909191811ec31b50`, data 2026-11-22. A branch corrente
foi conferida; os fatos abaixo foram observados no código atual.

| ID | Relação com a F01 | Uso no plano |
| --- | --- | --- |
| `INV-003` | Fundações compartilhadas de criptografia, auditoria, erros e sync | Não criar abstração paralela; reutilizar `Clock`, `AuditService`, `EncryptedValueReader` e padrões de erro. |
| `INV-004` | `FinancialAccount.lastSyncAt` é importação local | Não usar como frescor da origem; a UI deve rotular corretamente. |
| `INV-007` | Conexões, fila durável e scheduler | A feature só adiciona observação/leitura; não altera a fila. |
| `INV-008` | Credenciais, cache, rate limit e cliente HTTP | Reutilizar `PluggyAuthClient`, `PluggyDataClient` e `PluggyRateLimiter`; estados de ação existentes. |
| `INV-031` | OpenAPI com 64 paths/87 operações | Atualizar contrato, regenerar `schema.d.ts`, passar `openapi:check`. |
| `FLOW-SYNC-CONNECTION` | Enfileiramento, importação, idempotência, retry e recuperação | Preservar; a coleta de qualidade é um passo adicional, não um novo pipeline. |
| `FLOW-RECONCILE` | Janela histórica mensal de 12 meses | Não é frescor; não usar como prova de atualização. |
| `INV-FIN-018` | Última sincronização relevante é local e por filtro | Não criar timestamp global de origem. |
| `INV-FIN-019` | Falha isolada; dados preservados | Qualidade degrada, dados financeiros permanecem. |
| `INV-FIN-020` | Rate limit/backoff e reprocessamento idempotente | Status de pendência/erro temporário devem refletir isso sem duplicar. |
| `INV-FIN-022` | Ausência em leitura completa não apaga histórico | Cobertura “não compartilhado” só com leitura completa; nunca apagar. |
| `INV-FIN-023` | Falha de investimentos não interrompe contas/cartões/transações | Cobertura de investimentos continua isolada em `provider_investment_sync`. |
| `INV-02`/`INV-03` | Payload real e semântica de `lastUpdatedAt` pendentes | Validar em homologação; usar “sincronização no provedor” e `UNKNOWN` quando ausente. |
| `KF-001`–`KF-003` | Falhas preexistentes em `InvoiceIT` | Comparar a execução atual; cobertas por `EXC-F01-001`; não corrigir nem classificar como regressão da F01. |
| `G1`, `G3`–`G9` | Guardrails da F00 | Aplicados nas seções de fluxo, migração, contrato, testes e evidência. |

### Fatos confirmados na branch corrente

- `PluggyModels.PluggyItem` já possui `lastUpdatedAt`, `resourcesCollectedAt`,
  `products`, `hasResourcesPendingAuthorization` e `nextAutoSyncAt`.
- `PluggyDataClient.getItem` mapeia esses campos e
  `PluggyDataClient.listItemResources` já lê a lista de recursos.
- `PluggyConnection` persiste `consentExpiresAt`, `nextAutoSyncAt` e
  `lastSyncAt`; `updateProviderMetadata` grava instituição, consentimento e
  `nextAutoSyncAt`, mas não os timestamps de qualidade.
- `ConnectionView` e o schema OpenAPI `Connection` não expõem frescor/cobertura.
- `PluggySyncService.defaultWindowFrom` usa `connection.getLastSyncAt()` para
  decidir entre 12 meses e 7 dias; esse campo não pode ser repurposado.
- `PluggySyncService`, `ConnectionService.add` e
  `ItemReconciliationService.reconcile` têm fluxos de importação separados e
  precisam compartilhar o registro de qualidade.
- `InvestmentImportService` já deriva cobertura de investimentos de
  `/items/{id}/resources` e grava `provider_investment_sync`.
- `ConnectionsList` rotula `lastSyncAt` como “Última leitura” e oferece
  “Sincronizar agora”; `overallSyncState` chama de “Atualizado” o que é apenas
  `lastSuccessfulSyncAt` local.
- `SyncStatusPanel` já separa ação necessária e falha temporária, mas o estado
  geral ainda depende do sucesso local.

## Constitution Check

*GATE: deve passar antes da Phase 0 e ser reavaliado após o design.*

| Princípio / gate | Status | Evidência do plano |
| --- | --- | --- |
| I. Integridade financeira | PASS | A feature não calcula valores, não converte moeda e não zera saldos. Qualidade é metadado; falha não vira zero. |
| II. Não duplicação econômica | PASS | Nenhuma transação, fatura ou movimento é criado/alterado; apenas leitura de estados existentes. |
| III. Isolamento por usuário | PASS | Novas consultas/repositórios exigem `userId`; `GET /connections/{id}/quality` usa `findByIdAndUserId`; teste com dois titulares. |
| IV. Proteção criptográfica e segredos | PASS | Nenhum novo segredo; não expor itemId, tokens ou payload. A nova tabela contém apenas estados/contagens. |
| V. Arquitetura modular | PASS | Serviços em `connections.application`, repositórios em `connections.domain`, controller em `connections.api`; sem ciclos; `ModuleBoundaryTest` como gate. |
| VI. Persistência imutável e evolutiva | PASS | V020 aditiva; nenhuma V001–V019 editada; `MigrationIT` em banco vazio e migrado. |
| VII. Contrato OpenAPI | PASS | Novo path/schemas documentados; `schema.d.ts` regenerado; `ContractSurfaceIT` e `openapi:check`. |
| VIII. Reuso e evolução incremental | PASS | Reutiliza `/resources`, `provider_investment_sync`, `SyncRun`, `PluggyStub` e rate limiter; não reescreve fila/scheduler/importação. |
| IX. Integração bancária com semântica | PASS | Separa saúde, sincronização do provedor, consulta Delta, importação local e cobertura; não promete refresh; `nextAutoSyncAt=null` normal. |
| X. Automação explicável | PASS | Política determinística e testada; estados explicáveis; sem alteração de automação financeira. |
| XI. Backend como autoridade | PASS | `ConnectionQualityPolicy`/service calcula estado/action; frontend apenas apresenta rótulos. |
| XII. UX e acessibilidade | PASS | Divulgação progressiva (resumo no card, detalhe em drawer), estados explícitos, sem promessa de tempo real, axe/teclado. |
| XIII. Testes | PASS com `EXC-F01-001` | Unitários, integração, contrato, migração, UI, E2E, a11y e regressão de sync; falhas preexistentes de `InvoiceIT` cobertas pela exceção temporária aprovada. |
| XIV. Observabilidade sem vazamento | PASS | Logs com connectionId/estado/código; sem payload/valor; auditoria existente preservada. |
| XV. Documentação e evidência | PASS | Atualizar OpenAPI, docs, runbook e ADR-0006; registrar limitações e validação real pendente. |
| Portão financeiro | PASS | Nenhuma regra financeira alterada; testes de preservação e idempotência são regressão obrigatória. |
| Portão de integração bancária | PASS (escopo F01) | A F01 contribui com estado/frescor/cobertura; não declara importação real validada. `INV-02`/`INV-03` permanecem como evidência manual. |

**Exceção temporária de gate aprovada — `EXC-F01-001`**:
`./mvnw verify` continua vermelho por `KF-001`–`KF-003`, preexistentes e fora do
escopo. A execução direcionada de `InvoiceIT` em 2026-11-22 22:59 reproduziu
exatamente **29 testes, 3 falhas** (`KF-001` a `KF-003`), sem outra falha.

| Campo | Registro |
| --- | --- |
| ID | `EXC-F01-001` |
| Falhas cobertas | `KF-001`, `KF-002`, `KF-003` em `InvoiceIT` |
| Evidência | execução de 2026-11-22 22:59: 29 testes, 3 falhas, mesmos valores do baseline |
| Responsável | responsável do projeto / F05 |
| Aprovação | confirmada pelo responsável do projeto em 2026-11-22, registrada nesta solicitação |
| Prazo | 2027-01-31 (data-alvo; revisar no planejamento da F05) |
| Plano de correção | corrigir `KF-001`–`KF-003` na F05; a F01 só aceita a entrega se as três falhas permanecerem idênticas e nenhuma falha nova aparecer |
| Condição de encerramento | `T060` executa `./mvnw verify`, compara os três casos e registra a evidência; qualquer divergência ou falha nova bloqueia a F01 |

## Project Structure

### Documentation (esta feature)

```text
specs/003-bank-data-freshness/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── connection-quality.md
├── checklists/
│   └── requirements.md
└── tasks.md                  # gerado depois por /speckit.tasks
```

### Source Code (repository root)

```text
server/
├── src/main/java/com/deltafinance/
│   ├── connections/
│   │   ├── api/                 # ConnectionController, SyncController, DTOs
│   │   ├── application/         # ConnectionService, PluggySyncService, SyncStateService,
│   │   │                        # SyncQueryService, novo ConnectionQualityService,
│   │   │                        # ConnectionCoverageService, ConnectionQualityRecorder
│   │   ├── config/              # SyncConfig, novo ConnectionQualityProperties
│   │   └── domain/              # PluggyConnection, novo ConnectionProductStatus, enums
│   ├── integrations/
│   │   └── infrastructure/      # PluggyModels, PluggyDataClient (reutilizados)
│   ├── investments/
│   │   └── application/         # InvestmentImportService (inalterado),
│   │                            # InvestmentCoverageService (novo; leitura/reset)
│   ├── privacy/application/     # ExportDatasetCatalog, AccountDeletionService
│   └── shared/                  # Clock, AuditService, erros, paginação (reutilizados)
├── src/main/resources/db/migration/
│   └── V020__connection_quality_and_product_status.sql
└── src/test/java/com/deltafinance/
    ├── unit/connections/ConnectionQualityPolicyTest.java
    ├── unit/connections/ConnectionCoverageNormalizerTest.java
    ├── unit/connections/PluggyConnectionQualityTest.java
    ├── integration/ConnectionQualityIT.java
    ├── integration/ConnectionCoverageIT.java
    ├── integration/ConnectionQualityStatesIT.java
    ├── integration/ConnectionQualityPreservationIT.java
    ├── integration/SyncRecoveryIT.java (estender)
    ├── integration/ConnectionStateIT.java (estender)
    ├── integration/SyncJobIT.java (estender)
    ├── integration/ItemIdChangeIT.java (estender)
    ├── integration/MigrationIT.java (estender)
    ├── integration/ContractSurfaceIT.java (path novo)
    ├── api/IntegrationApiTest.java (estender)
    ├── integration/ConnectionRemovalIT.java (estender)
    └── integration/ExportIT.java (novo dataset/campos)

client/
├── src/features/integration/
│   ├── components/ConnectionsList.tsx      # resumo + CTA com copy correta
│   ├── components/ConnectionQualityDrawer.tsx  # novo detalhe
│   ├── components/SyncStatusPanel.tsx      # overallQuality do backend
│   ├── pages/IntegrationSetupPage.tsx      # badge geral
│   ├── syncLabels.ts                       # rótulos e ações
│   └── __tests__/ConnectionsList.test.tsx, SyncStatus.test.tsx,
│       ConnectionQualityDrawer.test.tsx
├── src/lib/api/domains/integrations.ts     # quality API
├── src/lib/api/schema.d.ts                 # regenerado
├── src/lib/query-keys.ts                   # connectionQuality
└── src/lib/invalidation.ts                 # invalidação

specs/001-finance/contracts/openapi.yaml    # delta de contrato
docs/features.md, docs/screens.md, docs/operations.md
docs/runbooks/pluggy-acceptance.md
docs/adr/0006-connection-quality-and-freshness.md
```

**Structure Decision**: manter o monólito modular e a SPA existentes. A feature
fica no módulo `connections`, reutiliza `integrations`/`investments` por serviços
de aplicação e não cria módulo novo. O detalhe de qualidade é uma leitura do
agregado de conexão + cobertura; não há controller acessando repositório nem
entidade JPA atravessando a API.

## Decisões de pesquisa

Resumo; detalhes e alternativas em [`research.md`](./research.md).

1. `lastUpdatedAt` = “sincronização no provedor”, não “atualização bancária”.
2. `/items/{id}/resources` é a fonte de cobertura; `products` não é prova.
3. Lista vazia só é `NOT_SHARED` com página completa e `resourcesCollectedAt`
   preenchido.
4. Contas/cartões/transações usam tabela nova; investimentos reutilizam
   `provider_investment_sync`.
5. Qualidade é derivada por política própria; `ConnectionStatus` não muda.
6. `Connection` recebe resumo; detalhe em endpoint próprio; `SyncStatus` recebe
   `overallQuality`.
7. `InvestmentImportService` não é alterado nesta entrega; a chamada adicional
   de `/resources` é um trade-off documentado.
8. Migration aditiva sem backfill; conexões antigas ficam `UNKNOWN` até o próximo
   sync.
9. UI separa saúde e qualidade, troca “Sincronizar agora” por “Verificar dados
   disponíveis” e não usa “Atualizado” para sucesso local.

## Design

### 1. Modelo e semântica

Quatro dimensões independentes, expostas separadamente:

| Dimensão | Campo/fonte | Nunca significa |
| --- | --- | --- |
| Sincronização no provedor | `provider_last_updated_at` ← `lastUpdatedAt` | Atualização da instituição bancária |
| Consulta do Delta | `metadata_checked_at` e `resources_checked_at` | Atualização da origem |
| Importação local | `last_import_attempt_at/status`, `last_import_completed_at/status` | Sincronização da origem |
| Cobertura | `connection_product_status` + `provider_investment_sync` | Saúde da conexão |

`lastSyncAt` permanece como está e continua alimentando
`PluggySyncService.defaultWindowFrom` e o histórico/health. Nenhum campo antigo é
renomeado. Nenhum timestamp de origem é preenchido com `clock.now()`.

### 2. Persistência e migração

**V020 — `connection_quality_and_product_status.sql`** (aditiva):

1. `alter table pluggy_connection add column` para os 11 fatos de qualidade
   listados em [`data-model.md`](./data-model.md), com checks para os enums de
   importação e sem backfill.
2. `create table connection_product_status` com:
   - PK, unique `(user_id, connection_id, product)`, FK composta para
     `pluggy_connection(user_id, id) on delete cascade`, índice de leitura;
   - `product` ∈ {`ACCOUNTS`, `CREDIT_CARDS`, `TRANSACTIONS`};
   - `origin_availability`, contagens e `import_status` com checks;
   - `observed_at`, `checked_at`, `import_error_code`, timestamps de auditoria.
3. Comentários de coluna/tabela explicando:
   - `provider_last_updated_at` é sincronização do provedor;
   - `resources_checked_at` é consulta do Delta;
   - `provider_resources_collected_at` é a coleta do provedor;
   - transações não têm recurso próprio;
   - investimentos continuam em `provider_investment_sync`.

Nenhuma linha de dados existente é removida. Conexões antigas têm campos nulos e
são apresentadas como “não verificado/desconhecido” até a próxima sincronização.
`MigrationIT` cobre banco vazio, banco migrado e reaplicação.

### 3. Componentes de backend

#### `ConnectionCoverageService` (novo, `connections.application`)

Responsabilidades:

- ler `/items/{id}/resources` via `PluggyDataClient`, com API Key do
  `PluggyAuthClient` e renovação única em 401;
- normalizar tipos `ACCOUNT`/`CREDIT_CARD_ACCOUNT` e estados
  `AVAILABLE`/`PENDING_AUTHORISATION` (e variante americana)/
  `UNAVAILABLE`/`TEMPORARILY_UNAVAILABLE`;
- produzir `ResourceCoverageSnapshot` (página completa/incompleta, contagens por
  produto, erro);
- persistir somente contas/cartões; não persistir investimentos, `resourceId` ou
  payload bruto;
- em falha transitória do provedor, registrar `resources_checked_at` +
  `resources_check_error_code` e preservar as linhas anteriores; em
  `PluggyRateLimitedException`, `SyncCancelledException` ou falha de
  autorização, propagar para o fluxo de sync respeitar retry/backoff;
- em endpoint não suportado/conector direto, retornar `UNKNOWN`/não aplicável,
  nunca `NOT_SHARED`;
- não falhar a sincronização inteira por cobertura de metadados (exceto
  rate-limit/cancelamento/autorização).

#### `ConnectionQualityRecorder` (novo, `connections.application`)

Centraliza a escrita dos fatos para os três caminhos de importação
(`PluggySyncService.sync`, `ConnectionService.add`,
`ItemReconciliationService.reconcile`):

- `observeItem(connection, item, checkedAt)`: timestamps do provedor,
  consentimento, `nextAutoSyncAt`, `hasResourcesPendingAuthorization`;
- `recordCoverage(connection, snapshot, checkedAt)`: upsert de
  `connection_product_status` e campos de verificação;
- `recordImportOutcome(connection, outcome, finishedAt, status, errorCode)`:
  tentativa/conclusão e status por produto;
- `clearProviderFactsForItemChange(connection)`: ao trocar itemId, limpa os
  fatos de qualidade e linhas de cobertura do consentimento anterior, sem apagar
  dados financeiros. Também remove/reinicia a linha de `provider_investment_sync`
  da conexão para `UNKNOWN` até a nova leitura, para não exibir cobertura de
  investimentos do consentimento antigo. As posições e o histórico de
  investimentos permanecem.

`ConnectionImportOutcome` (record interno, não persistido):

```text
accounts: IMPORTED | FAILED | NOT_ATTEMPTED
cards:    IMPORTED | FAILED | NOT_ATTEMPTED
transactions: IMPORTED | PARTIAL | EMPTY | FAILED | NOT_ATTEMPTED
investments: IMPORTED | PENDING | FAILED | NOT_SHARED | UNKNOWN | NOT_ATTEMPTED
```

A granularidade de cartões é a mesma de contas (o `AccountImportService` importa
ambos); Bills/faturas ficam associadas a cartões. Investimentos continuam
gravando `provider_investment_sync`; o recorder não duplica essa tabela.

#### `ConnectionQualityPolicy` (novo, `connections.application`)

Função pura/determinística que recebe:

- `PluggyConnection` (status, erros, timestamps, `nextAutoSyncAt`);
- linhas de `connection_product_status`;
- `ProviderInvestmentSync` (via view de aplicação);
- job ativo da conexão;
- `Clock`/`Instant now` e configuração de cadência (24h + 2h).

A cadência/tolerância fica em `ConnectionQualityProperties`
(`delta.quality.provider-cadence`/`future-tolerance`, defaults 24h/2h) para não
acoplar a política ao `SyncProperties` do scheduler. A classe fica em
`connections/config` e é registrada com `@EnableConfigurationProperties` (mesmo
padrão de `SyncConfig`). Nenhuma propriedade existente do sync é alterada.

Retorna `ConnectionQualitySummary`/`ConnectionProductQuality`/`overallQuality`.
Não acessa rede nem banco. Testável sem Spring/Testcontainers.

**Precedência** (detalhada em `data-model.md`):

`ACTION_REQUIRED` > `TEMPORARY_ERROR` > `IMPORT_PENDING` > `PARTIAL` >
`NO_DATA` > `UNKNOWN` > `POSSIBLY_OUTDATED` > `UPDATED`.

**Mapa canônico de estados/diagnóstico** (o mesmo em `data-model.md` e
`contracts/connection-quality.md`; os códigos de diagnóstico não são persistidos
nem fazem parte do enum público):

| Código diagnóstico | Estado de API/spec | Observação |
| --- | --- | --- |
| `CURRENT` | `UPDATED` | Sincronização recente do provedor; não é origem bancária. |
| `WAITING_PROVIDER` | `POSSIBLY_OUTDATED` | Provedor fora da cadência. |
| `LOCAL_IMPORT_PENDING` | `IMPORT_PENDING` | Job ativo de sync/reconciliação. |
| `PARTIAL` | `PARTIAL` | Importação/cobertura parcial. |
| `ACTION_REQUIRED` | `ACTION_REQUIRED` | Consentimento/autorização/credencial/Item. |
| `CONSENT_EXPIRED` | `ACTION_REQUIRED` + `reasonCode=CONSENT_EXPIRED` | Condição específica dentro de ação necessária. |
| `PROVIDER_ERROR` | `TEMPORARY_ERROR` + reason do provedor | Rate limit/timeout/indisponibilidade. |
| `UNKNOWN` | `UNKNOWN` | Evidência insuficiente; exige `reasonCode`. |
| — | `NO_DATA` | Estado adicional para última conclusão `EMPTY`. |

`UNKNOWN` DEVE ser acompanhado de `reasonCode` que distinga, no mínimo,
`PROVIDER_TIMESTAMP_MISSING`, `PROVIDER_TIMESTAMP_IN_FUTURE`,
`COVERAGE_UNKNOWN` e `NOT_YET_VERIFIED`. O estado `UPDATED` continua limitado à
sincronização do provedor, nunca à origem bancária.

Regras relevantes:

- `UPDATED` = provedor sincronizou dentro da cadência; o rótulo não afirma
  atualização bancária.
- Conexão nova, nunca sincronizada, sem job ativo → `UNKNOWN` com
  `reasonCode=NOT_YET_VERIFIED`; com job ativo → `IMPORT_PENDING`. `NO_DATA` só
  ocorre após conclusão `EMPTY`.
- `nextAutoSyncAt=null` não entra na política.
- `metadataCheckedAt` recente não torna a origem fresca.
- `providerLastUpdatedAt` futuro > 2h → `UNKNOWN` com
  `PROVIDER_TIMESTAMP_IN_FUTURE`.
- Produto pendente de autorização gera `AUTHORIZE_AT_BANK` e
  `actionRequired=true`, mesmo com conexão saudável.
- Cobertura parcial/desconhecida não apaga linhas conhecidas.
- `lastImportCompletedAt` antigo com tentativa recente falha mostra tentativa e
  conclusão separadas.

#### `ConnectionQualityService` (novo, `connections.application`)

Orquestra leitura e montagem:

- `summaries(userId, connections)`: carrega em lote
  `connection_product_status`, cobertura de investimentos e jobs ativos;
  aplica a política; retorna mapa por connectionId. Para “importação pendente”,
  considera apenas jobs `SYNC_CONNECTION`/`RECONCILE` com `connectionId`;
  `RECALCULATE_INVOICE` e jobs de integração não contam como importação da
  conexão.
- `detail(userId, connectionId)`: valida posse com
  `findByIdAndUserId`; retorna `summary + products`.
- `overall(userId, connections, summaries)`: agrega estados e contagens para
  `SyncStatus`.
- Nunca chama o provedor. Toda a leitura é local.

#### `InvestmentCoverageService` (novo, `investments.application`)

Consulta em lote `ProviderInvestmentSync` por `userId` e lista de
`connectionId`, retornando uma view (`scope`, contagens, `resourcesCollectedAt`,
`lastSyncedAt`, `errorCode`). Também expõe `resetForItemChange(userId,
connectionId)` para remover/reiniciar a cobertura de investimentos quando o
itemId muda; posições e histórico permanecem. Mantém o módulo `connections` sem
acessar o repositório/entidade de investimentos e evita ciclo (dependência
`connections -> investments.application` já existente).

### 4. Fluxo de sincronização

O fluxo existente é preservado; os passos abaixo são inseridos.

#### `PluggySyncService.sync`

1. Mantém `recordSyncAttempt`, `markSyncing`, claim/lock/watchdog/cancelamento.
2. Após `getItem` bem-sucedido, antes da validação de estado:
   `recordItemObservation` (providerLastUpdatedAt, consentExpiresAt,
   nextAutoSyncAt, resourcesCollectedAt, hasPending, metadataCheckedAt).
3. Mantém `SyncStateService.fromItem`; estados de ação continuam iguais.
4. Novo: `ConnectionCoverageService.collect` + `recordCoverage`.
   - Falha transitória de recursos não impede contas/transações/investimentos;
   - Rate limit/cancelamento/autorização propagam para o mecanismo existente.
5. Mantém `AccountImportService`, `InvestmentImportService` (inalterado) e
   `TransactionImportService` na mesma ordem.
6. Registra `ConnectionImportOutcome` por produto.
7. Mantém `connection.recordSync(finishedAt, SYNCED)`,
   `integration.recordSyncSuccess`, `SyncRun.finish`, métricas, auditoria,
   sugestões.
8. Novo: `recordImportAttempt`/`completed` e persistência da conexão com os
   fatos de qualidade. `lastSyncAt` continua sendo gravado como hoje.
9. Caminhos `fail`/`interrupted`: registram tentativa/status e preservam as
   linhas de cobertura; não avançam conclusão nem timestamp de origem.

#### `ConnectionService.add`

- Após `activate`/save, registra a observação do Item e, se não houver falha de
  estado, coleta cobertura.
- No caminho de falha de estado, registra a tentativa (`AUTH_ERROR` etc.) sem
  marcar importação concluída e sem apagar dados/cobertura anterior.
- Mantém a importação inicial de contas/investimentos/transações e o `SyncRun`.
- Registra o outcome e retorna `ConnectionView` com qualidade.
- Nenhuma mudança na janela inicial de 12 meses (continua via
  `lastSyncAt == null`).

#### `ItemReconciliationService.reconcile`

- Antes de trocar o itemId, mantém a validação do novo Item.
- Ao trocar, limpa os fatos de qualidade/cobertura do consentimento anterior
  (não apaga dados financeiros).
- Registra a observação do novo Item, coleta cobertura (se possível) e
  importa de forma idempotente.
- Mantém `connection.recordSync`, `SyncRun` e reconciliação de histórico.
- Em falha de estado/importação, registra a tentativa e mantém a última
  conclusão/cobertura conhecida; não apaga dados financeiros.
- Se a coleta falhar, a cobertura nova fica `UNKNOWN`, não a antiga.

#### `ConnectionService.remove`

- `deleteHistory=true`: FK cascade remove `connection_product_status`; a
  exclusão explícita pode ser mantida para contagem/auditoria.
- `deleteHistory=false`: mantém conexão e qualidade histórica, com status
  `ITEM_UNAVAILABLE`.

### 5. API e DTOs

#### `Connection` (lista e mutações)

Adicionar `quality: ConnectionQualitySummary` (opcional no contrato). Manter
todos os campos atuais. A lista `/connections` e `/sync/status` passam a
retornar o resumo sem carregar a cobertura detalhada. `ConnectionService.list`
usa o mapa em lote; `add`/`rename`/`update` consultam a qualidade de uma conexão
após a operação.

#### `GET /api/v1/connections/{id}/quality`

Novo endpoint de leitura, descrito em
[`contracts/connection-quality.md`](./contracts/connection-quality.md):

- `ConnectionController.quality(@PathVariable UUID id)`;
- `ConnectionQualityService.detail(authenticatedUser.requireId(), id)`;
- `200` com `{ summary, products }`, `401`, `404`;
- sem body e sem semântica de refresh.

A operação existente `PATCH /connections/{id}` (atualização de `itemId` após
reautorização) e as demais operações de gestão de conexões permanecem; nenhuma
delas é refresh de Item proxy. A F01 não adiciona operação de update/refresh de
Item no provedor.

#### `SyncStatus`

Adicionar `overallQuality` (opcional) calculado por
`ConnectionQualityService.overall`. O frontend usa esse campo para o painel;
não recalcula a política.

#### OpenAPI e tipos

- Atualizar `specs/001-finance/contracts/openapi.yaml` com:
  - path `/connections/{id}/quality`;
  - schemas `ConnectionQualitySummary`, `ConnectionCoverageSummary`,
    `ConnectionProductQuality`, `ConnectionQualityDetail`,
    `ConnectionOverallQuality`;
  - `Connection.quality` e `SyncStatus.overallQuality`;
  - descrições de `lastSyncAt` e dos novos timestamps.
- Rodar `npm run openapi:types` e commitar `client/src/lib/api/schema.d.ts`.
- `ContractSurfaceIT` e `npm run openapi:check` são gates.

### 6. Política de qualidade (resumo operacional)

| Condição | Estado | Ação principal |
| --- | --- | --- |
| Consentimento/autorização/credencial/Item indisponível | `ACTION_REQUIRED` | Reautorizar no Meu Pluggy, trocar itemId, revisar credenciais ou completar a conexão |
| Rate limit/timeout/provedor indisponível, sem job ativo | `TEMPORARY_ERROR` | Aguardar retry automático |
| Job ativo para a conexão | `IMPORT_PENDING` | Aguardar importação |
| Última conclusão `PARTIAL` ou cobertura parcial | `PARTIAL` | Autorizar no banco ou verificar dados disponíveis |
| Última conclusão `EMPTY` | `NO_DATA` | Verificar cobertura/dados disponíveis |
| Provedor sincronizou dentro de 24h + 2h | `UPDATED` | Nenhuma; rótulo “provedor sincronizou recentemente” |
| Provedor sincronizou há mais de 26h | `POSSIBLY_OUTDATED` | Verificar dados disponíveis |
| Timestamp ausente/inconsistente, cobertura inteiramente desconhecida ou primeira sync | `UNKNOWN` | Verificar dados disponíveis; não afirmar frescor |

A dimensão “origem bancária” permanece desconhecida quando não há evidência
específica; `UPDATED` se refere ao provedor e a UI deve dizer isso.

### 7. Frontend

#### `syncLabels.ts`

Adicionar mapas:

- `qualityStateLabels` / `qualityStateHints`;
- `qualityActionLabels`;
- `productLabels`;
- `originAvailabilityLabels`;
- `productImportStatusLabels`;
- `reasonCodeMessages` (quando necessário).

Alterar rótulos existentes:

- `SYNCED`: “Sincronizada” (saúde), não “Atualizado”;
- `overallSyncState` deixa de ser a autoridade; usar `overallQuality` do backend,
  com fallback para `UNKNOWN` se o campo estiver ausente;
- “Sincronizar agora” → “Verificar dados disponíveis”;
- “Última leitura” → três rótulos distintos.

#### `ConnectionsList`

- Cabeçalho: badge de saúde (`status`) + badge de qualidade (`quality.state`),
  visualmente e semanticamente separados.
- Bloco de timestamps:
  - “Sincronização no provedor” (`providerLastUpdatedAt`), com helper
    “Informado pelo provedor para este Item; não confirma atualização na
    instituição.”;
  - “Consulta do Delta” (`metadataCheckedAt`), com helper “Quando o Delta leu os
    metadados/recursos disponíveis.”;
  - “Importação local concluída” (`lastImportCompletedAt`), com helper “Quando o
    Delta terminou de importar para o banco local.”.
- Resumo de cobertura por produto com contagens e estado; link/botão
  “Ver qualidade e cobertura”.
- Mensagens de ação baseadas em `quality.action/reasonCode`, não apenas em
  `lastErrorCode`. `actionRequired` considera `quality.actionRequired` e/ou
  `requiresUserAction(status)`; uma cobertura pendente de autorização no banco
  aparece mesmo com a conexão saudável.
- `nextAutoSyncAt` nulo: “Atualização automática do provedor: não se aplica”
  somente no detalhe; nunca alerta.
- CTA manual com helper text: “Consulta e importa o que o provedor já
  disponibilizou. Não solicita atualização imediata à instituição.”
- A CTA chama o endpoint existente `POST /connections/{id}/sync`; a
  idempotência de `SyncJobService.enqueue` é preservada, sem novo job duplicado.
- Mensagem de sucesso: “Consulta enfileirada. O resultado aparecerá no histórico;
  isso não atualiza a instituição de origem.”
- Evitar cards aninhados: o resumo fica no card; o detalhe vai para drawer.

#### `ConnectionQualityDrawer` (novo)

- Abre por conexão; busca `GET /connections/{id}/quality` sob demanda.
- Mostra:
  - resumo/estado + motivo + ação;
  - timestamps primários e, em disclosure, os de cobertura
    (`providerResourcesCollectedAt`, `resourcesCheckedAt`);
  - lista/tabela de produtos com disponibilidade, importação, contagens,
    `observedAt`/`checkedAt`, erro e ação;
  - transações com nota “não é um recurso separado; depende de contas/cartões e
    da importação local”;
  - investimentos com a cobertura existente;
  - `nextAutoSyncAt` nulo como “não se aplica”.
- Acessibilidade: drawer com título, foco, teclado, tabela/lista semântica,
  estados não dependentes só de cor, alvos ≥44px.

#### `SyncStatusPanel`

- Usar `statusQuery.data.overallQuality` para o estado geral e contadores por
  estado.
- A lista de ações necessárias inclui conexões com `quality.actionRequired` e/ou
  `requiresUserAction(status)`, para capturar cobertura pendente de autorização
  no banco mesmo quando a conexão está saudável.
- Manter “Última tentativa”/“Última sincronização bem-sucedida” como dados
  locais da integração, com rótulos explícitos (“tentativa local”, “sucesso
  local”).
- Ações necessárias e falhas temporárias continuam separadas; usar
  `overallQuality.state` para o alerta temporário e não usar
  `lastSuccessfulSyncAt` como prova de frescor.
- Descrição existente “consultar agora não atualiza a instituição de origem” é
  mantida/realçada.

#### `IntegrationSetupPage`

- Badge do cabeçalho usa `overallQuality` da query `syncStatus` já usada/cacheada
  por `SyncStatusPanel` (mesma query key), sem nova chamada; fallback para
  `UNKNOWN` quando a API antiga não retornar o campo.
- Nenhuma mudança de navegação/rota; sem redesign de Dashboard (F03).

#### Query keys/invalidação

- `queryKeys.connectionQuality(id) = ['connection-quality', id]`.
- `invalidateIntegrationViews` invalida `connection-quality` além de
  `connections`, `syncStatus`, `syncRuns`, `integration`.
- Após sync/add/remove/rename/credenciais, o drawer e o painel são atualizados.

### 8. Compatibilidade e rollout

- Campos novos opcionais no OpenAPI; backend novo sempre preenche, frontend
  trata ausência como desconhecido.
- Sem backfill; conexões antigas mostram “não verificado” até o próximo sync.
- `lastSyncAt` e `ConnectionStatus` não mudam.
- `SyncRunStatus`, `ProviderInvestmentScope` e `provider_investment_sync` não
  mudam.
- `InvestmentImportService` não é alterado nesta entrega.
- O endpoint novo é somente leitura e user-scoped.
- Preservar o `PATCH /connections/{id}` existente (itemId/reautorização) e as
  demais operações de conexão; nenhuma operação nova de refresh/update de Item
  proxy é adicionada.
- Migração aditiva funciona em banco vazio e migrado. Rollback: não criar
  migração de reversão; a versão anterior deve operar com o schema aditivo
  (colunas nulas/tabela ignorada) ou restaurar backup. Se o Flyway da versão
  anterior não conhecer V020, o runbook deve manter a migration no classpath da
  release ou orientar restauração; não remover colunas/tabela automaticamente.
- Importação/exportação/privacidade:
  - `ExportDatasetCatalog` inclui `connection_product_status` e os novos campos;
  - `AccountDeletionService` remove a nova tabela (ou usa cascade) e continua
    apagando `sync_run`/`pluggy_connection`;
  - `RetentionJob` não muda; `sync_run` continua 90 dias, fatos da conexão
    permanecem com a conexão.

## Testing Strategy

### Testes unitários

- `ConnectionQualityPolicyTest`: matriz de estados, precedência, timestamps
  nulos/futuros/antigos, `nextAutoSyncAt=null`, saúde × qualidade, ação por
  produto, cobertura parcial/desconhecida, `lastImportAttempt` vs
  `lastImportCompleted`.
- `ConnectionCoverageNormalizerTest`: tipos ACCOUNT/CREDIT_CARD_ACCOUNT/
  investimento/desconhecido; estados AVAILABLE/PENDING_AUTHORISATION/
  PENDING_AUTHORIZATION/UNAVAILABLE/TEMPORARILY_UNAVAILABLE; página completa vs
  truncada; lista vazia com/sem `resourcesCollectedAt`; endpoint não suportado.
- `PluggyConnectionQualityTest` (domínio): transições de
  `observeItem`/`recordCoverage`/`recordImportAttempt`/`recordImportCompleted`/
  `clearProviderFactsForItemChange`; nenhum `clock.now()` para timestamp de
  origem.

### Testes de integração

- **`ConnectionQualityIT` (novo, US1)**: `GET /connections` com três timestamps
  distintos, campos nulos, `nextAutoSyncAt=null`, `lastSyncAt` local e
  saúde × qualidade independentes.
- **`ConnectionCoverageIT` (novo, US2)**: `GET /connections/{id}/quality` com
  200 para titular, 404/401; cobertura accounts/cards/investments/transactions,
  estados available/pending/unavailable/unknown/not-shared, lista vazia com/sem
  `resourcesCollectedAt`, página truncada, falha de `/resources` preservando
  cobertura, lista/detalhe consistentes, dois usuários isolados e nenhum
  itemId/segredo/payload.
- **`ConnectionQualityStatesIT` (novo, US3)**: `/sync/status` com
  `overallQuality`, ação necessária vs erro temporário vs pendência vs parcial
  vs desconhecido, mapeamento dos códigos diagnósticos e `reasonCode` de
  `UNKNOWN`.
- **`ConnectionQualityPreservationIT` (novo, US4)**: falha do provedor, lista
  vazia, leitura truncada, 429/Retry-After, importação parcial, timestamp de
  origem não avançado, cobertura anterior preservada e segunda sync idempotente.
- **`SyncRecoveryIT` (estender)**: falha do provedor, lista vazia, leitura
  truncada, credenciais recusadas e remoção preservam contas/transações/
  investimentos e cobertura anterior; qualidade vira erro/parcial/desconhecido,
  não “atualizado”.
- **`ConnectionStateIT` (estender)**: consentimento expirado → ação necessária,
  timestamps de observação preservados, sem importação e sem apagar dados.
- **`SyncJobIT` (estender)**: job ativo → `IMPORT_PENDING`; rate limit →
  `TEMPORARY_ERROR`; enfileiramento repetido não duplica.
- **`ImportIntegrityIT`/`InvestmentImportIT`**: continuam passando sem alteração
  de comportamento; cobertura de investimentos não muda.
- **`ItemIdChangeIT` (estender)**: troca de itemId limpa a cobertura antiga de
  contas/cartões e reinicia a de investimentos; novas evidências substituem;
  posições e histórico financeiro permanecem.
- **`MigrationIT` (estender)**: V020 aplica em banco vazio/migrado; tabela,
  colunas, checks, unique e FK; reaplicação sem pendências.
- **`ContractSurfaceIT`**: novo path presente no OpenAPI e no controller.
- **`IntegrationApiTest`**: contrato JSON do resumo/detalhe, 401/404, campos
  sanitizados e preservação do `PATCH /connections/{id}` de `itemId`.
- **`ExportIT`**: novo dataset/campos exportados; `AccountDeletionService`
  remove a nova tabela.
- **`ConnectionRemovalIT` (estender)**: `deleteHistory=true` remove a nova
  tabela por cascade; `deleteHistory=false` preserva conexão/qualidade
  histórica e não apaga contas/transações.
- **`ModuleBoundaryTest`**: repositórios novos exigem `userId`; sem ciclos.
- **`SecretHandlingIT`/`LanHttpSecurityIT`**: sem regressão de segredos.

### Testes de contrato

- `openapi:lint` e `openapi:check`;
- `ContractSurfaceIT` (paths);
- `IntegrationApiTest` (payload/erros);
- `schema.d.ts` regenerado e limpo no diff.

### Testes de frontend

- `ConnectionsList.test.tsx`:
  - três timestamps com rótulos corretos; nulos como “não informado”;
  - saúde e qualidade separadas;
  - cobertura parcial/desconhecida;
  - CTA “Verificar dados disponíveis” e copy sem promessa de refresh;
  - `nextAutoSyncAt` nulo sem erro.
- `ConnectionQualityDrawer.test.tsx` (novo):
  - carrega detalhe; mostra produtos/contagens/ações;
  - transações como não-recurso;
  - estado de erro/desconhecido; foco/teclado; `expectNoA11yViolations`.
- `SyncStatus.test.tsx`:
  - usa `overallQuality`;
  - ação necessária vs erro temporário vs pendente vs parcial vs desconhecido;
  - não chama sucesso local de “Atualizado”.
- `IntegrationSetupPage` (se houver teste): badge geral.
- Atualizar testes/fixtures que hoje esperam “Atualizado” ou “Sincronizar agora”
  (`SyncStatus.test.tsx`, `integration-setup.spec.ts`) para os novos rótulos e
  para `quality`/`overallQuality`.
- `npm run format:check`, `npm run typecheck`, `npm run lint`.

### E2E e acessibilidade

- Atualizar mocks de `client/e2e/integration-setup.spec.ts`,
  `a11y.spec.ts` e `a11y-app.spec.ts` com os campos opcionais.
- Novo cenário em `integration-setup.spec.ts`:
  - conexão com provedor sincronizado, consulta Delta e importação local
    distintas;
  - cobertura pendente/desconhecida;
  - abrir drawer, verificar rótulos e ação;
  - CTA manual não promete refresh.
- `npm run test:e2e` e `npm run screenshots` nos breakpoints afetados
  (desktop/mobile), com evidência visual.
- axe/teclado no drawer e nos cards.

### Validação manual de usabilidade

- Cenário com 5 participantes (SC-003/SC-007): distinguir “sincronização no
  provedor”, “importação local” e “desconhecido”; identificar produtos
  pendentes/indisponíveis em até 30s.
- Registrar resultado e eventuais ajustes de rótulo/hierarquia.
- Se não for possível recrutar participantes, registrar a limitação e usar
  revisão heurística como evidência provisória; não declarar SC-003/SC-007
  cumpridos sem teste.

### Gates de execução

1. `cd server && ./mvnw verify` — aplicar `EXC-F01-001`, comparar `KF-001`–`KF-003`; nenhuma falha nova.
2. `cd client && npm run verify && npm run format:check`.
3. `cd client && npm run test:e2e` e `npm run screenshots` (UI alterada).
4. `npm run openapi:check`.
5. `MigrationIT` e `ContractSurfaceIT` verdes.
6. `docs/review-checklist.md` aplicado ao endpoint/migração/tela.
7. Nenhum segredo/PII/payload bruto em diff, logs, fixtures ou screenshots.

## Documentação e ADR

- Atualizar `specs/001-finance/contracts/openapi.yaml` e
  `client/src/lib/api/schema.d.ts`.
- Atualizar `docs/features.md` (integração/qualidade), `docs/screens.md`
  (tela de integração/drawer) e `docs/operations.md` (semântica dos timestamps,
  cobertura e limites).
- Atualizar `docs/runbooks/pluggy-acceptance.md` com a verificação de
  qualidade/cobertura e a distinção provedor × Delta × importação.
- Criar `docs/adr/0006-connection-quality-and-freshness.md` com:
  contexto, decisão (`lastUpdatedAt` = sync do provedor; cobertura por recursos;
  sem refresh manual; política separada), alternativas e consequências.
  Observação: `docs/adr/` está ausente na baseline (`GAP-ADR`) e ADRs
  0001/0004/0005 são citados em documentos; criar o diretório/ADR-0006 sem
  reescrever decisões históricas.
- Registrar `INV-02`/`INV-03` como validação manual restante; não declarar
  semântica bancária comprovada sem payload real.
- Registrar `KF-001`–`KF-003` como dívida preexistente e exceção `EXC-F01-001`, com data/execução.

## Riscos e investigações restantes

| Risco/Investigação | Impacto | Mitigação |
| --- | --- | --- |
| `lastUpdatedAt` real do Item proxy pode diferir da documentação | Frescor do provedor pode ficar `UNKNOWN` | Rótulo “sincronização no provedor”; validação `INV-02/03`; nunca “origem atualizada”. |
| `/resources` não suportado em conector direto | Cobertura desconhecida | `UNKNOWN`, não `NOT_SHARED`; UI explica; sem bloquear importação. |
| `statusDetail`/warnings e estados `UPDATING`/`PARTIAL_SUCCESS` não parseados nesta entrega | Transações parciais sem motivo detalhado do provedor; um Item ainda em atualização pode aparecer como possivelmente desatualizado | Mostrar status local e “verificar dados disponíveis”; registrar melhoria futura; não afirmar estado do provedor não observado. |
| Chamada extra de `/resources` | Consumo de rate limit; pode adiar a importação financeira se ocorrer 429 antes dela | Rate limiter existente; limite familiar; monitorar. Se a taxa real exigir, mover a coleta para depois das importações ou compartilhar o snapshot com `InvestmentImportService`. |
| Duas fontes de cobertura (nova tabela + `provider_investment_sync`) | Divergência de leitura | Quality service compõe por produto; documentação explícita; testes de investimentos. |
| Migração/rollback | Schema novo ignorado por versão antiga | Aditiva, sem backfill; `MigrationIT`; deploy/rollback documentado. |
| `KF-001`–`KF-003` | `mvnw verify` vermelho | Cobertas por `EXC-F01-001`; comparar; corrigir na F05. |
| Exportação/exclusão da nova tabela | Dados operacionais órfãos ou export incompleto | Incluir em `ExportDatasetCatalog`/`AccountDeletionService` e testes. |
| UX com muitos estados | Carga cognitiva | Resumo no card + drawer progressivo; uma CTA primária; testes de usabilidade. |

## Work Packages (para `/speckit.tasks`)

1. **WP1 — Persistência e domínio**: V020, campos/enums, entidade
   `ConnectionProductStatus`, repositórios user-scoped, `MigrationIT`.
2. **WP2 — Coleta e registro**: `ConnectionCoverageService`,
   `ConnectionQualityRecorder`, normalizador, integração nos três fluxos
   (`PluggySyncService`, `ConnectionService.add`,
   `ItemReconciliationService`), testes de recuperação/preservação.
3. **WP3 — Política e leitura**: `ConnectionQualityPolicy`,
   `ConnectionQualityService`, `InvestmentCoverageService`, batch queries,
   testes unitários e `ConnectionQualityIT`/`ConnectionCoverageIT`/
   `ConnectionQualityStatesIT`/`ConnectionQualityPreservationIT`.
4. **WP4 — API e contrato**: DTOs, controller, OpenAPI, `schema.d.ts`,
   `ContractSurfaceIT`, `IntegrationApiTest`, export/privacidade.
5. **WP5 — UI**: labels, `ConnectionsList`, `ConnectionQualityDrawer`,
   `SyncStatusPanel`, `IntegrationSetupPage`, query keys/invalidação, testes
   Vitest/a11y.
6. **WP6 — Fechamento**: E2E/screenshots, docs/ADR, runbook, gates completos,
   comparação KF, revisão de tasks.

## Post-Design Constitution Check

Após o design, os gates continuam **PASS**, com a exceção temporária aprovada
`EXC-F01-001` para `KF-001`–`KF-003`:

- o modelo não altera regras financeiras nem totais;
- as consultas novas são user-scoped e o endpoint usa 404 para terceiros;
- os DTOs não transportam segredos, itemId integral, `resourceId` ou payload;
- a migration é aditiva e testada;
- o contrato OpenAPI e os tipos são atualizados;
- a fila/scheduler/retry/importação existentes não são reescritos;
- a política é determinística e o backend é a autoridade;
- a UI mantém acessibilidade e não promete refresh;
- os testes cobrem unitário, integração, contrato, migração, UI, E2E e
  regressão de sync.

## Complexity Tracking

Nenhuma violação constitucional permanente. A exceção temporária
`EXC-F01-001` cobre as três falhas preexistentes de `InvoiceIT` e tem
responsável, prazo, plano de correção e condição de encerramento registrados na
seção Constitution Check. Não há novo módulo, novo projeto, nova fila ou
reescrita de importação. A única tabela nova (`connection_product_status`) e o
único endpoint novo (`GET /connections/{id}/quality`) são justificados por:

- necessidade de cobertura normalizada para contas/cartões/transações, que não
  existe no modelo atual;
- necessidade de detalhe sob demanda sem inflar a lista de conexões;
- separação explícita entre saúde, frescor do provedor, consulta do Delta e
  importação local.

O trade-off de uma chamada adicional de `/resources` por sync está registrado em
`research.md` e será monitorado; não altera a fila nem o rate limiter.

## Out of Scope

- Reescrever `SyncScheduler`, `SyncJobService`, fila, retry/backoff, recuperação,
  cancelamento ou idempotência.
- Criar endpoint/ação de atualização manual de Item proxy.
- Contabilizar cotas Open Finance localmente.
- Remover dados financeiros em resposta vazia/parcial/falha.
- Corrigir `KF-001`–`KF-003` ou refatorar faturas.
- Redesenhar Dashboard/navegação global (F03).
- Implementar webhooks, descoberta automática de Items ou Pluggy Connect.
- Declarar comprovada a semântica bancária de `lastUpdatedAt` sem payload real.
