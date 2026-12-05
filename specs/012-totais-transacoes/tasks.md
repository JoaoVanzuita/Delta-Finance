---
description: "Tarefas da F08 — totais e série mensal do filtro em Transações"
---

# Tasks: F08 · Totais e série mensal do filtro em Transações

**Input**: `specs/012-totais-transacoes/` ([plan](plan.md), [spec](spec.md), [research](research.md), [data-model](data-model.md), [contracts](contracts/), [quickstart](quickstart.md))

**Tests**: Obrigatórios pela constituição (XIII). Nas regras puras e na regra contextual, os testes vêm antes da implementação (TDD).

**Antes de começar**: confirmar com o titular as cinco decisões por default listadas em Clarifications da [spec](spec.md).

Caminhos abreviados: `S = server/src/main/java/com/deltafinance`, `T = server/src/test/java/com/deltafinance`, `C = client/src`.

## Phase 1: Setup

- [X] T001 Registrar a baseline em `specs/012-totais-transacoes/evidence/baseline.md`: rodar `QueryBudgetIT` (incluindo o IT de 2.000 lançamentos e 3 cartões da F19), `DashboardIT` e os ITs de busca de Transações. Anotar as consultas e o tempo do resumo do Dashboard com e sem `accountId`, e da lista de Transações com e sem `q`.
- [X] T002 [P] Registrar em `specs/012-totais-transacoes/evidence/passos.md` os passos atuais para "quanto gastei com café neste mês" e "quanto gastei com Alimentação nos últimos meses" (meta: no máximo 2 depois).

## Phase 2: Foundational (bloqueia todas as histórias)

- [X] T003 [P] Acrescentar `SUMMARY_TOO_LARGE` ao enum `ErrorCode` em `S/shared/errors/ErrorCode.java` (HTTP 409, texto "Há lançamentos demais para somar. Escolha um período menor.").
- [X] T004 [P] Contrato primeiro: em `specs/001-finance/contracts/openapi.yaml`, acrescentar `GET /api/v1/transactions/summary` com os parâmetros da lista (sem `cursor` e `limit`) e os esquemas `TransactionSummary`, `TransactionSummaryExclusion`, `TransactionSummaryCurrency`, `TransactionSummaryAmount` e `TransactionSummaryMonth` de [contracts/api.md](contracts/api.md). Acrescentar também `invoiceDueDate` (date, anulável) em `Transaction`. Regenerar `C/lib/api/schema.d.ts` (`npm run openapi:types`) e conferir `npm run openapi:lint`.
- [X] T005 Adicionar a `S/transactions/application/TransactionSearchQueryService.java` o método público `matchingIds(UUID userId, SearchCriteria criteria, int cap)`, que devolve `MatchingIds(List<UUID> ids, boolean overCap, SearchCoverage coverage)`. Reusar `buildFilter`, ignorar `from`/`to` (o período é da projeção, research R3), aplicar `SearchRateLimiter` e a checagem de índice indisponível, e buscar no máximo `cap + 1` IDs. Teste em `T/transactions/application/` (ou IT de busca existente) com escopo por usuário e teto.

**Checkpoint**: contrato e tipos gerados compilam; nenhum comportamento mudou.

## Phase 3: User Story 4 — Pagamento de fatura contextual (P2, mas fundacional para os totais)

**Goal**: o pagamento de fatura conta como saída só quando o cartão não está no recorte, no Dashboard e em qualquer leitura da projeção.
**Independent test**: IT-5, IT-6 e IT-7 do quickstart, no Dashboard.

> Feita antes das US1–US3 porque os totais de Transações dependem dela. O comportamento do Orçamento não muda.

