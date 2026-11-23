# Fluxo — `SYNC_CONNECTION`

**ID**: `FLOW-SYNC-CONNECTION`
**Status**: `implemented`
**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (código/testes) + testes existentes — `observed`
**Referências**: FR-011, FR-013; US2 AC1, US2 AC3

## Gatilho e atores

| Item | Descrição |
| --- | --- |
| Gatilho manual | `POST /api/v1/connections/{id}/sync` → `SyncJobService.enqueueAvailableData` → `enqueueConnection(..., SYNC_CONNECTION)` (`connections/api/ConnectionController.java:90-95`) |
| Gatilho agendado | `SyncScheduler.tick()` (fixo 1 min) enfileira `SYNC_CONNECTION` uma vez por dia para conexões `ACTIVE`/`SYNCED` com item (`SyncScheduler.java:58-105`) |
| Gatilho de cadastro | `ConnectionService.add` importa contas/transações/investimentos na hora e cria `SyncRun` (`ConnectionService.java:130-250`) |
| Atores | Usuário autenticado, scheduler, worker da fila, `PluggySyncService`, importadores, listeners |

Pré-condições: sessão válida; conexão do usuário com `external_item_id_enc`
não nulo; integração com credenciais; job ativo inexistente para a mesma
conexão/tipo (`SyncJobService.enqueue`).

## Sequência observada

1. `ConnectionController.sync` chama `enqueueAvailableData`; `enqueue` procura job
   ativo por `(userId, connectionId, jobType)` e devolve o existente ou insere um
   novo (`SyncJobService.java:143-176`). Resposta `202 Accepted` com `jobId`.
2. `SyncScheduler.tick` chama `runDue(workerId, …, batchSize=10)`; cada iteração
   executa `processNext`.
3. `claimNext` faz `UPDATE … SET status='RUNNING', locked_by, locked_at,
   attempts = attempts + 1 … FOR UPDATE SKIP LOCKED RETURNING id`
   (`SyncJobService.java:290-350`). Dois workers não pegam o mesmo job.
4. `processNext` adquire lock local por integração (`ReentrantLock`); se já
   ocupado, devolve o job à fila com `releaseAfterLockContention(now + retryBase)`
   (`SyncJobService.java:222-249`).
5. Cria token em `SyncCancellationRegistry.begin(jobId)`, agenda watchdog de
   `delta.sync.job-timeout` (10 min) e vincula o token à thread
   (`SyncJobService.java:250-262`).
6. `process` chama `runSync` para `SYNC_CONNECTION`, `SYNC_INTEGRATION` e
   `RECONCILE` (`SyncJobService.java:359-371`). `RECALCULATE_INVOICE` retorna
   `true` sem chamada (ver fluxo próprio).
7. `runSync` valida `userId/integrationId/connectionId`, recarrega integração e
   conexão, exige `external_item_id_enc` e, para `RECONCILE`, define
   `windowFrom = today - reconciliationWindowMonths` (12 meses)
   (`SyncJobService.java:377-410`).
8. `PluggySyncService.sync` cria `SyncRun`, marca `integration.recordSyncAttempt` e
   `connection.markSyncing()` e persiste **antes** das chamadas externas
   (`PluggySyncService.java:112-150`).
9. `PluggyAuthClient.getApiKey` (cache); `PluggyDataClient.getItem`; em 401,
   renova a API key uma vez e repete (`PluggySyncService.java:150-170`).
10. `SyncStateService.fromItem` avalia `USER_AUTHORIZATION_EXPIRED`,
    `LOGIN_ERROR`, consentimento expirado, `ITEM_UNAVAILABLE` etc. antes de
    importar (`SyncStateService.java:60-130`).
11. Atualiza metadados do item (instituição cifrada, consentimento,
    `nextAutoSyncAt`); importa contas (`AccountImportService`), investimentos
    (`InvestmentImportService`, falha isolada) e transações
    (`TransactionImportService`) com `checkpoint()` entre lotes
    (`PluggySyncService.java:172-230`).
12. `connection.recordSync(now, SYNCED)`, `integration.recordSyncSuccess`,
    `SyncRun.finish(status, read, created, updated, skipped, failed, errorCode)`,
    `metrics.recordRun` e `auditService.record(SYNC_SUCCEEDED, …)`
    (`PluggySyncService.java:232-290`).
13. Sugestões de movimento interno são geradas (`InternalMatchService.suggest`),
    com falha isolada (`PluggySyncService.java:286-296`).
14. `process` persiste o job (`markSucceeded`/`markFailed`), registra métrica e
    libera token/lock; o watchdog é cancelado (`SyncJobService.java:350-390`).

## Transições de estado

`sync_job` (`SyncJobStatus`):

```text
QUEUED --claim--> RUNNING --sucesso--> SUCCEEDED
RUNNING --falha retentável e attempts<max--> RETRY --claim--> RUNNING
RUNNING --falha não retentável/limite--> FAILED
QUEUED/RETRY --cancelamento/desconexão--> FAILED (DISCONNECTED)
RUNNING --timeout--> RETRY (JOB_TIMEOUT) | FAILED
RUNNING --reinício--> RETRY/FAILED (INTERRUPTED)
```

