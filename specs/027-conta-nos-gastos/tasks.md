# Tarefas — Regras de "conta nos gastos"

**F27 · 027-conta-nos-gastos · 09/12/2026** · [Especificação](spec.md) · [Plano](plan.md)

## Fase 1 — Contrato
- [ ] T001 `openapi.yaml`: `PUT /transactions/{id}/analysis`, `reasonGroup`, `status=ALL`, `direction`, `deprecated` nos caminhos antigos; regenerar `schema.d.ts`.

## Fase 2 — US2 · Pendentes de cartão contam
- [ ] T002 [US2] Testes de invariante (`PendingCardSpendingIT`): três totais antes/depois de `PENDING→POSTED` e com troca de id externo.
- [ ] T003 [US2] `ReportEntryAssembler`: contar pendentes de cartão; `exclusionReason` só emite `PENDING_PURCHASE` para conta que não é cartão.
- [ ] T004 [US2] Faturas: espelhar compra pendente de cartão.
- [ ] T005 [US2] Resumo de pendentes do Início só para o que ainda não conta.

## Fase 3 — US3
- [ ] T006 [US3] `reasonGroup` em `SpendingExclusion` e `BudgetEntry`, com teste do mapeamento.

## Fase 4 — US1
- [ ] T007 [US1] `TransactionAnalysisService` e `PUT /transactions/{id}/analysis`, com testes dos quatro corpos.

## Fase 5 — US4
- [ ] T008 [US4] `status` padrão exclui `SOURCE_REMOVED`; `ALL` inclui.
- [ ] T009 [US4] `direction` em `POST /transactions`.

## Fase 6 — Cliente e documentação
- [ ] T010 Cliente: tipos, item de pendentes fora de "Precisa de atenção", filtro de status.
- [ ] T011 ADR-0025 e `docs/features.md`.
- [ ] T012 Gates: `./mvnw -q test`, `npm run verify`.
