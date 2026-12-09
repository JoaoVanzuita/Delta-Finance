# Plano de implementação — Fatura do banco como verdade no cartão importado

**F30 · 030-fatura-do-banco · 09/12/2026** · [Especificação](spec.md) · [Tarefas](tasks.md)

## Resumo

Contrato primeiro (`invoiceSummary`, `availableLimit`, `overdueAmount`, `deprecated` nos campos antigos), depois backend e tipos do cliente. Sem migração de esquema; a fusão dos dados existentes é um runner de manutenção com simulação.

## Contexto técnico

| Área | Decisão |
| --- | --- |
| Faturas | `BillInvoiceResolver` (novo, módulo `invoices`) escolhe a Bill pelo mês informado pelo provedor ou pela janela de fechamento e devolve a fatura do vencimento, criando-a com as datas da Bill quando falta. `InvoiceCycleLookup.invoiceForTransaction` o consulta antes do ciclo local. |
| Fusão | `InvoiceBillMergeService` (JDBC para o re-vínculo atômico) e `InvoiceMergeRunner` em `maintenance/`, `delta.maintenance.invoice-merge.enabled` e `.dry-run` (padrão `true`). |
| Visão geral | `CardOverviewService` calcula `invoiceSummary`, `availableLimit`, `overdueAmount`. |
| Divergência | `InvoiceReconciliationService` registra divergência em log sanitizado. `providerBill` é removido de lista e visão geral. |
| Cliente | Só o mínimo: tipos regenerados e mocks. |
| Verificação | ITs de invariante e fusão; `./mvnw verify`, `npm run verify`, e2e de cartão/fatura. |

## Sequência

1. Spec e contrato. 2. Resolver e testes de cenário. 3. Fusão e runner. 4. Visão geral. 5. Divergência/`providerBill`. 6. Tipos e mocks. 7. ADR-0027, runbook, `docs/operations.md`, `docs/features.md`. 8. Gates.

## Riscos

| Risco | Mitigação |
| --- | --- |
| Fusão incorreta de itens | Vencimento exato, dry-run padrão, runbook com backup, idempotência testada |
| Bill chega depois das compras | Fatura aberta do mesmo vencimento é absorvida; resíduos tratados pelo runner |
| Regressão em ITs existentes de fatura | Rodar `InvoiceIT`, `ProviderBillIT`, `CardOverviewIT` após cada etapa |
