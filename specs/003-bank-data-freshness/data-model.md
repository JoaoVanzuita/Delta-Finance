# Data Model — F01: semântica de atualização e qualidade dos dados bancários

**Feature**: `specs/003-bank-data-freshness`
**Data**: 2026-11-22
**Fonte**: `spec.md`, `research.md`, baseline F00 e código conferido na branch atual.

## Visão geral

O modelo separa quatro grupos de fatos:

1. **Saúde da conexão** — o `ConnectionStatus` existente. Não muda.
2. **Observação do provedor** — quando o Item foi sincronizado no provedor e
   quando o Delta leu metadados/recursos.
3. **Importação local** — quando o Delta concluiu uma importação e qual foi o
   resultado, incluindo tentativa e conclusão.
4. **Cobertura/status por produto** — origem (consentimento) e situação da
   importação local de contas, cartões, transações e investimentos.

Estados de qualidade são **derivados** por política; não são persistidos como
um enum único na conexão.

## Entidades persistidas

### 1. `PluggyConnection` (existente, estendida)

A entidade continua sendo o agregado da conexão/Item. `lastSyncAt` permanece
inalterado e continua sendo usado pela janela inicial de 12 meses e pela janela
diária de 7 dias (`PluggySyncService.defaultWindowFrom`). Os novos campos são
fatos independentes.

| Campo novo | Tipo | Nulo | Significado |
| --- | --- | --- | --- |
| `provider_last_updated_at` | `timestamptz` | sim | Valor de `lastUpdatedAt` do Item, interpretado como **sincronização no provedor**, nunca como atualização da instituição. |
| `metadata_checked_at` | `timestamptz` | sim | Quando o Delta leu com sucesso os metadados do Item (`GET /items/{id}`). |
| `provider_resources_collected_at` | `timestamptz` | sim | Valor de `resourcesCollectedAt` do Item: quando o provedor coletou a lista de recursos. Não é data de transação nem frescor. |
| `resources_checked_at` | `timestamptz` | sim | Quando o Delta tentou ler a lista de recursos (`GET /items/{id}/resources`), com sucesso ou falha. |
| `resources_check_error_code` | `varchar(64)` | sim | Código estável da última falha de verificação de recursos; nulo em sucesso. |
| `has_resources_pending_authorization` | `boolean` | sim | Valor informado pelo Item; `null` significa não lido/não aplicável. Não substitui a contagem por produto. |
| `last_import_attempt_at` | `timestamptz` | sim | Quando a última tentativa de importação terminou (sucesso ou falha). |
| `last_import_attempt_status` | `varchar(16)` | sim | Status da última tentativa: `SUCCESS`, `PARTIAL`, `EMPTY`, `AUTH_ERROR`, `RATE_LIMITED`, `TIMEOUT`, `FAILED`. |
| `last_import_error_code` | `varchar(64)` | sim | Código sanitizado da última tentativa, quando houver. |
| `last_import_completed_at` | `timestamptz` | sim | Quando a última importação **concluída** terminou. Só atualiza em `SUCCESS`, `EMPTY` ou `PARTIAL`; não é atualizada em falha. |
| `last_import_completed_status` | `varchar(16)` | sim | Status da última importação concluída (`SUCCESS`, `EMPTY`, `PARTIAL`). |

Campos existentes preservados: `consent_expires_at`, `next_auto_sync_at`,
`last_sync_at`, `last_error_code`, `consecutive_failures`, `status`,
`external_item_id_enc/hash`, `institution_name_enc`, `display_name_enc`,
`reserved_balance_treatment`.

**Regras de transição:**

- `observeItem(item, now)`:
  - `provider_last_updated_at = item.lastUpdatedAt()` (inclusive `null`; não
    preservar valor antigo como se fosse atual).
  - `provider_resources_collected_at = item.resourcesCollectedAt()`.
  - `has_resources_pending_authorization = item.hasResourcesPendingAuthorization()`.
  - `metadata_checked_at = now`.
  - `consent_expires_at`/`next_auto_sync_at` continuam sendo atualizados pelo
    método existente.
- `recordCoverageCheck(now, errorCode)`:
  - `resources_checked_at = now`.
  - `resources_check_error_code = errorCode` (nulo em sucesso).
  - Linhas de produto só são substituídas em sucesso; em falha, permanecem as
    últimas conhecidas.
- `recordImportAttempt(finishedAt, status, errorCode)`:
  - `last_import_attempt_at = finishedAt`.
  - `last_import_attempt_status = status`.
  - `last_import_error_code = errorCode`.
  - Se `status` ∈ {`SUCCESS`, `EMPTY`, `PARTIAL`}:
    `last_import_completed_at = finishedAt` e
    `last_import_completed_status = status`.
  - Falhas não avançam `last_import_completed_at`.