- [X] T006 [US4] Escrever em `T/reporting/application/ReportEntryAssemblerInvoicePaymentTest.java` (mocks, como em `ReportEntryAssemblerAnalysisDateTest`) os quatro recortes da tabela "ReportEntryAssembler (regra alterada)" do data-model: sem filtro, filtro = cartão, filtro = conta pagadora e filtro com ambos. Deve falhar antes do T007.
- [X] T007 [US4] Em `S/reporting/application/ReportEntryAssembler.java`, o `exclusionReason` só devolve `INVOICE_PAYMENT` quando o cartão da fatura paga está no recorte (`accountIncluded(resolved, payment.cardAccountId())`). Caso contrário, o pagamento entra como `ReportEntry` de despesa (`TRANSACTION`, `Direction.EXPENSE`, `POSTED` na data do pagamento, categoria efetiva da transação). `InvoicePaymentReport` (em `S/invoices/application/InvoiceReportingService.java`) hoje tem `invoiceId` e `paymentAccountId`, mas não o cartão. Acrescentar `cardAccountId`, preenchido a partir da fatura na mesma consulta.
- [X] T008 [US4] Em `T/integration/DashboardIT.java` (ou num IT novo `T/integration/InvoicePaymentContextIT.java`), cobrir:
  - resumo e categorias de novembro com `accountId` da conta corrente: o pagamento entra;
  - com `accountId` do cartão: as compras entram e o pagamento não aparece;
  - sem filtro: compras uma vez e pagamento em exclusões;
  - Orçamento de novembro: igual ao de antes.
  Ajustar ITs existentes que fixam o pagamento como sempre excluído com filtro de conta, cada um com o comentário `// F08 FR-003`.

**Checkpoint**: Dashboard filtrado por conta aplica a regra; sem filtro, nada muda; `BudgetIT` verde.

## Phase 4: User Story 1 — Saber quanto gastei com uma busca (P1) 🎯 MVP

**Goal**: `GET /transactions/summary` com Entradas, Saídas, Resultado e o que ficou fora; barra de totais acima da lista.
**Independent test**: IT-1, IT-2, IT-11 e IT-12 do quickstart; Vitest da barra.

- [X] T009 [US1] Escrever `T/integration/TransactionSummaryIT.java` com o cenário sintético base do quickstart (FixedClock em 22/11/2026, Pluggy stub com cartão de fechamento no dia 25 e vencimento no dia 5). Incluir IT-1, IT-2, IT-11 (teto reduzido por `@DynamicPropertySource` para `delta.search.max-amount-scan`, ou a propriedade equivalente de `SearchProperties`) e IT-12 (isolamento). Deve falhar antes do T012.
- [X] T010 [P] [US1] Criar em `S/reporting/application/` os registros `TransactionSummaryView`, `TransactionSummaryExclusionView`, `TransactionSummaryCurrencyView`, `TransactionSummaryAmountView` e `TransactionSummaryMonthView`, conforme o data-model.
- [X] T011 [US1] Escrever `T/reporting/application/TransactionSummaryServiceTest.java` (mocks) para o mapeamento de filtros (research R2): `status=PENDING` zera os totais; `currency=USD` move os valores para `otherCurrencies`; `uncategorized` usa `UNCATEGORIZED_ID`; interseção por IDs da busca; agrupamento de `excluded` por motivo (R8: `INVESTMENT_MOVEMENT` vai para `OWN_TRANSFER`; `SOURCE_REMOVED`, `UNLINKED_REFUND` e `NO_EXPENSE_EFFECT` vão para `OTHER`).
- [X] T012 [US1] Implementar `S/reporting/application/TransactionSummaryService.java`:
  - montar um `ReportQuery` a partir dos filtros da lista;
  - sem `from`/`to`, usar os últimos 12 meses com `scope = LAST_12_MONTHS` (R9);
  - com `q`, chamar `matchingIds` e responder `409 SUMMARY_TOO_LARGE` se `overCap`;
  - montar as entradas pelo `ReportEntryAssembler` e alocar pelo `SpendingAllocator`, como faz o `SpendingProjectionService`;
  - filtrar por IDs (linha ou exclusão com `transactionId` no conjunto), status e moeda;
  - somar Entradas como `ReportingService.summaryWithRevision` soma `income`;
  - aplicar o teto de 20.000 entradas sem `q`.
  Usar só `MoneyAggregator`, sem `SUM` em SQL.
