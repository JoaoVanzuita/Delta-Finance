# Plano de implementação — Regras de "conta nos gastos"

**F27 · 027-conta-nos-gastos · 09/12/2026** · [Especificação](spec.md) · [Tarefas](tasks.md)

## Resumo

Contrato primeiro (`PUT /transactions/{id}/analysis`, `reasonGroup`, `status=ALL`, `direction`, `deprecated` nos caminhos antigos), depois backend e tipos do cliente. Sem migração de esquema: o único efeito persistido é o de operações já existentes.

## Contexto técnico

| Área | Decisão |
| --- | --- |
| Contrato | `openapi.yaml`: operação nova em `/transactions/{id}/analysis`; `reasonGroup` em `BudgetEntry`; `ALL` em `status`; `direction` em `ManualTransactionRequest`; `deprecated` em `excludedFromAnalysis` (filtro e PATCH) e em `POST /internal-matches`. Tipos regenerados com `npm run openapi:types`. |
| Reporting | `ReportEntryAssembler` inclui `PENDING` de conta de cartão nas entradas (mesmos filtros, data de análise pelo vencimento previsto) e deixa de emitir `PENDING_PURCHASE` para elas. `SpendingExclusion` ganha `reasonGroup` derivado do código. |
| Faturas | `InvoiceMirrorListener` e `InvoiceGenerationService` espelham compra pendente de cartão; a suspensão fica para `SOURCE_REMOVED`. Pagamentos de fatura continuam exigindo transação efetiva. |
| Transações | Novo `TransactionAnalysisService` orquestra `TransactionCorrectionService` e `InternalMatchDecisionService`; `status` padrão exclui `SOURCE_REMOVED`; `direction` em `ManualTransactionService`. |
| Cliente | Mínimo: tipos, remoção do item de pendentes em "Precisa de atenção", ajuste de textos. A chave nova é da F31. |
| Verificação | `./mvnw -q test` (unitários e integração), `npm run verify`, `npm run openapi:check`. Teste de invariante `PendingCardSpendingIT`. |

## Sequência

1. Contrato e tipos. 2. Reporting + faturas (R3) com invariante. 3. `reasonGroup`. 4. `PUT /analysis`. 5. R4 e R9. 6. Cliente. 7. ADR-0025 e `docs/features.md`.

## Riscos

| Risco | Mitigação |
| --- | --- |
| Dupla contagem ao efetivar com id novo | O `fingerprint` reconcilia no mesmo registro; teste troca o id externo e compara os três totais |
| Espelho de fatura para pendente conflita com conciliação de pagamento | Só compras/estornos não classificados como pagamento são espelhados |
