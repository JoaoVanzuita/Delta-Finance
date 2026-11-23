# Validação dos fluxos críticos

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: verificação estática + revisão — `observed`
**Referências**: SC-004; US2 AC1–US2 AC3

## Critérios

| Critério | Resultado | Evidência |
| --- | --- | --- |
| Cada passo cita arquivo/teste | PASS | [`sync-connection.md`](./sync-connection.md), [`reconcile.md`](./reconcile.md), [`recalculate-invoice.md`](./recalculate-invoice.md) |
| Cada fluxo tem ao menos um ponto de extensão | PASS | Tabelas “Pontos de extensão” nos três registros |
| Caminho real de `RECALCULATE_INVOICE` explícito | PASS | Seção “Caminho real de recálculo” + chamadores listados |
| Fluxo nominal sem enfileiramento marcado | PASS | `not_found` para o job; `implemented` para o serviço |
| Afirmações classificadas | PASS | Todos os registros usam `observed` com arquivo/teste |
| Nenhum código alterado | PASS | Somente arquivos em `specs/002-baseline-inventory/baseline/` |

## Verificações executadas

```bash
# 1. Nenhum enfileiramento do job nominal
rg -n 'RECALCULATE_INVOICE' server/src/main/java | grep enqueue   # 0 linhas

# 2. Handler nominal é no-op
grep -n 'case RECALCULATE_INVOICE -> true' \
  server/src/main/java/com/deltafinance/connections/application/SyncJobService.java
# 366:          case RECALCULATE_INVOICE -> true;

# 3. Caminho real existe em serviço/listener
rg -n 'recalculateCard' server/src/main/java/com/deltafinance/invoices/application | wc -l
# 24 chamadas (incluindo definição, chamadores e serviços de reparo)

# 4. Lote de importação publica evento
rg -n 'RecalculationBatch.begin|CardRecalculationRequestedEvent' \
  server/src/main/java/com/deltafinance/transactions/application/TransactionImportService.java
# :233 begin; :289 evento

# 5. Testes de fluxo existem
for f in SyncJobIT SyncRecoveryIT SyncCancellationIT InvoiceIT \
         FinalInvoiceIT CardPendingReconciliationIT; do
  test -f "server/src/test/java/com/deltafinance/integration/$f.java" && echo "OK $f"
done
```

## Revisão dos três fluxos

### `FLOW-SYNC-CONNECTION`

- Gatilho, atores, pré-condições, 14 passos, estados, idempotência, retry,
  cancelamento, falhas, observabilidade, testes e extensões presentes.
- Cada passo cita classe/linha aproximada ou método.
- Extensão: scheduler, propriedades, importadores, métricas.

### `FLOW-RECONCILE`

- Gatilho mensal, janela de 12 meses e ausência de gatilho HTTP explícitos.
- Reutiliza a mesma fila/estado; diferenças em relação ao sync diário tabeladas.
- Distinção de nomes (`InvoiceReconciliationService`, `ItemReconciliationService`,
  `InternalMatchService`) registrada para evitar confusão.
- Extensão: propriedades de janela/dia, scheduler, pendências de cartão.

### `FLOW-RECALCULATE-INVOICE`

- Evidência do nominal: enum, check constraint, `case … -> true`, nenhum
  `enqueue`, `recordInterruptedRun` ignora o tipo.
- Caminho real: 9 chamadores síncronos + lote de importação
  (`RecalculationBatch` → `CardRecalculationRequestedEvent` →
  `CardRecalculationListener` → `InvoiceBalanceService`).
- Cálculo detalhado (itens, pagamento local vs Bill, crédito, status) e testes.
- Extensão: `InvoiceBalanceService`, lote, evento, listener, Bill.

## Resultado

Os três fluxos são rastreáveis, têm pontos de extensão e o caminho real de
recálculo está explícito. SC-004 atendido. Nenhuma regra foi alterada e nenhum
teste foi criado.
