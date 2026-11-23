# Contrato — Qualidade e cobertura da conexão (F01)

**Feature**: `specs/003-bank-data-freshness`
**Contrato principal**: `specs/001-finance/contracts/openapi.yaml`
**Data**: 2026-11-22
**Status**: proposta para implementação

Este documento descreve o delta de contrato. A fonte normativa final é o
OpenAPI principal; `client/src/lib/api/schema.d.ts` deve ser regenerado.

## Princípios

- Apenas leitura. Nenhuma operação cria, altera ou força atualização de Item
  proxy.
- A operação existente `PATCH /connections/{id}` (atualização de `itemId` após
  reautorização) e as demais operações de gestão de conexões permanecem; elas
  não são refresh/update de Item proxy.
- Nenhum campo expõe `itemId` integral, Client Secret, API Key, token, payload
  bruto do provedor, `resourceId` ou valor financeiro.
- Os campos novos são **opcionais** em `Connection` e `SyncStatus` para
  compatibilidade de rollout; a ausência significa “não informado” e a UI trata
  como desconhecido.
- `lastSyncAt` continua existindo e significa processamento/sincronização local;
  não é renomeado nem reaproveitado.
- `providerLastUpdatedAt` significa sincronização no provedor, não atualização
  da instituição bancária.
- Códigos de motivo/ação são estáveis; o texto em português fica no frontend.

## Endpoint novo

### `GET /api/v1/connections/{id}/quality`

Retorna o resumo e a cobertura detalhada de uma conexão do usuário autenticado.

**Path parameter**

| Nome | Tipo | Obrigatório | Descrição |
| --- | --- | --- | --- |
| `id` | UUID | sim | ID local da conexão (não é o itemId do provedor). |

**Respostas**

| Código | Significado |
| --- | --- |
| `200` | Qualidade/cobertura da conexão. |
| `401` | Sessão ausente/expirada. |
| `404` | Conexão inexistente ou de outro titular; não revela existência. |

Não há `POST`, `PATCH` ou `DELETE` neste endpoint. Não há parâmetro de refresh.

**Exemplo de resposta**

```json
{
  "summary": {
    "state": "PARTIAL",
    "reasonCode": "COVERAGE_PARTIAL",
    "action": "AUTHORIZE_AT_BANK",
    "actionRequired": true,
    "providerLastUpdatedAt": "2026-11-22T11:00:00Z",
    "metadataCheckedAt": "2026-11-22T12:00:00Z",
    "providerResourcesCollectedAt": "2026-11-22T10:30:00Z",
    "resourcesCheckedAt": "2026-11-22T12:00:00Z",
    "resourcesCheckErrorCode": null,
    "lastImportAttemptAt": "2026-11-22T12:00:05Z",
    "lastImportAttemptStatus": "PARTIAL",
    "lastImportCompletedAt": "2026-11-22T12:00:05Z",
    "lastImportCompletedStatus": "PARTIAL",
    "lastImportErrorCode": "IMPORT_MISSING_FIELDS",
    "nextAutoSyncAt": null,
    "coverageState": "PARTIAL",
    "coverageSummary": {
      "knownProducts": 4,
      "availableProducts": 2,
      "pendingProducts": 1,
      "unavailableProducts": 0,
      "unknownProducts": 1
    }
  },
  "products": [
    {
      "product": "ACCOUNTS",
      "originAvailability": "AVAILABLE",
      "importStatus": "IMPORTED",
      "resourceCount": 2,
      "availableResourceCount": 2,
      "pendingResourceCount": 0,
      "unavailableResourceCount": 0,
      "observedAt": "2026-11-22T10:30:00Z",
      "checkedAt": "2026-11-22T12:00:05Z",
      "errorCode": null,
      "reasonCode": "ACCOUNTS_AVAILABLE",
      "action": "NONE"
    },
    {
      "product": "CREDIT_CARDS",
      "originAvailability": "PENDING_AUTHORIZATION",
      "importStatus": "PENDING",
      "resourceCount": 1,
      "availableResourceCount": 0,
      "pendingResourceCount": 1,
      "unavailableResourceCount": 0,
      "observedAt": "2026-11-22T10:30:00Z",
      "checkedAt": "2026-11-22T12:00:00Z",
      "errorCode": null,
      "reasonCode": "CREDIT_CARD_PENDING_AUTHORIZATION",
      "action": "AUTHORIZE_AT_BANK"
    },
    {
      "product": "TRANSACTIONS",
      "originAvailability": "NOT_APPLICABLE",
      "importStatus": "PARTIAL",
      "resourceCount": 0,
      "availableResourceCount": 0,
      "pendingResourceCount": 0,
      "unavailableResourceCount": 0,
      "observedAt": null,
      "checkedAt": "2026-11-22T12:00:05Z",
      "errorCode": "IMPORT_MISSING_FIELDS",
      "reasonCode": "TRANSACTIONS_NOT_A_RESOURCE",
      "action": "CHECK_AVAILABLE_DATA"
    },
    {
      "product": "INVESTMENTS",
      "originAvailability": "AVAILABLE",
      "importStatus": "IMPORTED",
      "resourceCount": 3,
      "availableResourceCount": 3,
      "pendingResourceCount": 0,
      "unavailableResourceCount": 0,
      "observedAt": "2026-11-22T10:30:00Z",
      "checkedAt": "2026-11-22T12:00:05Z",
      "errorCode": null,
      "reasonCode": "INVESTMENTS_AVAILABLE",
      "action": "NONE"
    }
  ]
}
```

