# Fluxo — `RECALCULATE_INVOICE`

**ID**: `FLOW-RECALCULATE-INVOICE`
**Status do fluxo nominal**: `not_found` (job sem enfileiramento e sem handler)
**Status do recálculo real**: `implemented` (serviço/listeners)
**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (código/testes) — `observed`
**Referências**: FR-011, FR-012, FR-013; US2 AC2

## Conclusão curta

`RECALCULATE_INVOICE` existe em `SyncJobType` e no check constraint de
`sync_job`, mas **não é enfileirado por nenhum código de produção** e **não tem
handler dedicado**: `SyncJobService.process` retorna `true` sem executar nada
(`SyncJobService.java:363-367`). O recálculo real de fatura ocorre de forma
síncrona/por evento em `InvoiceBalanceService.recalculateCard`.

## Evidência do fluxo nominal

```bash
rg -n "RECALCULATE_INVOICE" server client --glob '!**/target/**' --glob '!**/node_modules/**'
```

Ocorrências em código de produção:

| Arquivo | Linha | Papel |
| --- | --- | --- |
| `connections/domain/SyncJobType.java` | 7 | Tipo do enum |
| `connections/application/SyncJobService.java` | 366 | `case RECALCULATE_INVOICE -> true;` (no-op) |
| `connections/application/SyncJobService.java` | 429 | `recordInterruptedRun` ignora o tipo |
| `db/migration/V001__baseline.sql` | 678 | Check constraint permite o valor |

Nenhuma ocorrência de `enqueue(..., RECALCULATE_INVOICE, ...)`; nenhum
`@EventListener` ou serviço consome esse tipo. Um job inserido manualmente no
banco seria marcado `SUCCEEDED` sem recalcular nada.

## Caminho real de recálculo (observado)

### Gatilhos síncronos

| Chamador | Contexto |
| --- | --- |
| `InvoiceGenerationService` | Cria/atualiza fatura e recalcula o cartão (`:123`, `:165`, `:182`, `:202`) |
| `InvoiceItemService` | Adiciona/edita/remove item (`:171`, `:240`, `:338`, `:370`) |
| `InvoicePaymentService` | Registra pagamento (`:93`) |
| `InvoiceReconciliationService` | Concilia com Bill (`:66`, `:115`) |
| `InvoiceMirrorListener` | Transação criada/alterada/removida (`:159`, `:230`, `:274`, `:297`, `:398`) |
| `ProviderBillImportService` | Importa Bills (`:138`) |
| `CardPaymentReconciler` | Reclassifica pagamento de cartão (`:291`, `:328`) |
| `CurrencyConversionRepairService` | Reparo de moeda (`:168`) |
| `PaymentAllocationRepairService` | Reparo de alocação (`:121`) |

### Gatilho por lote de importação

1. `TransactionImportService.importAccount` abre
   `RecalculationBatch.begin()` (`TransactionImportService.java:233`).
2. Cada transação alterada marca o cartão sujo via `RecalculationBatch.markDirty`
   (chamado por `InvoiceBalanceService` quando o lote está ativo).
3. No fim, `RecalculationBatch.end()` devolve o conjunto de cartões e publica
   `CardRecalculationRequestedEvent(userId, dirty)`
   (`TransactionImportService.java:286-289`).
4. `CardRecalculationListener.onRequested` chama
   `InvoiceBalanceService.recalculateCard` uma vez por cartão
   (`CardRecalculationListener.java:18-24`).

### Cálculo em `InvoiceBalanceService.recalculateCard`

Ordem de vencimento (desempate por ciclo/ID), para cada fatura do cartão:

1. Soma itens ativos (`EXPENSE`, `EXPENSE_DECREASE`, espelhos) sem duplicar.
2. Soma pagamentos locais e evidência oficial da Bill; usa a **maior** evidência
   para não duplicar o mesmo evento.
3. Aplica crédito acumulado à primeira fatura não paga; nunca reabre fatura paga.
4. Calcula `total`, `payments_total`, `outstanding`, `applied_credit` e status;
   grava valores cifrados.
5. Atualiza `card_profile.credit_balance_enc` com o crédito restante.

## Transições de estado

| Entidade | Transição |
| --- | --- |
| `invoice` | `OPEN`/`OVERDUE`/`PAID` recalculados por `statusFor`; `PAID` nunca reabre |
| `card_profile` | `credit_balance_enc` atualizado |
| `sync_job` (nominal) | Nenhuma transição relevante: job não é criado |
| `RecalculationBatch` | `depth` 0/1, `dirty` por cartão, `end()` limpa ThreadLocal |

## Idempotência

- `recalculateCard` é idempotente: recalcula do zero a partir de itens e
  pagamentos persistidos.
- Lote garante um único recálculo por cartão ao fim da importação.
- Pagamento local + Bill usam `max`, não soma, evitando duplicação.
- `InvoicePayment.dedup_key` + unique index (`V004`) impede pagamento duplicado.

## Retry, cancelamento e falhas

- Não há retry próprio; o recálculo roda na mesma transação do chamador e falha
  junto com ele.
- Durante importação, `SyncCancellationRegistry.checkpoint()` interrompe antes de
  novos lotes; o lote só recalcula ao final.
- Falha de Bill não apaga dados locais; o recálculo posterior usa o maior total
  conhecido.
- `RecalculationBatch` é `ThreadLocal`; não cruza threads.

## Observabilidade

- Não há log/métrica dedicada a `RECALCULATE_INVOICE`.
- O efeito é visível em `invoice` (totais/status), `card_profile.credit_balance`
  e nas respostas de fatura.
- `InvoiceMirrorListener`/`ProviderBillImportListener` logam falhas sanitizadas
  quando aplicável.

## Testes

| Teste | Cobertura |
| --- | --- |
| `integration/InvoiceIT.java` | Compra/pagamento sem duplicar despesa, crédito excedente, Bill forecast, parcelas, fatura paga, overdue, exclusão recalculando (`:144`, `:308`, `:344`, `:727`, `:767`, `:793`) |
| `integration/FinalInvoiceIT.java` | Parcelas/pagamentos/correções, crédito sem despesa negativa (`:96`, `:390`) |
| `integration/ProviderBillIT.java` | Importação e conciliação de Bill |
| `integration/CardPendingReconciliationIT.java` | Pendência de cartão |
| `unit/recalculation/RecalculationBatchTest.java` | Lote aninhado e conjunto de cartões |
| `invoices/application/CardPaymentClassifierTest.java` | Classificação de pagamento |

## Pontos de extensão para F01–F09

| Ponto | Uso possível |
| --- | --- |
| `InvoiceBalanceService.recalculateCard` | Regras de crédito/status |
| `RecalculationBatch` | Novos lotes de recálculo |
| `CardRecalculationRequestedEvent` | Novos consumidores |
| `InvoiceMirrorListener` | Novos efeitos de transação |
| `ProviderBillService`/`ProviderBillImportService` | Evidência oficial |
| `InvoiceStatus`/`Invoice` | Novo estado (exige migration) |

## Pergunta aberta

Nenhuma sobre o caminho real. O enum vestigial permanece no schema; removê-lo
seria mudança de produto e pertence a uma Feature futura, não à F00.
