# Fluxos críticos — `SYNC_CONNECTION`, `RECONCILE` e `RECALCULATE_INVOICE`

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Referências**: FR-011, FR-012, FR-016; US2 AC1–US2 AC3
**Evidências detalhadas**: [`evidence/flows/`](./evidence/flows/)

## Sumário

| Fluxo | Status | Gatilho | Evidência | Extensão |
| --- | --- | --- | --- | --- |
| `FLOW-SYNC-CONNECTION` | `implemented` | HTTP `POST /connections/{id}/sync`, scheduler diário, cadastro de conexão | [`sync-connection.md`](./evidence/flows/sync-connection.md) | `SyncScheduler`, `SyncProperties`, importadores |
| `FLOW-RECONCILE` | `implemented` | Scheduler mensal (dia 1), sem HTTP | [`reconcile.md`](./evidence/flows/reconcile.md) | Janela 12 meses, `SyncScheduler` |
| `FLOW-RECALCULATE-INVOICE` (nominal) | `not_found` | — (não enfileirado) | [`recalculate-invoice.md`](./evidence/flows/recalculate-invoice.md) | Remoção do enum é decisão futura |
| Recálculo real de fatura | `implemented` | Serviço/listener síncrono | [`recalculate-invoice.md`](./evidence/flows/recalculate-invoice.md) | `InvoiceBalanceService` |

---

## FLOW-SYNC-CONNECTION

| Campo | Registro |
| --- | --- |
| `id` | `FLOW-SYNC-CONNECTION` |
| `status` | `implemented` |
| `trigger` | `POST /api/v1/connections/{id}/sync` → `enqueueAvailableData`; `SyncScheduler.tick` diário; `ConnectionService.add` faz carga inicial |
| `actors` | Usuário autenticado, scheduler, worker, `PluggySyncService`, importadores, `InternalMatchService` |
| `preconditions` | Sessão válida; conexão com item não nulo; integração com credenciais; sem job ativo do mesmo tipo |
| `steps` | Enfileira → claim `FOR UPDATE SKIP LOCKED` → lock por integração → token/watchdog → `PluggySyncService.sync` → estado do item → metadados → contas → investimentos → transações → `SyncRun`/métricas/auditoria → sugestões |
| `states` | `sync_job`: QUEUED→RUNNING→SUCCEEDED/RETRY/FAILED; `sync_run`: SUCCESS/PARTIAL/EMPTY/AUTH_ERROR/RATE_LIMITED/TIMEOUT/FAILED; conexão: SYNCING→SYNCED ou estado sanitizado |
| `idempotency` | Job ativo reutilizado; claim atômico; deduplicação por `external_identity_history`; lista vazia não remove |
| `retry` | 5 tentativas; 30s→1h exponencial; `Retry-After` do provedor; 429 reagenda |
| `cancellation` | `SyncCancellationRegistry.checkpoint`; desconexão/remoção; watchdog 10 min; órfão no start |
| `failureModes` | `USER_AUTHORIZATION_EXPIRED`, `LOGIN_ERROR`, `CONSENT_EXPIRED`, `CREDENTIAL_FAILURE`, `RATE_LIMITED`, `TIMEOUT`, `PROVIDER_UNAVAILABLE`, `ITEM_UNAVAILABLE`, `IMPORT_FAILED`, `JOB_TIMEOUT`, `INTERRUPTED` |
| `observability` | `sync_run`, `delta.sync.*`, logs sanitizados, auditoria, `/sync/status` e `/sync/runs` |
| `tests` | `SyncJobIT`, `SyncRecoveryIT`, `SyncCancellationIT`, `ConnectionStateIT`, `CardPendingReconciliationIT`, `SyncJobTest` |
| `extensionPoints` | `SyncScheduler`, `SyncProperties`, `PluggySyncService.importTransactions`, `ImportCategoryResolver`, `InternalMatchService.suggest`, `SyncMetrics` |
| `evidenceClass` | `observed` |
| `openQuestions` | — |

## FLOW-RECONCILE

| Campo | Registro |
| --- | --- |
| `id` | `FLOW-RECONCILE` |
| `status` | `implemented` |
| `trigger` | `SyncScheduler.enqueueDueWindows` no dia `reconciliation-day-of-month` (padrão 1), uma vez por mês |
| `actors` | Scheduler, worker, `PluggySyncService`, importadores |
| `preconditions` | Conexão ACTIVE/SYNCED com item; integração válida; mês não enfileirado |
| `steps` | Enfileira `RECONCILE` → claim/lock/token → `runSync` define `windowFrom = hoje − 12 meses` → pipeline de sync → importação da janela → `SyncRun`/métricas/auditoria |
| `states` | Idênticas a `SYNC_CONNECTION` |
| `idempotency` | Job ativo por conexão/tipo; controle mensal em memória; dedup por identidade externa |
| `retry` | Idêntico a `SYNC_CONNECTION` |
| `cancellation` | Idêntico a `SYNC_CONNECTION` |
| `failureModes` | Idênticos a `SYNC_CONNECTION` |
| `observability` | `sync_run`, `delta.sync.*`, `/sync/runs`, `CardPendingReconciliationIT` |
| `tests` | `SyncJobIT`, `SyncRecoveryIT`, `SyncCancellationIT`, `CardPendingReconciliationIT`, `InvoiceIT` (conciliação de fatura é outro fluxo) |
| `extensionPoints` | `SyncProperties.reconciliationWindowMonths/DayOfMonth`, `SyncScheduler`, `earliestPendingCreditCardDate`, `InternalMatchService.suggest` |
| `evidenceClass` | `observed` |
| `openQuestions` | — |

