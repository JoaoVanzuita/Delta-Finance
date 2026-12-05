---
description: "Tarefas da F19 — compras de cartão no mês de vencimento da fatura"
---

# Tasks: F19 · Compras de cartão no mês de vencimento da fatura

**Input**: `specs/011-cartao-data-fatura/` ([plan](plan.md), [spec](spec.md), [research](research.md), [data-model](data-model.md), [contracts](contracts/), [quickstart](quickstart.md))

**Tests**: Obrigatórios pela constituição (XIII). Nas regras puras, os testes vêm antes da implementação (TDD).

Caminhos abreviados: `S = server/src/main/java/com/deltafinance`, `T = server/src/test/java/com/deltafinance`, `C = client/src`.

## Phase 1: Setup

- [X] T001 Registrar a baseline de desempenho: rodar `QueryBudgetIT` e `DashboardIT` em `T/integration/` e anotar a duração e as consultas SQL do resumo e do Orçamento em `specs/011-cartao-data-fatura/evidence/baseline.md`.

## Phase 2: Foundational (bloqueia todas as histórias)

- [X] T002 [P] Criar o enum `AnalysisDateSource` (`POSTED`, `INVOICE_DUE`, `PREDICTED_DUE`, `ESTIMATED_PURCHASE`, `OFFICIAL_DUE`) em `S/reporting/application/AnalysisDateSource.java`.
- [X] T003 [P] Escrever `T/reporting/application/AnalysisDateResolverTest.java` cobrindo a tabela "Cálculo de analysisDate" do data-model. Incluir: conta não cartão → `postedOn`/POSTED; cartão com fatura → `dueDate`/INVOICE_DUE; cartão sem fatura e com ciclo (fechamento 25, vencimento 5; compra em 28/10 → 05/12) → PREDICTED_DUE; ciclo com dia 31 em fevereiro; cartão sem ciclo → `postedOn`/ESTIMATED_PURCHASE.
- [X] T004 Implementar `AnalysisDateResolver` (regra pura, sem Spring, com entrada: conta é cartão, `dueDate` da fatura ou nulo, `CardCycle` previsto ou nulo, `postedOn`) em `S/reporting/application/AnalysisDateResolver.java` até o T003 passar.
- [X] T005 Adicionar `analysisDate` e `analysisDateSource` a `ReportEntry`, mantendo os construtores de compatibilidade com o padrão `analysisDate = occurredOn` e `POSTED`, em `S/reporting/application/ReportEntry.java`. Atualizar todas as construções de `new ReportEntry(` em `ReportEntryAssembler` e `capExpenseReductions` para propagar os campos.
- [X] T006 Adicionar `analysisDate` e `analysisDateSource` a `SpendingLine` em `S/reporting/application/SpendingLine.java` e preenchê-los em `S/reporting/application/SpendingAllocator.java` (pontos que hoje copiam `entry.occurredOn()`).
- [X] T007 Incluir `analysisDate` na string canônica de `SpendingProjectionService.revision` em `S/reporting/application/SpendingProjectionService.java` e escrever `T/reporting/application/SpendingProjectionRevisionTest.java`: mudar só `analysisDate` muda a revisão.
- [X] T008 [P] Consultas de fatura por vencimento: `InvoiceRepository.findByUserIdAndDueDateGreaterThanEqualAndDueDateLessThanOrderByDueDateAsc` em `S/invoices/domain/InvoiceRepository.java`; em `S/invoices/domain/InvoiceItemRepository.java`, `findLinkedInstallmentsByInvoiceIds(userId, invoiceIds)` e `findUnlinkedByInvoiceIds(userId, invoiceIds)`, com os mesmos filtros das consultas atuais (`removedAt is null`, parcela `totalInstallments > 1` com transação, item sem transação), mas por `invoiceId in :ids` em vez de `occurredOn`.
- [X] T009 [P] Consultas de transação (implementado como uma única consulta `findForAnalysis`/`listForAnalysis`, que reúne período, faturas do período e compras sem fatura, para respeitar o teto de consultas) em `S/transactions/domain/TransactionRepository.java` e métodos públicos em `S/transactions/application/TransactionQueryService.java`: `listForReportingByInvoiceIds(userId, invoiceIds, statuses)` e `listUnallocatedCardForReporting(userId, cardAccountIds, from, toExclusive, statuses)` (`invoiceId is null`, `accountId in cards`). Ambos escopados por `userId` e decifrados pelo `viewAssembler`.
- [X] T010 Expor em `S/invoices/application/InvoiceReportingService.java`: `invoicesDueBetween(userId, from, toExclusive, accountId)` → registro `DueInvoice(invoiceId, cardAccountId, dueDate)`; `installmentItemsForInvoices(userId, invoiceIds)`; e `unlinkedItemsForInvoices(userId, invoiceIds)`, que preserva o cálculo de `invoiceTotalBeforeItem` (`applyToInvoiceTotal`) e reutiliza o código atual.