- `clearProviderFactsForItemChange()` (usado na troca de itemId):
  - limpa `provider_last_updated_at`, `provider_resources_collected_at`,
    `metadata_checked_at`, `resources_checked_at`,
    `resources_check_error_code`, `has_resources_pending_authorization`;
  - limpa as linhas de `connection_product_status` antes da nova coleta, para
    não exibir cobertura de outro consentimento;
  - remove/reinicia a linha de `provider_investment_sync` da conexão para
    `UNKNOWN` até a nova leitura; posições e histórico de investimentos
    permanecem;
  - não apaga contas/transações/investimentos nem o histórico.

### 2. `connection_product_status` (nova)

Uma linha por `(user_id, connection_id, product)` para os produtos cuja cobertura
atual não existe em outra tabela.

| Campo | Tipo | Nulo | Regra |
| --- | --- | --- | --- |
| `id` | `uuid` | não | PK. |
| `user_id` | `uuid` | não | Escopo obrigatório; compõe a FK com `connection_id`. |
| `connection_id` | `uuid` | não | FK para `pluggy_connection(user_id, id)` com `on delete cascade`. |
| `product` | `varchar(32)` | não | `ACCOUNTS`, `CREDIT_CARDS` ou `TRANSACTIONS`. |
| `origin_availability` | `varchar(32)` | não | `AVAILABLE`, `PARTIAL`, `PENDING_AUTHORIZATION`, `UNAVAILABLE`, `TEMPORARILY_UNAVAILABLE`, `NOT_SHARED`, `UNKNOWN`, `ERROR` ou `NOT_APPLICABLE`. |
| `resource_count` | `integer` | não | Total de recursos conhecidos do produto; 0 quando não aplicável. |
| `available_resource_count` | `integer` | não | Recursos `AVAILABLE`. |
| `pending_resource_count` | `integer` | não | Recursos `PENDING_AUTHORISATION`/`PENDING_AUTHORIZATION`. |
| `unavailable_resource_count` | `integer` | não | Recursos `UNAVAILABLE`/`TEMPORARILY_UNAVAILABLE`. |
| `import_status` | `varchar(16)` | não | `IMPORTED`, `PENDING`, `PARTIAL`, `FAILED`, `EMPTY`, `NOT_STARTED` ou `UNKNOWN`. |
| `import_error_code` | `varchar(64)` | sim | Código sanitizado da importação do produto. |
| `observed_at` | `timestamptz` | sim | `resourcesCollectedAt` do provedor para a linha de cobertura; nulo para transações. |
| `checked_at` | `timestamptz` | sim | Quando o Delta verificou a cobertura ou concluiu a importação do produto. |
| `created_at`, `updated_at`, `version` | padrão | não | Convenções de `BaseEntity`. |

**Constraints:**

- PK `id`.
- Unique `(user_id, connection_id, product)`.
- FK composta `(user_id, connection_id)` → `pluggy_connection(user_id, id)`
  `on delete cascade`.
- Check de `product`, `origin_availability`, `import_status` e contagens
  `>= 0`.
- Índice `(user_id, connection_id)` para leitura da lista/detalhe.
- Linhas ausentes (conexões antigas, primeira leitura) são sintetizadas na
  visão como `UNKNOWN`/`NOT_STARTED`; não há backfill.

**Produtos e fontes:**

| Produto | Origem da disponibilidade | Origem da importação local |
| --- | --- | --- |
| `ACCOUNTS` | `connection_product_status` (tipo `ACCOUNT` da lista de recursos) | Resultado de `AccountImportService` |
| `CREDIT_CARDS` | `connection_product_status` (tipo `CREDIT_CARD_ACCOUNT`) | Resultado de `AccountImportService` (cartões e Bills associados) |
| `TRANSACTIONS` | `NOT_APPLICABLE` — não existe tipo de recurso de transações | Resultado de `TransactionImportService` |
| `INVESTMENTS` | `provider_investment_sync` (existente) | `ProviderInvestmentSync.scope/errorCode` + resultado da importação |

**Bills/faturas:** são importadas a partir dos cartões. O listener de Bills
isola falhas e não bloqueia contas/cartões; nesta entrega o produto
`CREDIT_CARDS` representa o compartilhamento do cartão, e o detalhe de Bills
continua no módulo de faturas. Uma falha de Bills não é convertida em
“cartão não compartilhado”; o erro permanece no histórico/observabilidade
existente.

