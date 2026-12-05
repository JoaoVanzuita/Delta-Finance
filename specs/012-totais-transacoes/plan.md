# Plano de implementação · F08 — Totais e série mensal do filtro em Transações

**Branch Git** `feature/simplificacao-conveniencia` · **Diretório Spec Kit** `012-totais-transacoes` · **Data** 05/12/2026 · [Especificação](spec.md)

## Resumo

Um endpoint novo, `GET /api/v1/transactions/summary`, devolve Entradas, Saídas, Resultado, o que ficou fora por motivo e as saídas dos últimos 12 meses do mesmo recorte da lista. O cálculo usa a projeção de gastos compartilhada (ADR-0013 e ADR-0016), filtrada pelos IDs da busca quando há texto. Três mudanças acompanham o endpoint:

- **Pagamento de fatura contextual.** Na montagem de entradas, o pagamento passa a contar como despesa quando o cartão não está no recorte de contas. Isso vale para Dashboard e Transações.
- **Mês de análise na lista.** A lista de Transações passa a selecionar compras de cartão pelo vencimento da fatura, para fechar com o total.
- **Interface.** O cliente ganha a barra de totais e as 12 barras mensais.

Não há tabela nova. Uma migration aditiva de índice só entra se a medição pedir.

## Contexto técnico

| Dimensão | Escolha |
| --- | --- |
| Plataforma | Java 25, Spring Boot 4.1, JPA, PostgreSQL 18; React 19, TypeScript 6, Vite 8, TanStack Query; tipos gerados do OpenAPI canônico. |
| Armazenamento | Sem mudança de esquema. Leitura de `transaction`, `invoice`, índice de busca e dados já usados pela projeção. Decifragem em memória. |
| Reuso obrigatório | `ReportEntryAssembler`, `SpendingAllocator`, `SpendingProjectionService.revision`, `ReportQueryResolver`, `MoneyAggregator`, `TransactionSearchQueryService.buildFilter`, `SearchRateLimiter`, `SearchProperties.maxAmountScan`, `AnalysisDateResolver`; no cliente, `analysisDateLabel`, `MoneyText`, `formatDayMonth`, `lib/query-keys` e `lib/invalidation`. |
| Consultas novas | `TransactionSearchQueryService.matchingIds` (IDs sem paginação, até o teto); `left join invoice` nas consultas de lista e contagem. |
| Moeda e calendário | `BigDecimal`, 2 casas, BRL no consolidado, outras moedas separadas; `America/Sao_Paulo`. |
| Volume e desempenho | Teto de 20.000 lançamentos. Uma projeção para o período e os 12 meses (R6). Uma consulta de IDs para a busca. Medir em IT: 2.000 e 20.000 lançamentos. |
| Verificação | JUnit, Spring Boot IT com Testcontainers, ArchUnit; Vitest, Testing Library, Playwright e axe. |
| Dependências externas | Nenhuma nova. |

Não há itens `NEEDS CLARIFICATION`. A [pesquisa](research.md) registra as decisões R1–R11. As decisões tomadas por default estão listadas nas Clarifications da [spec](spec.md) e devem ser revistas pelo titular antes da implementação.

## Portão constitucional

| Princípios | Decisão no desenho | Prova exigida na entrega |
| --- | --- | --- |
| I · integridade | `BigDecimal`. O total é a projeção já validada. Outras moedas nunca somam em BRL. | IT de totais ao centavo; invariantes com o Dashboard. |
| II · não duplicação | A fatura conta uma vez em qualquer recorte (R4). As transferências ficam fora. | IT dos quatro recortes de conta (SC-003). |
| III · isolamento | IDs da busca, projeção e lista escopados por `userId`. | IT de isolamento (404 e totais vazios). |
| IV, XIV · cifra e logs | Somas depois da decifragem. Nenhum log de valor, termo de busca ou descrição. | Revisão do diff; `SecretHandlingIT`. |
| V · módulos | Endpoint em `reporting` (R1). `transactions` não depende de `reporting`. | `ModuleBoundaryTest` sem exceção nova. |
| VI · persistência | Sem migration, salvo índice aditivo justificado por medição. | Plano de execução em evidência, se houver migration. |
| VII · contrato | Endpoint novo e campos aditivos ([api.md](contracts/api.md)). | `npm run openapi:check`. |
| VIII, IX · reuso | Sem segunda apuração. Busca e limite de requisições reaproveitados. | Revisão do diff. |
| X · explicável | A barra diz o que ficou fora e por quê. | Testes de componente da barra. |
| XI · backend calcula | Totais, meses e grupos vêm da API. O cliente só formata e desenha. | Teste de componente sem soma de dinheiro. |
| XII, XIII · UX e testes | Uma barra, sem novo destino nem drawer ([interface.md](contracts/interface.md)). | `npm run verify`, Playwright e axe em 320, 375, 768 e 1280 px, temas claro e escuro, máscara ativa. |
| XV · documentação | ADR-0017; `docs/features.md` e `docs/screens.md`. | Arquivos no diff; `docs/review-checklist.md`. |

**Resultado** · Atendido no desenho, sem exceção constitucional.