- [X] T013 [US1] Criar `S/reporting/api/TransactionSummaryController.java` (`GET /api/v1/transactions/summary`), com `AuthenticatedUser.requireId()`, as mesmas validações de `TransactionController#list` (`SearchQueryParser.validateFilters`, `validateAmountRange` e a flag de busca desabilitada → 503) e o cabeçalho `Spending-Revision`. Conferir no `ContractSurfaceIT` que o endpoint está no contrato. Rodar o `ModuleBoundaryTest`.
- [X] T014 [P] [US1] Cliente, API e query key: `transactionsApi.summary(filters)` em `C/lib/api/finance.ts`; `queryKeys.transactionSummary(filters)` = `['transactions', 'summary', filters]` em `C/lib/query-keys.ts`, sob o prefixo já invalidado por `C/lib/invalidation.ts` (conferir correção, lote, desfazer, exclusão e lançamento manual).
- [X] T015 [US1] Criar `C/features/transactions/components/TransactionTotalsBar.tsx` conforme [interface.md](contracts/interface.md) §1: `region` "Totais do filtro"; Entradas, Saídas e Resultado com `MoneyText`; linha de "fora do resultado" por motivo; `otherCurrencies`; "Últimos 12 meses"; "Total parcial"; estados de carregando, erro, 409 e vazio. Usar `formatMoney` e `plural` de `C/lib/format`.
- [X] T016 [US1] Integrar a barra em `C/features/transactions/pages/TransactionsPage.tsx`, substituindo a linha "N resultados" (manter "Selecionar todos os N resultados"). A barra usa os mesmos `filtersFromSearchParams` da lista.
- [X] T017 [P] [US1] Testes em `C/features/transactions/__tests__/TransactionTotalsBar.test.tsx`: valores; resumo do que ficou fora; parcial; 409; erro com "Tentar de novo"; máscara (nenhum valor no texto nem em `aria-label`).

**Checkpoint**: buscar "café" mostra o total; IT-1, IT-2, IT-11 e IT-12 verdes.

## Phase 5: User Story 3 — Total de Transações igual ao Dashboard (P1)

**Goal**: lista e total fecham pelo mês de análise; invariantes com Dashboard e Orçamento.
**Independent test**: IT-3, IT-4, IT-6, IT-7 e IT-8 do quickstart.

- [X] T018 [US3] Ampliar `T/integration/TransactionSummaryIT.java` com:
  - IT-3, parcelas, `carriedInstallments`;
  - IT-4, invariante com `GET /dashboard/summary` e `GET /dashboard/categories`, mais o Orçamento por categoria;
  - IT-6 e IT-7;
  - IT-8: a lista de novembro inclui as compras de outubro da fatura de 05/11, com `invoiceDueDate`, e não inclui a de 28/10.
- [X] T019 [US3] Recorte da lista por vencimento (research R5) em `S/transactions/domain/TransactionRepository.java` (`findPage`, `findPageAfter`, `count`) e no SQL nativo de `S/transactions/application/TransactionSearchQueryService.java` (`buildFilter`): `coalesce(vencimento da fatura, posted_on) between from and to`, lido da tabela `invoice` por SQL, escopado por `user_id`, sem importar classes de `invoices`. Manter a ordem e o cursor por `posted_on desc, id desc`. Rodar os ITs de busca e de lista existentes.
- [X] T020 [US3] Acrescentar `invoiceDueDate` a `S/transactions/application/TransactionView.java`. Preencher em `TransactionViewAssembler` com uma consulta em lote por página (`select id, due_date from invoice where user_id = ? and id in (…)`). Atualizar as construções de `TransactionView` e os stubs de teste.
- [X] T021 [US3] `carriedInstallments` em `TransactionSummaryService`: linhas `INVOICE_ITEM` cuja compra original tem mês de análise anterior a `from` (R7).
- [X] T022 [P] [US3] Em `C/features/transactions/components/TransactionRow.tsx`, mostrar "Fatura vence {dd/MM}" quando `invoiceDueDate` existe, reusando `analysisDateLabel('INVOICE_DUE', invoiceDueDate)` de `C/lib/analysisDate.ts`. Teste em `C/features/transactions/__tests__/`. Atualizar os fixtures de `Transaction` nos testes do cliente com `invoiceDueDate: null`.
- [X] T023 [P] [US3] Mostrar "Inclui parcelas de compras anteriores: {valor}" na `TransactionTotalsBar` e testar.

**Checkpoint**: invariantes Transações = Dashboard = Orçamento verdes; IT-8 verde.

## Phase 6: User Story 2 — Saídas dos últimos 12 meses (P1)

**Goal**: 12 barras mensais com busca ou categoria ativa.
**Independent test**: IT-9 e IT-10 do quickstart; Vitest e Playwright das barras.

