# Plano de implementação · F19 — Compras de cartão no mês de vencimento da fatura

**Branch Git** `feature/simplificacao-conveniencia` · **Diretório Spec Kit** `011-cartao-data-fatura` · **Data** 05/12/2026 · [Especificação](spec.md)

## Resumo

A projeção de gastos compartilhada (ADR-0013) passa a atribuir cada contribuição de cartão ao mês de vencimento da sua fatura. `ReportEntry` ganha `analysisDate` e `analysisDateSource`. O recorte do período e o balde da série usam essa data. A composição continua exibindo e ordenando pela data da compra. A leitura de cartões passa a partir das faturas que vencem no período, e não mais de uma janela de datas de compra. Uma Bill oficial sem compras locais entra pelo total em "Cartão sem detalhamento". O Dashboard ganha a lista `openInvoices`. Não há migration, mudança de sync nem chamada ao provedor. Como Dashboard e Orçamento já consomem a mesma projeção, a regra muda em um só lugar.

## Contexto técnico

| Dimensão | Escolha |
| --- | --- |
| Plataforma | Java 25, Spring Boot 4.1, JPA, PostgreSQL 18; React 19, TypeScript 6, Vite 8, TanStack Query; tipos gerados do OpenAPI canônico. |
| Armazenamento | Sem mudança de esquema. Leitura de `transaction`, `invoice`, `invoice_item`, `invoice_payment`, `provider_bill` e `card_profile`, com decifragem em memória. |
| Reuso obrigatório | `ReportEntryAssembler`, `SpendingAllocator`, `SpendingProjectionService`, `DrillDownService`, `ReportingService.timeseries`, `CardCycleService.cycleFor`, `ProviderBillService.orphanInvoices`, `InvoiceQueryService`, `cardLabel`. |
| Consultas novas | `InvoiceRepository` por `dueDate` no intervalo; `TransactionRepository.findForReportingByInvoiceIds`; `TransactionRepository.findUnallocatedCardForReporting`; `InvoiceItemRepository` por `invoiceId` (parcelas e itens sem transação). Todas escopadas por `userId`. |
| Moeda e calendário | `BigDecimal`/`Money`, 2 casas, consolidado em BRL; `America/Sao_Paulo`; vencimento sem ajuste por feriado. |
| Volume e desempenho | Número constante de consultas por leitura (R2). IT-9 mede 2.000 lançamentos e 3 cartões contra a baseline: no máximo +20% e menos de 80 consultas. |
| Verificação | JUnit, Spring Boot IT com Testcontainers, ArchUnit; Vitest, Testing Library, Playwright e axe. |
| Dependências externas | Nenhuma nova. |

Não há itens `NEEDS CLARIFICATION`. A [pesquisa](research.md) registra as decisões R1–R11.

## Portão constitucional

Avaliado contra a [Constituição](../../.specify/memory/constitution.md), antes e depois do desenho.

| Princípios | Decisão no desenho | Prova exigida na entrega |
| --- | --- | --- |
| I · integridade | Valores inalterados. Só muda o mês de atribuição. `BigDecimal`, BRL. Cada linha continua rastreável até a transação, o item ou a Bill. | IT-1 a IT-4 ao centavo. |
| II · não duplicação | Uma `analysisDate` por fato. O pagamento continua excluído. A Bill órfã só conta sem compras no ciclo. | IT-3 (soma de 4 meses igual à soma dos fatos), IT-6. |
| III · isolamento | Consultas novas recebem `userId`. `openInvoices` é filtrado pelas contas do titular. | IT-7. |
| IV, XIV · cifra e logs | Decifragem só em memória. Nenhum log de valor, descrição ou nome de cartão. | Revisão do diff; `SecretHandlingIT` verde. |
| V · módulos | `reporting` consome APIs públicas de `invoices` e `transactions`. Nenhum repositório de outro módulo é usado diretamente. | `ModuleBoundaryTest` sem nova exceção. |
| VI · persistência | Sem migration. | `git diff` sem `db/migration`. |
| VII · contrato | Campos aditivos `analysisDate`, `analysisDateSource` e `openInvoices` ([api.md](contracts/api.md)). | `npm run openapi:check`. |
| VIII, IX · reuso e integração | Sync, importação, geração de faturas e ADR-0012 intocados. | `git diff --stat` no escopo; `SyncJobIT` e ITs de fatura verdes. |
| X · automação explicável | Regra determinística e documentada. A linha mostra a origem da data. | Unitários de `AnalysisDateResolver`. |
| XI · backend calcula | Mês, totais, categoria virtual e faturas abertas vêm da API. O cliente só formata. | Teste de componente sem cálculo de datas ou somas. |
| XII, XIII · UX e testes | Uma linha por cartão, sem novo indicador. Texto secundário só quando a data não é a do lançamento ([interface.md](contracts/interface.md)). | `npm run verify`, Playwright e axe. |
| XV · documentação | ADR-0016 substitui a regra de data da ADR-0013 para cartões. Nota de substituição na FR-003 da F06. `docs/features.md` e `docs/screens.md` atualizados. | Arquivos no diff; `docs/review-checklist.md`. |

**Resultado** · Atendido no desenho, sem exceção constitucional.

## Riscos e tratamento