## Riscos e tratamento

| Risco | Tratamento | Teste |
| --- | --- | --- |
| Somar milhares de valores cifrados deixa a busca lenta | Teto de 20.000; uma projeção para período e série; medir antes de cachear (R10). | IT de desempenho com 2.000 e 20.000 lançamentos. |
| Total da lista diverge do Dashboard | Uma só apuração (R2); mês de análise na lista (R5). | Invariantes Transações = Dashboard = Orçamento. |
| Regra contextual muda o Dashboard filtrado por conta | Esperado (decisão do titular). Sem filtro, nada muda. | `DashboardIT` com e sem filtro de conta; Orçamento inalterado. |
| `left join invoice` degrada a lista | `EXPLAIN` no IT; índice aditivo se preciso. | `QueryBudgetIT` da lista; plano em evidência. |
| Barras por mês diferentes do total do mês | Alocação por mês (R6). | IT: barra do mês = total do período mensal. |
| Compra em ciclo sem fatura (`PREDICTED_DUE`) | Limite conhecido e transitório (R5). | Documentado na ADR; sem teste de igualdade nesse caso. |

## Fase 0 · Pesquisa

Em [research.md](research.md): o estado atual verificado no código e as decisões R1–R11.

## Fase 1 · Desenho e entregas

1. **Regra contextual (FR-003, FR-004).** `ReportEntryAssembler`: o pagamento só vira exclusão `INVOICE_PAYMENT` se o cartão da fatura está no recorte. Senão, vira entrada de despesa. TDD com unitários do assembler e IT no Dashboard.
2. **Mês de análise na lista (FR-005).** Lista, contagem e busca recortam por `coalesce(vencimento da fatura, posted_on)`, lendo a tabela `invoice` por SQL, sem importar classes de `invoices` (research R5). `TransactionView` ganha `invoiceDueDate`.
3. **IDs da busca (R3).** `TransactionSearchQueryService.matchingIds(userId, criteria, cap)`, público, com limite de requisições e cobertura.
4. **Serviço de totais (FR-001, FR-002, FR-006 a FR-011).** `TransactionSummaryService` em `reporting/application`: mapeia os filtros, monta uma projeção para `[12 meses antes, to]`, filtra por IDs, status e moeda, aloca por mês, agrega totais, `excluded`, `otherCurrencies`, `carriedInstallments` e `months`, e aplica o teto.
5. **API.** `TransactionSummaryController` em `reporting/api` (`GET /api/v1/transactions/summary`), com `Spending-Revision`. Erro `SUMMARY_TOO_LARGE`.
6. **Contrato.** OpenAPI e `schema.d.ts` ([api.md](contracts/api.md)).
7. **Interface (FR-012, FR-013).** `TransactionTotalsBar`, `TransactionMonthBars`, query key `transactionSummary(filters)` sob o prefixo `['transactions']`, texto secundário na `TransactionRow`.
8. **Documentação (FR-014).** `docs/adr/0017-totais-de-lista-na-projecao.md`; `docs/features.md`; `docs/screens.md`.
9. **Aceitação.** [Roteiro de validação](quickstart.md); evidência de passos antes e depois ("quanto gastei com café").

## Estrutura do projeto

| Local | Responsabilidade |
| --- | --- |
| `server/src/main/java/com/deltafinance/reporting/application/` | `TransactionSummaryService`, `TransactionSummaryView` e registros auxiliares (novos); regra contextual em `ReportEntryAssembler`. |
| `server/src/main/java/com/deltafinance/reporting/api/` | `TransactionSummaryController` (novo). |
| `server/src/main/java/com/deltafinance/transactions/` | `matchingIds` na busca; recorte por vencimento em `TransactionRepository` e no SQL da busca; `TransactionView` e `TransactionViewAssembler` com `invoiceDueDate`. |
| `server/src/main/java/com/deltafinance/shared/errors/` | `ErrorCode.SUMMARY_TOO_LARGE`. |
| `server/src/test/java/com/deltafinance/` | Unitários do serviço e do assembler; `TransactionSummaryIT` (novo); ajustes em `DashboardIT`, `QueryBudgetIT` e nos ITs de busca. |
| `specs/001-finance/contracts/openapi.yaml`, `client/src/lib/api/schema.d.ts` | Contrato e tipos. |
| `client/src/features/transactions/` | Barra, barras mensais, linha e testes; `TransactionsPage`. |
| `client/src/lib/query-keys.ts`, `client/src/lib/api/finance.ts` | Query key e chamada da API. |
| `client/e2e/` | Playwright e axe de Transações com totais. |
| `docs/adr/`, `docs/features.md`, `docs/screens.md` | Documentação. |

**Fora desta entrega** · Tags (F16), ignorar nas análises (F15), seletor de mês global (F09), nova tela Início (F10), agrupamento visual por fatura na lista, cache de servidor.

## Artefatos desta fase

`plan.md`, `research.md`, `data-model.md`, `contracts/api.md`, `contracts/interface.md` e `quickstart.md`, em `specs/012-totais-transacoes/`. As tarefas ficam em `tasks.md`.