> Nome distinto: `RECONCILE` (job de sync) ≠ `InvoiceReconciliationService` ≠
> `ItemReconciliationService` ≠ `InternalMatchService`.

## FLOW-RECALCULATE-INVOICE

| Campo | Registro |
| --- | --- |
| `id` | `FLOW-RECALCULATE-INVOICE` |
| `status` | Nominal `not_found`; recálculo real `implemented` |
| `trigger` | Nominal: nenhum. Real: `InvoiceGenerationService`, `InvoiceItemService`, `InvoicePaymentService`, `InvoiceReconciliationService`, `InvoiceMirrorListener`, `ProviderBillImportService`, `CardPaymentReconciler`, reparos e lote `CardRecalculationRequestedEvent` |
| `actors` | Serviços de fatura, listeners, `CardRecalculationListener`, `InvoiceBalanceService` |
| `preconditions` | Cartão com `card_profile`; faturas/itens/pagamentos persistidos |
| `steps` | (Nominal) `process` retorna `true`; (Real) gatilho → `recalculateCard` → ordena faturas → soma itens → max(pagamento local, Bill) → aplica crédito → status/totais cifrados → atualiza `credit_balance` |
| `states` | `invoice`: OPEN/OVERDUE/PAID; `PAID` nunca reabre; `card_profile.credit_balance_enc` atualizado |
| `idempotency` | Recalcula do zero; lote único por cartão; `max` evita duplicar pagamento; `dedup_key` em `invoice_payment` |
| `retry` | Sem retry próprio; falha junto com a transação do chamador; importação usa checkpoints |
| `cancellation` | `SyncCancellationRegistry.checkpoint()` durante importação; lote só recalcula ao final |
| `failureModes` | Falha de Bill preserva dados; total usa maior obrigação conhecida; fatura paga não reabre |
| `observability` | Efeito em `invoice`/`card_profile`; logs sanitizados nos listeners; sem métrica dedicada |
| `tests` | `InvoiceIT`, `FinalInvoiceIT`, `ProviderBillIT`, `CardPendingReconciliationIT`, `RecalculationBatchTest`, `CardPaymentClassifierTest` |
| `extensionPoints` | `InvoiceBalanceService.recalculateCard`, `RecalculationBatch`, `CardRecalculationRequestedEvent`, `InvoiceMirrorListener`, `ProviderBillService` |
| `evidenceClass` | `observed` |
| `openQuestions` | — (o enum vestigial é registrado como risco, não como dúvida) |

---

## Matriz de cobertura de testes

| Fluxo | Teste | O que prova |
| --- | --- | --- |
| `SYNC_CONNECTION` | `SyncJobIT.enfileiramentoRepetidoDevolveMesmoJobEProcessaUmaVez` | Idempotência de enfileiramento |
| `SYNC_CONNECTION` | `SyncJobIT.doisWorkersNaoProcessamOMesmoJob` | Claim atômico |
| `SYNC_CONNECTION` | `SyncJobIT.falhaDeUmaConexaoNaoBloqueiaAsDemais` | Isolamento |
| `SYNC_CONNECTION` | `SyncJobIT.rateLimitReagendaSemPerderDados` | Retry com 429 |
| `SYNC_CONNECTION` | `SyncRecoveryIT.listaVaziaNaoRemoveHistorico` | Lista vazia não apaga |
| `SYNC_CONNECTION` | `SyncRecoveryIT.ausenciaConclusivaRemoveAutomaticamenteEPreservaHistorico` | Remoção só conclusiva |
| `SYNC_CONNECTION` | `SyncRecoveryIT.leituraTruncadaNaoMarcaAusencias` | Leitura truncada |
| `SYNC_CONNECTION` | `SyncCancellationIT.*` | Cancelamento, timeout e órfão |
| `RECONCILE` | `SyncJobIT`, `SyncRecoveryIT`, `SyncCancellationIT` | Mesma fila/retry/cancelamento |
| `RECONCILE` | `CardPendingReconciliationIT.sincronizacaoDiariaReleituraDeCartaoAntigoAindaPendente` | Janela estendida |
| `RECALCULATE_INVOICE` | `InvoiceIT.compraEPagamentoNaoDuplicamDespesas` | Pagamento/compra sem duplicar |
| `RECALCULATE_INVOICE` | `InvoiceIT.creditoExcedenteECarryForward` | Crédito acumulado |
| `RECALCULATE_INVOICE` | `InvoiceIT.faturaPagaNaoAceitaItensNemCorrecaoDeCompra` | Fatura paga não reabre |
| `RECALCULATE_INVOICE` | `InvoiceIT.exclusaoDeLancamentoManualDeCartaoRemoveEspelhoERecalcula` | Exclusão recalcula |
| `RECALCULATE_INVOICE` | `FinalInvoiceIT.creditoExcedenteNaoDeixaDespesaNegativaEContinuaComoCredito` | Sem despesa negativa |
| `RECALCULATE_INVOICE` | `RecalculationBatchTest` | Lote aninhado |

## Riscos e extensões

- O enum `RECALCULATE_INVOICE` e o check constraint permanecem; um job inserido
  manualmente “sucede” sem recalcular. Registrar como risco para F01–F09.
- O scheduler é de instância única para recuperação de órfãos (ADR-0004
  referenciado, arquivo ausente).
- Alterar janela/cadência sem teste pode duplicar ou perder dados; usar
  `SyncRecoveryIT`/`SyncCancellationIT` como regressão.
