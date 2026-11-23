# Inventário — frontend `integration`

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura de código/testes) — `observed`
**Referências**: FR-003, FR-008; US1 AC1

## Rota

| Rota | Página | Layout |
| --- | --- | --- |
| `/settings/integration` | `IntegrationSetupPage` | `SettingsLayout` |

## Página e componentes

| Item | Caminho | Observação |
| --- | --- | --- |
| Página | `client/src/features/integration/pages/IntegrationSetupPage.tsx` | Estado geral, credenciais, conexões, limite e painel de sync |
| Formulário de conexão | `client/src/features/integration/components/ConnectionForm.tsx` | Adiciona um `itemId` por vez |
| Lista de conexões | `client/src/features/integration/components/ConnectionsList.tsx` | Renomear/restaurar, atualizar `itemId`, sync manual, tratamento de saldo reservado, desativar e excluir histórico |
| Credenciais | `client/src/features/integration/components/CredentialsDialog.tsx` | Client ID/Secret write-only; validação antes de salvar |
| Campo secreto | `client/src/features/integration/components/SecretField.tsx` | Entrada sem persistência no navegador |
| Painel de sync | `client/src/features/integration/components/SyncStatusPanel.tsx` | Estado geral, última tentativa/sucesso, fila e histórico paginado |
| Aviso de limite | `client/src/features/integration/components/ConnectionLimitNotice.tsx` | Limite de conexões configurado |
| Rótulos | `client/src/features/integration/syncLabels.ts` | `connectionStatusLabels`, `syncRunStatusLabels`, `syncRunTone`, `overallSyncState`, `isTransientError` |

## Query keys

| Item | Valor | Origem |
| --- | --- | --- |
| Integração | `['integration']` | `queryKeys.integration` em `client/src/lib/query-keys.ts:50` |
| Conexões | `['connections']` | `queryKeys.connections` em `client/src/lib/query-keys.ts:51` |
| Status de sync | `['syncStatus']` | `queryKeys.syncStatus` em `client/src/lib/query-keys.ts:48` |
| Histórico de sync | `['syncRuns']` | `queryKeys.syncRuns` em `client/src/lib/query-keys.ts:49` |

## Chamadas de API

| Operação | Cliente | Endpoint |
| --- | --- | --- |
| Ler integração | `integrationsApi.integration()` | `GET /integrations/pluggy` |
| Salvar credenciais | `integrationsApi.saveCredentials(input)` | `PUT /integrations/pluggy` |
| Validar credenciais | `integrationsApi.validateCredentials(input)` | `POST /integrations/pluggy/validate` |
| Desconectar | `integrationsApi.disconnect(deleteImportedData?)` | `DELETE /integrations/pluggy?deleteImportedData=...` |
| Listar conexões | `connectionsApi.connections()` | `GET /connections` |
| Adicionar conexão | `connectionsApi.addConnection(itemId)` | `POST /connections` |
| Atualizar `itemId` | `connectionsApi.updateConnection(id, itemId)` | `PATCH /connections/{id}` |
| Renomear/restaurar | `connectionsApi.renameConnection` / `resetConnectionName` | `PUT`/`DELETE /connections/{id}/display-name` |
| Remover conexão | `connectionsApi.removeConnection(id, deleteHistory?)` | `DELETE /connections/{id}?deleteHistory=...` |
| Sync manual | `connectionsApi.syncConnection(id)` | `POST /connections/{id}/sync` |
| Saldo reservado | `connectionsApi.updateConnectionReservedBalanceTreatment` | `PUT /connections/{id}/reserved-balance-treatment` |
| Status | `syncApi.syncStatus()` | `GET /sync/status` |
| Histórico | `syncApi.syncRuns(cursor?)` | `GET /sync/runs?limit=20&cursor=...` |

Definições em `client/src/lib/api/domains/integrations.ts`; tipos gerados em
`client/src/lib/api/schema.d.ts`.

## Estados observados

- Integração não configurada, configurada e com credenciais mascaradas.
- Carregamento e erro de integração, conexões e histórico de sync.
- Limite de conexões atingido e aviso correspondente.
- Conexão com ação requerida, consentimento expirado e erro transitório.
- Sync em andamento, último sucesso, última tentativa e fila.
- Histórico vazio e paginação por cursor.
- Client Secret nunca é exibido após salvar.

## Testes

| Teste | Cobertura |
| --- | --- |
| `client/src/features/integration/__tests__/ConnectionsList.test.tsx` | Desativação com histórico, exclusão de dados importados, tratamento de saldo reservado e renomeação/restauração |
| `client/src/features/integration/__tests__/SyncStatus.test.tsx` | Estado, última tentativa/sucesso, fila sem prometer tempo real, consentimento expirado, vazio e erro |

## Status

`implemented`. A área tem rota, página, componentes, quatro query keys,
chamadas de API e testes observados; a F00 não alterou o harness, a UI ou o
contrato.