**Por que transações estão nesta tabela?** Porque o usuário precisa ver a
situação local de transações ao lado de contas/cartões, mas a origem não tem um
recurso próprio. A linha de transações tem `origin_availability =
NOT_APPLICABLE` e carrega somente `import_status`/`import_error_code`.

**Por que investimentos não estão nesta tabela?** `provider_investment_sync` já
armazena escopo, contagens, `resourcesCollectedAt`, `lastSyncedAt` e
`errorCode`. Duplicar criaria duas verdades. A API de qualidade faz a composição
na leitura.

### 3. `ProviderInvestmentSync` (existente, reutilizada)

Sem alteração de schema. A qualidade de investimentos é derivada de:

- `scope`: `AVAILABLE`, `NOT_SHARED`, `PENDING_AUTHORIZATION`, `UNKNOWN`,
  `ERROR`.
- `resourceCount`, `availableResourceCount`, `pendingResourceCount`,
  `unavailableResourceCount`.
- `resourcesCollectedAt`: data da lista de recursos do provedor.
- `lastSyncedAt`: data da leitura local de investimentos.
- `errorCode`: falha de leitura/importação.

Mapeamento para a visão de qualidade:

| `scope`/erro | `originAvailability` | `importStatus` |
| --- | --- | --- |
| `AVAILABLE`, sem erro | `AVAILABLE` ou `PARTIAL` se houver pendentes/indisponíveis | `IMPORTED` |
| `PENDING_AUTHORIZATION` | `PENDING_AUTHORIZATION` | `PENDING` |
| `NOT_SHARED` | `NOT_SHARED` | `NOT_STARTED` (ou `EMPTY` quando a importação concluiu sem posições) |
| `ERROR` | `ERROR` | `FAILED` |
| `UNKNOWN`/sem linha | `UNKNOWN` | `UNKNOWN`/`NOT_STARTED` |

### 4. `SyncRun` (existente, fonte operacional)

Continua sendo o histórico imutável de cada tentativa, com retenção de 90 dias.
Não é substituído. A conexão mantém os últimos fatos de importação para que a
visão de qualidade não dependa de um `sync_run` expirado. O histórico detalhado
continua em `GET /sync/runs`.

## Estruturas derivadas (não persistidas)

### `ConnectionQualitySummary`

| Campo | Tipo | Observação |
| --- | --- | --- |
| `state` | enum | `UPDATED`, `POSSIBLY_OUTDATED`, `UNKNOWN`, `IMPORT_PENDING`, `PARTIAL`, `TEMPORARY_ERROR`, `ACTION_REQUIRED`, `NO_DATA`. |
| `reasonCode` | string | Código estável do motivo dominante. Para `UNKNOWN`, obrigatório distinguir `PROVIDER_TIMESTAMP_MISSING`, `PROVIDER_TIMESTAMP_IN_FUTURE`, `COVERAGE_UNKNOWN` ou `NOT_YET_VERIFIED`. |
| `action` | enum | `NONE`, `COMPLETE_CONNECTION`, `REAUTHORIZE_MEU_PLUGGY`, `UPDATE_ITEM_ID`, `CHECK_CREDENTIALS`, `AUTHORIZE_AT_BANK`, `WAIT_AUTOMATIC_RETRY`, `WAIT_IMPORT`, `CHECK_AVAILABLE_DATA`. |
| `actionRequired` | boolean | `true` quando há ação do usuário/provedor pendente. |
| `providerLastUpdatedAt` | instante | Sincronização no provedor. |
| `metadataCheckedAt` | instante | Consulta do Delta aos metadados. |
| `providerResourcesCollectedAt` | instante | Coleta da lista de recursos pelo provedor. |
| `resourcesCheckedAt` | instante | Consulta do Delta à lista de recursos. |
| `resourcesCheckErrorCode` | string | Falha da última verificação de recursos. |
| `lastImportAttemptAt` | instante | Última tentativa de importação. |
| `lastImportAttemptStatus` | enum | Status da última tentativa. |
| `lastImportCompletedAt` | instante | Última importação concluída. |
| `lastImportCompletedStatus` | enum | Status da última conclusão. |
| `lastImportErrorCode` | string | Código da última tentativa. |
| `nextAutoSyncAt` | instante | Próxima atualização automática do provedor; nulo é normal. |
| `coverageState` | enum | `COMPLETE`, `PARTIAL`, `UNKNOWN`, `ERROR`. |
| `coverageSummary` | objeto | Contagens de produtos conhecidos, disponíveis, pendentes, indisponíveis e desconhecidos. |

### `ConnectionProductQuality`