## Schemas

### `ConnectionQualitySummary`

| Campo | Tipo | Obrigatório | Notas |
| --- | --- | --- | --- |
| `state` | string enum | sim | `UPDATED`, `POSSIBLY_OUTDATED`, `UNKNOWN`, `IMPORT_PENDING`, `PARTIAL`, `TEMPORARY_ERROR`, `ACTION_REQUIRED`, `NO_DATA`. |
| `reasonCode` | string | sim | Código estável; pode evoluir sem quebrar tipos. Para `UNKNOWN`, deve distinguir `PROVIDER_TIMESTAMP_MISSING`, `PROVIDER_TIMESTAMP_IN_FUTURE`, `COVERAGE_UNKNOWN` ou `NOT_YET_VERIFIED`. |
| `action` | string enum | sim | `NONE`, `COMPLETE_CONNECTION`, `REAUTHORIZE_MEU_PLUGGY`, `UPDATE_ITEM_ID`, `CHECK_CREDENTIALS`, `AUTHORIZE_AT_BANK`, `WAIT_AUTOMATIC_RETRY`, `WAIT_IMPORT`, `CHECK_AVAILABLE_DATA`. |
| `actionRequired` | boolean | sim | Ação do usuário/provedor pendente. |
| `providerLastUpdatedAt` | date-time/null | sim | Sincronização no provedor; pode ser nulo. |
| `metadataCheckedAt` | date-time/null | sim | Consulta do Delta aos metadados. |
| `providerResourcesCollectedAt` | date-time/null | sim | `resourcesCollectedAt` do provedor. |
| `resourcesCheckedAt` | date-time/null | sim | Consulta do Delta à lista de recursos. |
| `resourcesCheckErrorCode` | string/null | sim | Falha da última verificação de recursos. |
| `lastImportAttemptAt` | date-time/null | sim | Fim da última tentativa. |
| `lastImportAttemptStatus` | string/null | sim | `SUCCESS`, `PARTIAL`, `EMPTY`, `AUTH_ERROR`, `RATE_LIMITED`, `TIMEOUT`, `FAILED`. |
| `lastImportCompletedAt` | date-time/null | sim | Última conclusão. |
| `lastImportCompletedStatus` | string/null | sim | `SUCCESS`, `EMPTY`, `PARTIAL`. |
| `lastImportErrorCode` | string/null | sim | Código sanitizado. |
| `nextAutoSyncAt` | date-time/null | sim | Nulo é normal/não aplicável. |
| `coverageState` | string enum | sim | `COMPLETE`, `PARTIAL`, `UNKNOWN`, `ERROR`. |
| `coverageSummary` | object | sim | Contagens agregadas. |

### `ConnectionCoverageSummary`

| Campo | Tipo | Obrigatório |
| --- | --- | --- |
| `knownProducts` | integer | sim |
| `availableProducts` | integer | sim |
| `pendingProducts` | integer | sim |
| `unavailableProducts` | integer | sim |
| `unknownProducts` | integer | sim |

**Mapeamento de códigos de diagnóstico** (internos; não são parte do enum
público): `CURRENT`→`UPDATED`, `WAITING_PROVIDER`→`POSSIBLY_OUTDATED`,
`LOCAL_IMPORT_PENDING`→`IMPORT_PENDING`, `PARTIAL`→`PARTIAL`,
`ACTION_REQUIRED`→`ACTION_REQUIRED`,
`CONSENT_EXPIRED`→`ACTION_REQUIRED` + `reasonCode=CONSENT_EXPIRED`,
`PROVIDER_ERROR`→`TEMPORARY_ERROR` + reason do provedor e `UNKNOWN`→`UNKNOWN`.
`NO_DATA` é estado adicional para conclusão `EMPTY`. O mesmo mapa está em
`data-model.md` e no plano.

### `ConnectionProductQuality`

| Campo | Tipo | Obrigatório | Notas |
| --- | --- | --- | --- |
| `product` | string enum | sim | `ACCOUNTS`, `CREDIT_CARDS`, `TRANSACTIONS`, `INVESTMENTS`. |
| `originAvailability` | string enum | sim | `AVAILABLE`, `PARTIAL`, `PENDING_AUTHORIZATION`, `UNAVAILABLE`, `TEMPORARILY_UNAVAILABLE`, `NOT_SHARED`, `UNKNOWN`, `ERROR`, `NOT_APPLICABLE`. |
| `importStatus` | string enum | sim | `IMPORTED`, `PENDING`, `PARTIAL`, `FAILED`, `EMPTY`, `NOT_STARTED`, `UNKNOWN`. |
| `resourceCount` | integer | sim | |
| `availableResourceCount` | integer | sim | |
| `pendingResourceCount` | integer | sim | |
| `unavailableResourceCount` | integer | sim | |
| `observedAt` | date-time/null | sim | Provedor; nulo para transações. |
| `checkedAt` | date-time/null | sim | Delta. |
| `errorCode` | string/null | sim | |
| `reasonCode` | string | sim | Código estável do produto. |
| `action` | string enum | sim | Mesmo enum de ação. |