- [X] T024 [US2] Ampliar `T/integration/TransactionSummaryIT.java` com IT-9 (12 meses; o mês de `to` igual ao total do período mensal) e IT-10 (sem período).
- [X] T025 [US2] Em `TransactionSummaryService`, montar uma única coleta de entradas para `[1º dia do 11º mês antes de to, to]` e alocar por mês (research R6). Os totais do período usam o subconjunto com `analysisDate ∈ [from, to]`. Preencher `months` com os 12 meses, do mais antigo ao mais recente, incluindo meses vazios com `0.00`.
- [X] T026 [US2] Criar `C/features/transactions/components/TransactionMonthBars.tsx` conforme [interface.md](contracts/interface.md) §2: lista "Saídas por mês"; destaque do mês de `to`; tocar aplica `from`/`to` do mês na URL; máscara. Renderizar só com `q`, `categoryId` ou `uncategorized`. Abreviar os meses por `C/lib/format`; criar `formatMonthShort` lá se não existir.
- [X] T027 [P] [US2] Testes em `C/features/transactions/__tests__/TransactionMonthBars.test.tsx`: 12 barras; destaque; clique muda o período; oculto sem busca ou categoria; máscara.

**Checkpoint**: as barras aparecem com busca ou categoria; IT-9 e IT-10 verdes.

## Phase 7: Polish & Cross-Cutting

- [X] T028 IT de desempenho em `T/integration/QueryBudgetIT.java`: summary com 2.000 lançamentos (com e sem `q`) e com 20.000 (teto); resumo do Dashboard filtrado por conta comparado à baseline do T001 (SC-004 e SC-005). Rodar `EXPLAIN` da lista com o recorte por vencimento. Se houver regressão de índice, criar a migration aditiva (research R5). Registrar em `evidence/baseline.md`.
- [X] T029 [P] Playwright em `client/e2e/transactions-totals.spec.ts` (stub de API como em `e2e/dashboard.spec.ts`): buscar "café", ver a barra e as barras em 320, 375, 768 e 1280 px; máscara; axe nos temas claro e escuro.
- [X] T030 [P] Escrever `docs/adr/0017-totais-de-lista-na-projecao.md`:
  - contexto;
  - decisões R1–R7 (endpoint em reporting, totais sobre a projeção, IDs da busca, regra contextual, mês de análise na lista, série na mesma passada, parcelas);
  - alternativas;
  - limite conhecido `PREDICTED_DUE`;
  - consequências e verificação.
  Acrescentar uma nota na ADR-0013 sobre a regra contextual do pagamento de fatura.
- [X] T031 [P] Atualizar `docs/features.md` (seções de Transações e de Dashboard: totais, série, regra contextual, recorte por vencimento) e `docs/screens.md` (barra e barras mensais em Transações).
- [X] T032 Rodar os gates:
  - `cd server && ./mvnw verify`;
  - `cd client && npm run verify && npm run format:check` (o `openapi:check` só passa depois do commit, porque compara com o HEAD);
  - Playwright de Transações, Dashboard e Orçamento com axe.
  Conferir `docs/review-checklist.md`, em especial: sem `new Intl` fora de `lib/format`, comentários sem ID de tarefa, query keys de `lib/query-keys`.
- [X] T033 Fechar `evidence/passos.md` com os passos depois e `evidence/baseline.md` com o antes e o depois (sem dado real, G6).

## Dependencies

- Setup (T001–T002) → Foundational (T003–T005) → US4 (T006–T008) → US1 (T009–T017) → US3 (T018–T023) → US2 (T024–T027) → Polish (T028–T033).
- A US4 vem antes porque muda a projeção que os totais consomem. Sem ela, os ITs de totais com filtro de conta teriam de ser reescritos.
- A US3 depende da US1 (serviço e barra). A US2 depende da US1 (serviço) e pode correr em paralelo com a US3 no cliente (T026 e T027 junto com T022 e T023).

## Parallel examples

- Foundational: T003 e T004 em paralelo; T005 depois do T004 (tipos).
- US1: T010, T014 e T017 em paralelo com T011 e T012; T015 depois do T014.
- US3 e US2 no cliente: T022, T023, T026 e T027 em paralelo, depois do T015.
- Polish: T029, T030 e T031 em paralelo.

## Implementation strategy

1. MVP: Foundational, US4 e US1. A busca mostra o total, e o Dashboard filtrado por conta já aplica a regra da fatura.
2. US3 fecha as invariantes e o recorte por vencimento na lista (obrigatória antes do merge: P1).
3. US2 entrega a série de 12 meses.
4. Polish com desempenho, documentação e gates.
