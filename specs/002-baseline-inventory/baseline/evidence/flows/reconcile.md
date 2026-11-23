# Fluxo — `RECONCILE`

**ID**: `FLOW-RECONCILE`
**Status**: `implemented`
**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (código/testes) + testes existentes — `observed`
**Referências**: FR-011, FR-013; US2 AC1, US2 AC3

## Gatilho e atores

| Item | Descrição |
| --- | --- |
| Gatilho | `SyncScheduler.enqueueDueWindows`: no dia `delta.sync.reconciliation-day-of-month` (padrão 1), uma vez por mês, executa `enqueueAll(SyncJobType.RECONCILE)` (`SyncScheduler.java:110-125`) |
| Sem gatilho HTTP | Não há endpoint que enfileire `RECONCILE`; `enqueueAvailableData` usa `SYNC_CONNECTION` |
| Atores | Scheduler, worker da fila, `PluggySyncService`, importadores |
| Pré-condições | Conexão `ACTIVE`/`SYNCED` com `external_item_id_enc`; integração válida; mês ainda não enfileirado (`lastReconciliationEnqueue`) |

## Sequência observada

1. `SyncScheduler.tick` chama `enqueueDueWindows`. Se `today.dayOfMonth ==
   reconciliationDayOfMonth` e o mês ainda não foi enfileirado, chama
   `enqueueAll(RECONCILE)` para todas as conexões elegíveis
   (`SyncScheduler.java:110-125`).
2. Cada conexão recebe `syncJobService.enqueue(..., RECONCILE, runAfter=now+jitter)`;
   falha de enfileiramento de uma conexão não interrompe as demais
   (`SyncScheduler.java:127-160`).
3. O mesmo caminho de fila de `SYNC_CONNECTION` é usado: claim atômico,
   lock por integração, token de cancelamento e watchdog
   (`SyncJobService.java:222-390`).
4. `runSync` detecta `job.getJobType() == RECONCILE` e define
   `windowFrom = clock.today().minusMonths(reconciliationWindowMonths)` — 12
   meses por padrão (`SyncJobService.java:395-400`).
5. `PluggySyncService.sync(..., windowFrom, correlationId)` executa o mesmo
   pipeline de `SYNC_CONNECTION` (item → consentimento → contas → investimentos →
   transações) (`PluggySyncService.java:112-230`).
6. `TransactionImportService.importRange(integration, connectionId, from)` lê a
   janela explícita de 12 meses; o upsert deduplica por identidade externa
   (`PluggySyncService.importTransactions`; `TransactionImportService`).
7. Ao final, `SyncRun` registra status/contagens, métricas e auditoria; sugestões
   de movimento interno são geradas (`PluggySyncService.java:232-296`).

## Diferença em relação a `SYNC_CONNECTION`

| Aspecto | `SYNC_CONNECTION` | `RECONCILE` |
| --- | --- | --- |
| Frequência | Diária | Mensal (dia configurável) |
| Janela | 7 dias com sobreposição; cartões estendem até pendência mais antiga | 12 meses fixos |
| Gatilho manual | `POST /connections/{id}/sync` | Nenhum endpoint |
| Objetivo | Atualização incremental | Recuperar atrasos/ausências do provedor |
| Deduplicação | Identidade externa | Identidade externa |

## Transições de estado

Idênticas a `SYNC_CONNECTION`: `sync_job` `QUEUED → RUNNING → SUCCEEDED |
RETRY | FAILED`; `sync_run` `SUCCESS | PARTIAL | EMPTY | AUTH_ERROR |
RATE_LIMITED | TIMEOUT | FAILED`; conexão `SYNCING → SYNCED` ou estado
sanitizado.

## Idempotência e deduplicação

- Enfileiramento idempotente por `(userId, connectionId, RECONCILE)` enquanto o
  job estiver ativo; o controle mensal em memória evita duplicar no mesmo mês.
- Deduplicação de transações por `external_identity_history`
  (`external_id_hash`), independente da janela.
- Reprocessar 12 meses atualiza registros existentes; não cria duplicatas.
- `EMPTY` não remove dados; remoção só com ausência conclusiva e leitura
  completa (`SyncRecoveryIT.listaVaziaNaoRemoveHistorico`,
  `ausenciaConclusivaRemoveAutomaticamenteEPreservaHistorico`).

## Retry, cancelamento e falhas

Mesmas regras de `SYNC_CONNECTION`: 5 tentativas, backoff 30s→1h, `Retry-After`,
watchdog 10 min, cancelamento por desconexão/remoção, recuperação de órfãos.
Modos de falha idênticos (`SyncStateService`).

## Observabilidade

- `SyncRun` com `correlationId` e contagens; `GET /api/v1/sync/runs` mostra o
  histórico.
- Métricas `delta.sync.*` com tag de status/código.
- Logs incluem `jobType` e `connectionId`, sem dados financeiros.
- `CardPendingReconciliationIT` cobre a releitura diária que alimenta a
  reconciliação de cartão pendente.

## Testes

| Teste | Cobertura |
| --- | --- |
| `integration/SyncJobIT.java` | Fila, concorrência, falha isolada, rate limit |
| `integration/SyncRecoveryIT.java` | Preservação de histórico, ausência conclusiva, leitura truncada |
| `integration/SyncCancellationIT.java` | Cancelamento/timeout/órfão |
| `integration/CardPendingReconciliationIT.java` | Janela estendida para cartão pendente |
| `integration/InvoiceIT.java` | Conciliação de fatura com Bill (fluxo distinto) |

## Distinção de nomes (evita confusão)

- `RECONCILE` (job de sync) ≠ `InvoiceReconciliationService` (conciliação de
  fatura com Bill) ≠ `ItemReconciliationService` (troca de `itemId`) ≠
  `InternalMatchService` (movimento interno). A F00 documenta o job de sync aqui
  e os demais nos respectivos módulos.

## Pontos de extensão para F01–F09

| Ponto | Uso possível |
| --- | --- |
| `SyncProperties.reconciliationWindowMonths/DayOfMonth` | Ajustar janela/cadência |
| `SyncScheduler.enqueueDueWindows` | Novo critério de reconciliação |
| `TransactionImportService.earliestPendingCreditCardDate` | Ampliar janela de pendências |
| `InternalMatchService.suggest` | Pós-processamento |
| `SyncRun` | Novos contadores (exige migration) |

Nenhum ponto foi alterado na F00.