| Campo | Tipo | Observação |
| --- | --- | --- |
| `product` | enum | `ACCOUNTS`, `CREDIT_CARDS`, `TRANSACTIONS`, `INVESTMENTS`. |
| `originAvailability` | enum | Estados da tabela de cobertura/`ProviderInvestmentSync`; `NOT_APPLICABLE` para transações. |
| `importStatus` | enum | `IMPORTED`, `PENDING`, `PARTIAL`, `FAILED`, `EMPTY`, `NOT_STARTED`, `UNKNOWN`. |
| `resourceCount` | inteiro | Recursos conhecidos. |
| `availableResourceCount` | inteiro | Recursos disponíveis. |
| `pendingResourceCount` | inteiro | Recursos pendentes de autorização. |
| `unavailableResourceCount` | inteiro | Recursos indisponíveis/temporariamente indisponíveis. |
| `observedAt` | instante | Quando o provedor coletou a lista, quando aplicável. |
| `checkedAt` | instante | Quando o Delta verificou/importou. |
| `errorCode` | string | Código sanitizado. |
| `reasonCode` | string | Explicação estável, ex.: `TRANSACTIONS_NOT_A_RESOURCE`. |
| `action` | enum | Ação específica daquele produto, quando houver. |

### `ConnectionOverallQuality`

Síntese de todas as conexões do usuário, para `SyncStatus`:

- `state` e `reasonCode` pelo mesmo precedence da qualidade individual.
- `connectionCount`.
- contadores por estado: `updatedCount`, `possiblyOutdatedCount`,
  `unknownCount`, `importPendingCount`, `partialCount`,
  `temporaryErrorCount`, `actionRequiredCount`, `noDataCount`.
- `actionRequiredCount`.

## Enums

### `ConnectionQualityState`

`UPDATED`, `POSSIBLY_OUTDATED`, `UNKNOWN`, `IMPORT_PENDING`, `PARTIAL`,
`TEMPORARY_ERROR`, `ACTION_REQUIRED`, `NO_DATA`.

Semântica de `UPDATED`: **sincronização do provedor recente** dentro da cadência
configurada; não significa que a instituição bancária atualizou os dados. O
rótulo da UI deve deixar isso explícito.

**Mapeamento canônico dos códigos de diagnóstico** (não persistidos; não são um
segundo enum de API):

| Código diagnóstico | Estado API/spec | Observação |
| --- | --- | --- |
| `CURRENT` | `UPDATED` | Sincronização recente do provedor. |
| `WAITING_PROVIDER` | `POSSIBLY_OUTDATED` | Provedor fora da cadência. |
| `LOCAL_IMPORT_PENDING` | `IMPORT_PENDING` | Job ativo de sync/reconciliação. |
| `PARTIAL` | `PARTIAL` | Importação/cobertura parcial. |
| `ACTION_REQUIRED` | `ACTION_REQUIRED` | Consentimento/autorização/credencial/Item. |
| `CONSENT_EXPIRED` | `ACTION_REQUIRED` + `reasonCode=CONSENT_EXPIRED` | Condição de ação. |
| `PROVIDER_ERROR` | `TEMPORARY_ERROR` + reason do provedor | Rate limit/timeout/indisponibilidade. |
| `UNKNOWN` | `UNKNOWN` | Exige um dos reason codes abaixo. |

`NO_DATA` é estado adicional da API/spec para última conclusão `EMPTY`; não é
código de diagnóstico.

**`UNKNOWN` — reason codes mínimos:** `PROVIDER_TIMESTAMP_MISSING`
(timestamp do provedor ausente), `PROVIDER_TIMESTAMP_IN_FUTURE` (data
inconsistente), `COVERAGE_UNKNOWN` (cobertura não determinada) e
`NOT_YET_VERIFIED` (primeira sincronização/evidência ainda não produzida). A UI
usa o reason code para explicar qual dimensão está desconhecida; a cobertura
detalhada por produto continua sendo a fonte para `COVERAGE_UNKNOWN`.

### `ProductOriginAvailability`

`AVAILABLE`, `PARTIAL`, `PENDING_AUTHORIZATION`, `UNAVAILABLE`,
`TEMPORARILY_UNAVAILABLE`, `NOT_SHARED`, `UNKNOWN`, `ERROR`, `NOT_APPLICABLE`.

### `ProductImportStatus`

`IMPORTED`, `PENDING`, `PARTIAL`, `FAILED`, `EMPTY`, `NOT_STARTED`, `UNKNOWN`.

## Regras de derivação da qualidade

Precedência (a primeira condição aplicável vence):