**Checkpoint**: o resolver está testado; os campos novos compilam com valor padrão; o comportamento ainda não mudou (testes existentes verdes).

## Phase 3: User Story 1 — Ver o mês como o extrato do cartão (P1) 🎯 MVP

**Goal**: Dashboard (resumo, categorias, série e drill-down) conta as compras de cartão no mês de vencimento da fatura.
**Independent test**: IT-1, IT-3 e IT-4 do quickstart.

- [X] T011 [US1] Escrever `T/integration/CardDueDateDashboardIT.java` com o cenário sintético base do quickstart: IT-1 (out/nov/dez, totais por categoria e pagamento em exclusões de nov), IT-3 (série MONTH de out a jan e série WEEK, com a soma de 4 meses igual à soma dos fatos) e IT-4 (estorno de 30 em dez). Deve falhar antes do T012.
- [X] T012 [US1] Reescrever a coleta de cartão em `S/reporting/application/ReportEntryAssembler.java#entries` conforme o research R2:
  - transações de contas não cartão continuam pela consulta atual;
  - transações de cartão do período que têm fatura vencendo fora dele são descartadas;
  - entram as transações de `listForReportingByInvoiceIds` das faturas de `invoicesDueBetween`;
  - entram as de `listUnallocatedCardForReporting` com `from − 100 dias`;
  - cada entrada recebe `analysisDate` pelo `AnalysisDateResolver` (ciclo via `CardCycleService.cycleFor`, carregado uma vez por cartão);
  - mantém-se apenas o que tiver `analysisDate ∈ [from, toExclusive)`;
  - a deduplicação é por `transaction.id`.
- [X] T013 [US1] Em `installmentEntries` e no laço de `unlinkedItems` de `ReportEntryAssembler`, trocar a fonte para `installmentItemsForInvoices` e `unlinkedItemsForInvoices` (faturas que vencem no período), com `analysisDate = dueDate` e `INVOICE_DUE`.
- [X] T014 [US1] Ajustar `remainingReduction` (R5) em `ReportEntryAssembler`: buscar os créditos vinculados com `postedOn < toExclusive`, resolver a `analysisDate` de cada um e somar como anteriores apenas os que têm `analysisDate < from`. Ajustar `grossCardExpenses` para usar as entradas de cartão já filtradas pela `analysisDate` do período, e não a consulta por `postedOn`.
- [X] T015 [US1] Em `S/reporting/application/ReportingService.java#timeseries`, trocar `bucketStartFor(entry.occurredOn(), …)` por `entry.analysisDate()`.
- [X] T016 [US1] Propagar `analysisDate` e `analysisDateSource` em `S/reporting/application/ReportEntryView.java` (das entradas e das linhas) e na resposta de drill-down do pacote `S/reporting/api/`.
- [X] T017 [US1] Contrato: em `specs/001-finance/contracts/openapi.yaml`, adicionar o enum `AnalysisDateSource` e os campos obrigatórios `analysisDate` (date) e `analysisDateSource` em `ReportEntry` (linha ~7670), além de `OFFICIAL_BILL` em `source`. Regenerar `C/lib/api/schema.d.ts` (`cd client && npm run openapi:generate` ou o script equivalente do `package.json`).
- [X] T018 [US1] Atualizar os cenários que fixavam a regra antiga (FR-003 da F06) em `T/integration/DashboardIT.java`, `T/integration/FinalDashboardIT.java` e nos unitários de `T/reporting/application/`. Cada ajuste deve referenciar a FR-001 da F19 no comentário.
- [X] T019 [P] [US1] (helper em `C/lib/analysisDate.ts`, compartilhado com Orçamento) Composição no cliente: texto secundário segundo `contracts/interface.md §2` ("Fatura vence dd/MM", "Vencimento previsto dd/MM", "Data estimada"; nada para `POSTED`) em `C/features/dashboard/components/DashboardDrillDownDrawer.tsx` e `C/features/dashboard/components/DashboardMovements.tsx`. Extrair o rótulo para um helper compartilhado `C/features/dashboard/analysisDateLabel.ts`, com teste em `C/features/dashboard/__tests__/analysisDateLabel.test.ts`.
- [X] T020 [US1] Atualizar os stubs e fixtures do cliente que montam `ReportEntry` (procurar por `occurredOn` em `C/test/` e `C/features/dashboard/__tests__/`) com os campos novos, e adicionar asserts de presença e ausência de "Fatura vence" no teste do drawer.