### `ConnectionQualityDetail`

```json
{
  "summary": { "$ref": "ConnectionQualitySummary" },
  "products": [ { "$ref": "ConnectionProductQuality" } ]
}
```

### `ConnectionOverallQuality`

| Campo | Tipo | Obrigatório |
| --- | --- | --- |
| `state` | string enum | sim |
| `reasonCode` | string | sim |
| `actionRequired` | boolean | sim |
| `connectionCount` | integer | sim |
| `updatedCount` | integer | sim |
| `possiblyOutdatedCount` | integer | sim |
| `unknownCount` | integer | sim |
| `importPendingCount` | integer | sim |
| `partialCount` | integer | sim |
| `temporaryErrorCount` | integer | sim |
| `actionRequiredCount` | integer | sim |
| `noDataCount` | integer | sim |

## Alterações em schemas existentes

### `Connection`

Adicionar campo opcional:

```yaml
quality:
  $ref: '#/components/schemas/ConnectionQualitySummary'
```

Atualizar descrições:

- `lastSyncAt`: “Última sincronização/processamento local da conexão. Não é
  atualização da instituição de origem.”
- `lastErrorCode`: “Código sanitizado da última falha da conexão. A visão de
  qualidade detalha as dimensões.”
- `consentExpiresAt` mantém o significado atual.
- `nextAutoSyncAt` fica dentro de `quality` (evita duplicar o campo no topo).

### `SyncStatus`

Adicionar campo opcional:

```yaml
overallQuality:
  $ref: '#/components/schemas/ConnectionOverallQuality'
```

O `SyncStatus` continua retornando `integrations`, `connections` e
`pendingJobs`. `overallQuality` é calculado no backend; o frontend não recalcula
a política.

## Códigos de motivo (`reasonCode`) iniciais

Estáveis para testes e tradução no frontend:

- `PROVIDER_SYNC_RECENT`
- `PROVIDER_SYNC_OLD`
- `PROVIDER_TIMESTAMP_MISSING`
- `PROVIDER_TIMESTAMP_IN_FUTURE`
- `METADATA_NOT_CHECKED`
- `IMPORT_IN_PROGRESS`
- `IMPORT_PENDING`
- `IMPORT_PARTIAL`
- `IMPORT_EMPTY`
- `IMPORT_FAILED`
- `IMPORT_RATE_LIMITED`
- `IMPORT_TIMEOUT`
- `CONSENT_EXPIRED`
- `AUTHORIZATION_EXPIRED`
- `CREDENTIAL_FAILURE`
- `ITEM_UNAVAILABLE`
- `ITEM_UPDATE_ERROR`
- `CONNECTION_INCOMPLETE`
- `COVERAGE_PARTIAL`
- `COVERAGE_UNKNOWN`
- `COVERAGE_ERROR`
- `RESOURCES_UNSUPPORTED`
- `TRANSACTIONS_NOT_A_RESOURCE`
- `NO_CONNECTIONS`
- `NO_IMPORT_DATA`
- `NOT_YET_VERIFIED`

## Erros

- `401` usa o `Problem` padrão de sessão.
- `404` é retornado para conexão inexistente ou de outro usuário, sem revelar
  qual dos dois casos.
- Não há erros de validação de payload porque o endpoint não tem body.
- Falha de leitura de cobertura não gera erro HTTP no GET: o detalhe retorna o
  último estado conhecido + `resourcesCheckErrorCode`.

## Contrato de compatibilidade

- Campos novos são opcionais no OpenAPI; clientes antigos continuam válidos.
- O backend sempre preenche `quality` nas respostas novas; o frontend deve
  tratar ausência (mocks antigos/rollout misto) como `UNKNOWN`.
- `lastSyncAt` não é removido, renomeado ou reinterpretado.
- `ConnectionStatus` não ganha novos valores.
- `SyncRunStatus` não ganha novos valores.
- O endpoint novo é somente leitura; não altera o fluxo de sync.
- Atualizar `specs/001-finance/contracts/openapi.yaml` e executar
  `npm run openapi:types` (ou `openapi:check`) é obrigatório.

## Testes de contrato

- `ContractSurfaceIT` deve continuar passando com o novo path.
- `IntegrationApiTest` deve verificar:
  - `GET /connections` retorna `quality` com os campos esperados;
  - `GET /connections/{id}/quality` retorna 200 para o titular, 404 para outro
    usuário e 401 sem sessão;
  - `lastSyncAt`, `providerLastUpdatedAt`, `metadataCheckedAt` e
    `lastImportCompletedAt` são distintos quando os fixtures são distintos;
  - `nextAutoSyncAt=null` aparece como `null`, não como erro;
  - nenhum itemId integral, segredo ou payload bruto aparece no JSON.
- `openapi:check` deve passar com `schema.d.ts` regenerado.