`sync_run` (`SyncRunStatus`): `SUCCESS`, `PARTIAL`, `EMPTY`, `AUTH_ERROR`,
`RATE_LIMITED`, `TIMEOUT`, `FAILED`. Conexão: `SYNCING` → `SYNCED` ou estado
sanitizado (`ACTION_REQUIRED`, `AUTHORIZATION_EXPIRED`, `CONSENT_EXPIRED`,
`ITEM_UNAVAILABLE`). Integração: `ACTIVE`/`ACTION_REQUIRED`/`AUTHORIZATION_EXPIRED`/
`ITEM_UNAVAILABLE`.

## Idempotência e deduplicação

- Enfileiramento idempotente: job ativo é reutilizado; índice parcial de jobs
  ativos + catch de `DataIntegrityViolationException` para corrida
  (`SyncJobService.java:143-176`).
- Claim atômico impede processamento duplo.
- Importação deduplica por identidade externa estável
  (`external_identity_history` + hash), não por descrição/valor
  (`TransactionImportService.upsertIdentityHistory`).
- Lista vazia produz `EMPTY` e não remove dados; ausência conclusiva só remove
  quando a leitura é completa (`SyncRecoveryIT`).
- Reprocessar a mesma janela atualiza o registro existente
  (`pending`→`posted` no mesmo registro).

## Retry e backoff

- `maxAttempts = 5`; `retryBase = 30s`; `retryMax = 1h`;
  `retryDelay = base × 2^(attempts-1)` limitado a `retryMax`
  (`SyncProperties.java:130-140`).
- `Retry-After` do provedor substitui o backoff quando presente
  (`SyncJobService.runSync`).
- `rateLimitReagendaSemPerderDados`: 429 reagenda sem perder dados
  (`SyncJobIT.java:170`).

## Cancelamento, timeout e órfãos

- Desconexão/remoção/exclusão de conta cancelam jobs ativos com
  `SyncCancellationRegistry.cancel`, marcam `FAILED (DISCONNECTED)` e liberam
  `SYNCING` (`SyncJobService.cancelActiveForUser/Integration/Connection`).
- `checkpoint()` lança `SyncCancelledException` antes da próxima escrita; o job
  não é sobrescrito por worker atrasado (`SyncJobService.java:350-360`).
- Watchdog de 10 min: cancela token, agenda `RETRY (JOB_TIMEOUT)` se possível ou
  `FAILED`, libera estado (`onTimeout`).
- No start, `recoverOrphanedJobs` trata todo `RUNNING` como órfão (instância
  única), grava `sync_run` interrompido, agenda retry ou falha e libera
  `SYNCING` (`SyncJobService.java:100-125`).

## Modos de falha

| Código | Significado | Retentável? |
| --- | --- | --- |
| `USER_AUTHORIZATION_EXPIRED` | Autorização anual da aplicação expirou | Não (ação do usuário) |
| `LOGIN_ERROR` | Credenciais do banco recusadas | Não |
| `CONSENT_EXPIRED` | Consentimento bancário expirado | Não |
| `CREDENTIAL_FAILURE` | Credenciais da aplicação recusadas | Não |
| `RATE_LIMITED` | Provedor limitou | Sim, com `Retry-After` |
| `TIMEOUT` | Timeout de rede/provedor | Sim |
| `PROVIDER_UNAVAILABLE` | Provedor indisponível | Sim |
| `ITEM_UNAVAILABLE` | Item inválido/inexistente | Não |
| `IMPORT_FAILED`/`IMPORT_MISSING_FIELDS` | Falha de importação | Depende do lote |
| `JOB_TIMEOUT` | Watchdog de 10 min | Sim |
| `INTERRUPTED` | Reinício com job `RUNNING` | Sim |
| `INVALID_JOB`/`CONNECTION_NOT_FOUND` | Job inconsistente | Não |

## Observabilidade

- `SyncRun` persistido por tentativa com contagens e `errorCode`.
- Métricas Micrometer: `delta.sync.runs`, `delta.sync.duration`,
  `delta.sync.failures`, `delta.sync.jobs`, contadores de registros.
- Logs com `connectionId`, status e contagens; nunca valor/descrição financeira.
- Auditoria: `CONNECTION_ADDED`, `SYNC_SUCCEEDED` (e eventos de sync relevantes).
- `GET /api/v1/sync/status` e `GET /api/v1/sync/runs` expõem estado e histórico.

## Testes

| Teste | Cobertura |
| --- | --- |
| `integration/SyncJobIT.java` | Enfileiramento idempotente, dois workers, isolamento de falha, rate limit |
| `integration/SyncRecoveryIT.java` | Lista vazia, ausência conclusiva, falha preservando dados, credenciais, item inexistente, pending→posted, leitura truncada, remoção |
| `integration/SyncCancellationIT.java` | Cancelamento por remoção/desconexão, timeout, órfão no start |
| `integration/ConnectionStateIT.java` | Estados de conexão |
| `integration/CardPendingReconciliationIT.java` | Releitura diária de cartão pendente |
| `unit/connections/SyncJobTest.java` | Transições do job |

## Pontos de extensão para F01–F09

| Ponto | Uso possível |
| --- | --- |
| `SyncScheduler.enqueueDueWindows` | Nova cadência/janela |
| `SyncProperties` | Limites, retry, timeout, batch |
| `PluggySyncService.importTransactions` | Inclusão de novos tipos de dado |
| `TransactionImportService` / `ImportCategoryResolver` | Regras de categorização |
| `InternalMatchService.suggest` | Pós-processamento de reconciliação |
| `SyncMetrics` | Novas métricas sanitizadas |
| `SyncRun` | Novo status/contadores (exige migration) |

Nenhum ponto foi alterado na F00.