1. **AÇÃO NECESSÁRIA**: `ConnectionStatus` em `AUTHORIZATION_EXPIRED`,
   `CREDENTIAL_FAILURE`, `ACTION_REQUIRED`, `ITEM_UNAVAILABLE` ou
   `INCOMPLETE`; ou `lastErrorCode` de consentimento/autorização/credencial.
2. **ERRO TEMPORÁRIO**: última tentativa `RATE_LIMITED`, `TIMEOUT` ou
   `PROVIDER_UNAVAILABLE`/falha transitória, sem job ativo.
3. **IMPORTAÇÃO PENDENTE**: job ativo (`QUEUED`, `RUNNING`, `RETRY`) para a
   conexão.
4. **PARCIAL**: última conclusão `PARTIAL`, ou cobertura com pelo menos um
   produto disponível e outro pendente/indisponível/desconhecido, ou
   `resourcesCheckErrorCode` com cobertura anterior preservada.
5. **SEM DADOS**: última conclusão `EMPTY` (o provedor respondeu sem dados
   importáveis). Uma conexão nova ainda não sincronizada é `UNKNOWN` (ou
   `IMPORT_PENDING`, se houver job ativo), não `NO_DATA`.
6. **DESCONHECIDO**: evidência insuficiente, timestamp do provedor
   ausente/inconsistente, cobertura inteiramente desconhecida/erro sem produto
   conhecido, ou primeira sincronização ainda não concluída.
7. **POSSIVELMENTE DESATUALIZADO**: `providerLastUpdatedAt` presente, não
   futuro além da tolerância, e mais antigo que a cadência + tolerância.
8. **ATUALIZADO (provedor)**: `providerLastUpdatedAt` presente dentro da
   cadência + tolerância, sem estados anteriores.

Regras complementares:

- `nextAutoSyncAt = null` não entra na precedência e nunca gera erro.
- Códigos transitórios considerados pela política: `RATE_LIMITED`, `TIMEOUT`,
  `PROVIDER_UNAVAILABLE`, `IMPORT_FAILED`, `JOB_TIMEOUT`, `INTERRUPTED`.
- `metadataCheckedAt` recente não torna a origem atualizada; só prova a consulta
  do Delta.
- `resourcesCollectedAt` não é data de transação nem frescor.
- `lastImportCompletedAt` não é atualização da origem.
- Um produto `PENDING_AUTHORIZATION` gera `action = AUTHORIZE_AT_BANK` e
  `actionRequired = true`, mesmo que a conexão esteja saudável.
- Cobertura `UNKNOWN` não é convertida em `NOT_SHARED`.
- Falha de leitura não apaga linhas conhecidas; atualiza `resourcesCheckedAt` e
  `resourcesCheckErrorCode`.
- Reserva: se `providerLastUpdatedAt` está no futuro além de 2 horas, o estado é
  `UNKNOWN` com `reasonCode = PROVIDER_TIMESTAMP_IN_FUTURE`; o valor bruto pode
  ser exibido como “data informada pelo provedor” com aviso, nunca como fresco.

## Regras de migração e dados existentes

- Migration aditiva após V019: `V020__connection_quality_and_product_status.sql`.
- Nenhuma migration antiga é editada.
- Sem backfill de timestamps do provedor: conexões antigas ficam `UNKNOWN` até a
  próxima observação.
- Sem apagar contas/transações/investimentos. A nova tabela é operacional e tem
  FK cascade apenas para remoção definitiva da conexão.
- `AccountDeletionService` deve apagar `connection_product_status` antes de
  `pluggy_connection` (ou confiar no cascade, mantendo a contagem explícita).
- `ExportDatasetCatalog` deve exportar os novos campos da conexão e as linhas de
  `connection_product_status` (sem itemId, token ou payload bruto).
- Retenção: os fatos de qualidade da conexão permanecem enquanto a conexão
  existir; `sync_run` continua com retenção de 90 dias.

## Invariantes de teste

- Dois usuários não enxergam qualidade/cobertura um do outro.
- Nenhuma consulta de qualidade usa `findById` sem `user_id`.
- `lastSyncAt` continua controlando a janela de 12 meses/7 dias.
- Falha/lista vazia/leitura truncada não remove dados financeiros nem cobertura
  anterior.
- Reprocessar a mesma janela não duplica dados nem linhas de status.
- `nextAutoSyncAt=null` é “não se aplica”.
- Nenhum timestamp de provedor é fabricado com `clock.now()`.
- Nenhum itemId integral, token, payload bruto ou valor financeiro aparece em
  DTO, log, exportação, teste ou screenshot.