**Checkpoint**: o IT-1, o IT-3 e o IT-4 passam; o Dashboard já usa a regra nova.

## Phase 4: User Story 2 — Orçamento acompanha a mesma regra (P1)

**Goal**: Orçamento igual ao Dashboard ao centavo.
**Independent test**: IT-2 e IT-5.

- [X] T021 [US2] (feito em `T/integration/CardDueDateDashboardIT.java`, que já tem o cenário) Ampliar com o IT-2 (limite de 120 em Alimentação em nov: gasto 140, excesso 20, composição igual ao total e igual ao Dashboard) e o IT-5 (mudar o vencimento para o dia 10 e recalcular: as compras migram, a revisão muda e o `Budget-Precondition` antigo responde conflito).
- [X] T022 [US2] Propagar `analysisDate` e `analysisDateSource` para `S/budgets/application/BudgetEntryView.java` e o mapeamento em `S/budgets/application/BudgetEntriesService.java`. No OpenAPI, adicionar os mesmos campos em `BudgetEntry` (linha ~9385) e regenerar `schema.d.ts`.
- [X] T023 [P] [US2] Mostrar o texto secundário em `C/features/budgets/components/BudgetEntriesDrawer.tsx`, reutilizando `analysisDateLabel.ts`, com teste em `C/features/budgets/__tests__/`.
- [X] T024 [US2] Ajustar os cenários do Orçamento que fixavam a data da compra (`T/integration/` e `T/budgets/`).

**Checkpoint**: o IT-2 e o IT-5 passam; Dashboard e Orçamento ficam iguais.

## Phase 5: User Story 3 — Fatura aberta no Dashboard (P2)

**Goal**: linha "Fatura aberta do {cartão}: R$ X · vence dd/MM".
**Independent test**: IT-8, IT-7 e teste de componente.

- [X] T025 [US3] (feito em `CardDueDateDashboardIT`) Ampliar com o IT-8 (fatura aberta de 830 com vencimento em 10/12 e outro cartão com total 0 → 1 item) e o IT-7 (dois titulares: `openInvoices` isolado).
- [X] T026 [US3] `InvoiceQueryService.openInvoices(userId, cardIds)` em `S/invoices/application/InvoiceQueryService.java`: para cada cartão, a fatura `OPEN` de maior `cycleStart` (desempate pelo id), apenas com `total > 0`, na mesma regra de `CardOverviewService` (extrair um helper compartilhado e não copiar a regra).
- [X] T027 [US3] Criar `S/reporting/application/DashboardOpenInvoiceView.java` (`invoiceId`, `cardAccountId`, `cardLabel`, `total`, `currency`, `dueDate`). Adicionar `openInvoices` a `DashboardSummaryView` e preencher em `ReportingService.summaryWithRevision` com os cartões incluídos no recorte, ordenados por `dueDate` e depois `cardLabel`, usando `cardLabel(account)`. Atualizar a resposta em `S/reporting/api/`.
- [X] T028 [US3] OpenAPI: o schema `DashboardOpenInvoice` e `openInvoices` (obrigatório, array) em `DashboardSummary`, conforme `contracts/api.md`. Regenerar `schema.d.ts`.
- [X] T029 [US3] Criar `C/features/dashboard/components/DashboardOpenInvoices.tsx` (`<ul aria-label="Faturas abertas">`, um link por fatura para o detalhe existente, máscara de valores, nada quando vazio). Renderizar abaixo dos indicadores em `DashboardHero.tsx`. Teste em `C/features/dashboard/__tests__/DashboardOpenInvoices.test.tsx` com os textos de `interface.md §4` e a máscara.
- [X] T030 [US3] Atualizar os stubs de `DashboardSummary` usados em `C/features/dashboard/__tests__/` e `C/features/accounts/__tests__/AccountsPage.test.tsx` com `openInvoices: []`.