| Risco | Tratamento | Teste |
| --- | --- | --- |
| Meses passados mudam de valor após a entrega | Esperado e documentado (R11). Limites intactos. | Evidência antes e depois; IT-2. |
| Compra sem fatura e ciclo desconhecido | `ESTIMATED_PURCHASE` na própria data, identificada na composição. | Unitário. |
| Teto do estorno calculado com data errada | Anteriores contados por `analysisDate < from` (R5). | IT-4. |
| Bill órfã e compras locais no mesmo ciclo | A Bill só conta com o ciclo vazio (R4). | IT-6, nos dois sentidos. |
| Custo da leitura por fatura | Consultas dirigidas, sem janela ampliada (R2). | IT-9. |
| Testes existentes que fixam a data da compra (F06) | Atualizar os cenários para a regra nova, registrando no diff a FR substituída. | `DashboardIT`, `QueryBudgetIT`, `FinalDashboardIT` verdes. |
| Série semanal | O balde usa `analysisDate`, então compras de cartão caem na semana do vencimento. | IT-3 com período `WEEK`. |

## Fase 0 · Pesquisa

Em [research.md](research.md): o estado atual verificado no código e as decisões R1–R11.

## Fase 1 · Desenho e entregas

1. **Regra pura (FR-001, FR-004).** `AnalysisDateResolver` em `reporting/application`, sem Spring. Recebe o tipo de conta, a fatura (vencimento), o ciclo previsto e a data do lançamento, e devolve `(analysisDate, source)`. Os unitários vêm primeiro (TDD).
2. **Leitura dirigida por fatura (FR-001 a FR-006).** Métodos públicos em `InvoiceReportingService` e `TransactionQueryService` para o período de vencimento (R2). `ReportEntryAssembler.entries` passa a montar as entradas de cartão a partir deles, preenche `analysisDate` em todas as entradas e filtra por `analysisDate ∈ [from, to]`. `remainingReduction` e `grossCardExpenses` seguem R5. Entra também a entrada `OFFICIAL_BILL` com `CARD_UNDETAILED_ID` (R4).
3. **Projeção (FR-007, FR-009).** `SpendingLine` carrega os dois campos. `SpendingProjectionService.revision` inclui `analysisDate`. `ReportingService.timeseries` usa `analysisDate` no balde. `ReportQueryResolver` nomeia a categoria virtual, e `BudgetLimitService` a recusa como alvo de limite.
4. **Fatura aberta (FR-011).** `InvoiceQueryService.openInvoices(userId, cardIds)` e `DashboardOpenInvoiceView`. `ReportingService.summaryWithRevision` preenche `openInvoices`.
5. **Contrato.** OpenAPI e `schema.d.ts` ([api.md](contracts/api.md)). Atualizar `ReportEntryView`, `BudgetEntryView`, `DashboardSummaryView` e as respostas.
6. **Interface (FR-008, FR-011, FR-012).** `DashboardHero` (ou um componente novo `DashboardOpenInvoices`), `DashboardDrillDownDrawer`, `DashboardMovements` e `BudgetEntriesDrawer` mostram o texto secundário. Os stubs de teste são atualizados.
7. **Documentação (FR-014).** `docs/adr/0016-cartao-pela-data-da-fatura.md`; nota na ADR-0013 e na FR-003 da `specs/008-orcamento-mensal-categoria/spec.md`; `docs/features.md`; `docs/screens.md`.
8. **Aceitação.** Executar o [roteiro de validação](quickstart.md).

## Estrutura do projeto

| Local | Responsabilidade |
| --- | --- |
| `server/src/main/java/com/deltafinance/reporting/application/` | `AnalysisDateResolver` e `AnalysisDateSource` (novos); `ReportEntry`, `ReportEntryAssembler`, `SpendingLine`, `SpendingAllocator`, `SpendingProjectionService`, `ReportingService`, `ReportQueryResolver`, `ReportEntryView`, `DashboardSummaryView`; `DashboardOpenInvoiceView` (novo). |
| `server/src/main/java/com/deltafinance/invoices/` | Consultas por vencimento e por `invoiceId` em `InvoiceRepository`, `InvoiceItemRepository` e `InvoiceReportingService`; `InvoiceQueryService.openInvoices`. |
| `server/src/main/java/com/deltafinance/transactions/` | `findForReportingByInvoiceIds` e `findUnallocatedCardForReporting` no repositório e no `TransactionQueryService`. |
| `server/src/main/java/com/deltafinance/budgets/application/` | `BudgetEntryView` com os campos novos; recusa de limite para `CARD_UNDETAILED_ID`. |
| `server/src/test/java/com/deltafinance/reporting/application/` | Unitários do resolver e do assembler. |
| `server/src/test/java/com/deltafinance/integration/` | `CardDueDateDashboardIT` (novo); ajustes em `QueryBudgetIT`, `DashboardIT` e `FinalDashboardIT`. |
| `specs/001-finance/contracts/openapi.yaml`, `client/src/lib/api/schema.d.ts` | Contrato e tipos. |
| `client/src/features/dashboard/`, `client/src/features/budgets/` | Faturas abertas e texto secundário da composição, com testes. |
| `docs/adr/`, `docs/features.md`, `docs/screens.md`, `specs/008-orcamento-mensal-categoria/spec.md` | Documentação. |

**Fora desta entrega** · Totais e agrupamento em Transações e a semântica do pagamento por conta filtrada (F08), seletor de mês (F09), nova tela Início (F10), sync, importadores e `db/migration`.

## Artefatos desta fase

`plan.md`, `research.md`, `data-model.md`, `contracts/api.md`, `contracts/interface.md` e `quickstart.md`, em `specs/011-cartao-data-fatura/`. A decomposição em tarefas fica para `/speckit-tasks`.
