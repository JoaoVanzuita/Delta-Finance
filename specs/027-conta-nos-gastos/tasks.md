# Tarefas — Regras de "conta nos gastos"

**F27 · 027-conta-nos-gastos · 09/12/2026** · [Especificação](spec.md) · [Plano](plan.md)

## Fase 1 — Contrato
- [x] T001 `openapi.yaml`: `PUT /transactions/{id}/analysis`, `reasonGroup`, `status=ALL`, `direction`, `deprecated` nos caminhos antigos; regenerar `schema.d.ts`.

## Fase 2 — US2 · Pendentes de cartão contam
- [x] T002 [US2] Testes de invariante (`PendingCardSpendingIT`): três totais antes/depois de `PENDING→POSTED` e com troca de id externo.
- [x] T003 [US2] `ReportEntryAssembler`: contar pendentes de cartão; `exclusionReason` só emite `PENDING_PURCHASE` para conta que não é cartão.
- [x] T004 [US2] Faturas: espelhar compra pendente de cartão.
- [x] T005 [US2] Resumo de pendentes do Início só para o que ainda não conta.

## Fase 3 — US3
- [x] T006 [US3] `reasonGroup` em `SpendingExclusion` e `BudgetEntry`, com teste do mapeamento.

## Fase 4 — US1
- [x] T007 [US1] `TransactionAnalysisService` e `PUT /transactions/{id}/analysis`, com testes dos quatro corpos.

## Fase 5 — US4
- [x] T008 [US4] `status` padrão exclui `SOURCE_REMOVED`; `ALL` inclui.
- [x] T009 [US4] `direction` em `POST /transactions`.

## Fase 6 — Cliente e documentação
- [x] T010 Cliente: tipos, item de pendentes fora de "Precisa de atenção", filtro de status.
- [x] T011 ADR-0025 e `docs/features.md`.
- [x] T012 Gates: `./mvnw -q test`, `npm run verify`.

## Pendências (fora desta entrega)

- A chave "Conta nos gastos" na interface e a leitura do estado atual da chave a partir da transação ficam para a F31.
- O desfazer automático em `counts=true` não tem teste de integração dedicado (exige reconhecimento automático por provedor); o caminho reutiliza `InternalMatchDecisionService.undo`, já coberto em `InternalMatchIT`.
- Remoção dos endpoints e campos `deprecated`: F35.
