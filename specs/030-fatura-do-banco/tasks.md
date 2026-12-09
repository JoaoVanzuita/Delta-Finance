# Tarefas — Fatura do banco como verdade no cartão importado

**F30 · 030-fatura-do-banco · 09/12/2026** · [Especificação](spec.md) · [Plano](plan.md)

## Fase 1 — Contrato
- [ ] T001 `openapi.yaml`: `invoiceSummary`, `availableLimit`, `overdueAmount`; `deprecated` em `usedAmount`, `outstanding`, `invoicedOutstanding`, `providerDifference`, totais agregados; `providerBill` fora de lista/visão geral; regenerar `schema.d.ts`.

## Fase 2 — US1
- [ ] T002 [US1] `BillInvoiceResolver` e integração em `InvoiceCycleLookup`.
- [ ] T003 [US1] `BillInvoiceInvariantIT`: invariante e cenários de `specs/016`.

## Fase 3 — US2
- [ ] T004 [US2] `InvoiceBillMergeService` e `InvoiceMergeRunner` (dry-run padrão).
- [ ] T005 [US2] `InvoiceBillMergeServiceIT`: fusão, idempotência, dry-run sem escrita.

## Fase 4 — US3, US4
- [ ] T006 [US3] `CardOverviewService`: novos campos.
- [ ] T007 [US4] Divergência em log sanitizado; `providerBill` fora de lista/visão geral.

## Fase 5 — Cliente e documentação
- [ ] T008 Cliente: tipos e mocks.
- [ ] T009 ADR-0027, runbook, `docs/operations.md`, `docs/features.md`.
- [ ] T010 Gates: `./mvnw verify`, `npm run verify`, e2e de cartão/fatura.