**Checkpoint**: o IT-8 passa e a linha aparece no Dashboard.

## Phase 6: User Story 4 — Data da compra no detalhe da fatura e Bill oficial (P3)

**Goal**: a data da compra continua acessível; a Bill órfã entra em "Cartão sem detalhamento".
**Independent test**: IT-6 e o teste do detalhe da fatura.

- [X] T031 [US4] Ampliar `CardDueDateDashboardIT` com o IT-6: Bill órfã de 500 com vencimento em 05/09 e ciclo vazio → "Cartão sem detalhamento" 500 em set; com uma compra no ciclo, não aparece.
- [X] T032 [US4] Adicionar `CARD_UNDETAILED_ID` (UUID fixo) e o nome "Cartão sem detalhamento" em `S/reporting/application/ReportQueryResolver.java`, onde já se resolve `UNCATEGORIZED_ID`. Em `S/budgets/application/BudgetLimitService.java`, recusar limite para esse id com a mesma resposta dada a "Sem categoria".
- [X] T033 [US4] Em `ReportEntryAssembler.entries`, gerar a entrada `OFFICIAL_BILL` (R4): Bills de `ProviderBillService.orphanInvoices` com `dueDate` no período, total > 0, cartão BRL e incluído, sem transação efetiva do cartão com `postedOn ∈ [cycleStart, closingDate]` e sem fatura local com o mesmo `dueDate`. Usar `analysisDate = dueDate` e `OFFICIAL_DUE`. Expor a leitura necessária via método público de `invoices` se o `reporting` ainda não tiver acesso.
- [X] T034 [P] [US4] No cliente, a linha `OFFICIAL_BILL` usa "Fatura do banco · vence dd/MM" e link para a fatura (em `analysisDateLabel.ts` e nos drawers). Acrescentar no teste do detalhe da fatura (`C/features/accounts/__tests__/` ou onde o detalhe é testado) um assert de que cada item mostra a data da compra.

**Checkpoint**: o IT-6 passa e o detalhe da fatura mostra a data.

## Phase 7: Polish & Cross-Cutting

- [X] T035 IT-9 de desempenho em `T/integration/QueryBudgetIT.java` (2.000 lançamentos, 12 meses, 3 cartões): no máximo +20% sobre a baseline do T001 e menos de 80 consultas SQL. Registrar em `specs/011-cartao-data-fatura/evidence/baseline.md`.
- [X] T036 [P] Escrever `docs/adr/0016-cartao-pela-data-da-fatura.md` (contexto, decisão R1–R4, alternativas, consequências e verificação) e acrescentar à `docs/adr/0013-shared-spending-projection.md` uma linha "Regra de data para cartões substituída pela ADR-0016".
- [X] T037 [P] Acrescentar uma nota de substituição na FR-003 de `specs/008-orcamento-mensal-categoria/spec.md`. Atualizar `docs/features.md` e `docs/screens.md` (regra do mês da fatura, faturas abertas no Dashboard).
- [X] T038 Rodar os gates: `cd server && ./mvnw verify`; `cd client && npm run openapi:check && npm run verify && npm run format:check`; Playwright do Dashboard e do Orçamento com axe. Conferir `docs/review-checklist.md`.
- [X] T039 Evidência antes e depois de um mês sintético em `specs/011-cartao-data-fatura/evidence/` (sem dado real, G6).

## Dependencies

- Setup (T001) → Foundational (T002–T010) → US1 (T011–T020) → US2 (T021–T024).
- US3 (T025–T030) depende só da Foundational e pode correr em paralelo com a US1.
- A US4 depende da US1 (assembler) para o T033. O T034 também precisa do T019.
- O Polish vem depois de todas.

## Parallel examples

- Foundational: T002, T003, T008 e T009 em paralelo; T004 depois de T003; T010 depois de T008.
- US1: T019 (cliente) em paralelo com T012–T016 (servidor), depois do T017.
- US3 inteira em paralelo com a US1/US2.
- Polish: T036 e T037 em paralelo.

## Implementation strategy

1. MVP: Foundational e US1. O Dashboard passa a refletir a fatura.
2. US2 fecha a invariante Dashboard = Orçamento (obrigatória antes do merge: as duas histórias são P1).
3. US3 dá visibilidade ao ciclo corrente.
4. US4 completa os casos de borda (Bill oficial).
5. Polish com os gates e a documentação.
