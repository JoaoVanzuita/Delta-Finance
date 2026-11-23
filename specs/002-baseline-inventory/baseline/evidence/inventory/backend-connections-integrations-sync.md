# Inventário — backend `connections`, `integrations`, `shared/sync`

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura de código/testes) — `observed`
**Referências**: FR-003, FR-004, FR-009; US1 AC1

## `connections`

| Item | Caminho | Observação |
| --- | --- | --- |
| Entidades | `connections/domain/{PluggyConnection,SyncJob,SyncRun}.java` | `pluggy_connection`, `sync_job`, `sync_run` |
| Enums | `ConnectionStatus`, `SyncJobStatus` (`QUEUED/RUNNING/SUCCEEDED/FAILED/RETRY`), `SyncJobType` (`SYNC_INTEGRATION/SYNC_CONNECTION/RECALCULATE_INVOICE/RECONCILE`), `SyncRunStatus` (`SUCCESS/PARTIAL/EMPTY/AUTH_ERROR/RATE_LIMITED/TIMEOUT/FAILED`) | Máquinas de estado |
| Controllers | `connections/api/{ConnectionController,SyncController}.java` | 8 endpoints de conexão + 2 de sync |
| Fila | `connections/application/SyncJobService.java` | Claim atômico `FOR UPDATE SKIP LOCKED`, lock por integração, retry/backoff, watchdog de timeout, recuperação de órfãos no start |
| Scheduler | `connections/application/SyncScheduler.java` | Tick a cada 1 min; enfileira `SYNC_CONNECTION` diário e `RECONCILE` mensal com jitter |
| Sync | `connections/application/PluggySyncService.java` | Estado do item → consentimento → contas/cartões → investimentos → transações |
| Estados/erros | `connections/application/SyncStateService.java` | `USER_AUTHORIZATION_EXPIRED`, `CONSENT_EXPIRED`, `LOGIN_ERROR`, `CREDENTIAL_FAILURE`, `RATE_LIMITED`, `TIMEOUT`, `PROVIDER_UNAVAILABLE`, `ITEM_UNAVAILABLE`, `IMPORT_FAILED` |
| Serviços | `ConnectionService`, `SyncQueryService`, `ItemReconciliationService`, `SyncMetrics` | CRUD de conexão, leitura de status/runs, sugestão de movimento interno, métricas |
| Listeners | `IntegrationDisconnectedListener`, `IntegrationCredentialsUpdatedListener` | Cancelam jobs/sincronizam estado |
| Portas | `ConnectionCounterAdapter`, `ConnectionStatusAdapter`, `ConnectionNameAdapter`, `ConnectionReservedBalanceTreatmentAdapter` | Implementam portas de `accounts`/`integrations` |
| Config | `connections/config/{SyncConfig,SyncProperties}.java` | Janelas 12m/7d, retry 30s→1h, 5 tentativas, timeout 10 min, batch 10 |
| Queries | `PluggyConnectionRepository`, `SyncJobRepository`, `SyncRunRepository` | Todas escopadas por usuário; claim usa SQL nativo |

Testes específicos:

- `integration/SyncJobIT.java`, `SyncRecoveryIT.java`, `SyncCancellationIT.java`,
  `ConnectionStateIT.java`, `ConnectionLimitIT.java`, `ConnectionRemovalIT.java`,
  `QueryBudgetIT.java`
- `unit/connections/SyncJobTest.java`
- `support/PluggyStub.java` (mock do provedor)

Status: `implemented`. Detalhes de fluxo em
[`../flows/sync-connection.md`](../flows/sync-connection.md) e
[`../flows/reconcile.md`](../flows/reconcile.md).

## `integrations`

| Item | Caminho | Observação |
| --- | --- | --- |
| Entidade | `integrations/domain/PluggyIntegration.java` | `pluggy_integration`, status, credenciais cifradas |
| Enums | `IntegrationStatus.java` | Estados de autorização/ação |
| Controller | `integrations/api/IntegrationController.java` | GET/PUT `/integrations/pluggy`, POST `/validate` |
| Serviço | `integrations/application/IntegrationService.java` | Salvar credenciais, validar, desconectar |
| Infra | `integrations/infrastructure/{PluggyAuthClient,PluggyDataClient,ApiKeyCache,PluggyRateLimiter,PluggyModels,PluggyConfig,PluggyProperties}.java` | Cliente HTTP, cache de API key, rate limit, modelos |
| Exceções | `PluggyCredentialException`, `PluggyRateLimitedException`, `PluggyUnauthorizedException`, `PluggyItemInvalidException`, `PluggyException` | Mapeadas para estados sanitizados |
| Eventos | `IntegrationCredentialsUpdatedEvent`, `IntegrationDisconnectedEvent` | Consumidos por `connections` |
| Handler | `integrations/web/IntegrationExceptionHandler.java` | Problem JSON |

Testes específicos:

- `api/IntegrationApiTest.java`
- `integration/CredentialLifecycleIT.java`, `PluggyIntegrationSetupIT.java`,
  `ConnectionLimitIT.java`, `ItemIdChangeIT.java`, `SecretHandlingIT.java`
- `unit/integrations/PluggyDataClientTest.java`

Status: `implemented`. Nenhuma chamada real à Pluggy nos testes
(`MockWebServer`/`PluggyStub`).

## `shared/sync`

| Item | Caminho | Observação |
| --- | --- | --- |
| `SyncCancellationRegistry` | `shared/sync/SyncCancellationRegistry.java` | Token em memória por job; `checkpoint()` interrompe em ponto seguro |
| `SyncCancelledException` | `shared/sync/SyncCancelledException.java` | Razão `CANCELLED`/`TIMEOUT` |

Status: `implemented`. Teste: `integration/SyncCancellationIT.java`.

## Observações

- A fila é durável em banco (`sync_job`), sem broker externo.
- O índice parcial de jobs ativos impede trabalho concorrente por conexão/tipo.
- `RECALCULATE_INVOICE` existe no enum e no check constraint, mas **não é
  enfileirado** em código de produção; ver
  [`../flows/recalculate-invoice.md`](../flows/recalculate-invoice.md).
- O scheduler usa `@ConditionalOnProperty(delta.sync.scheduler-enabled)`, ligado
  por padrão.
