# Roteiro de validação · F19

## Pré-requisitos

- Docker em execução (Testcontainers).
- `cd server && ./mvnw -q -DskipTests compile` e `cd client && npm ci`.

## Cenário sintético base

Usado nos ITs. Cartão "Nubank" com ciclo de fechamento no dia 25 e vencimento no dia 5. Conta corrente "Conta".

| Fato | Data | Valor | Categoria | Fatura |
| --- | --- | --- | --- | --- |
| Compra | 10/10 | 100 | Alimentação | vence 05/11 |
| Compra | 20/10 | 50 | Transporte | vence 05/11 |
| Compra | 28/10 | 80 | Alimentação | vence 05/12 |
| Débito em conta | 12/11 | 40 | Alimentação | — |
| Pagamento da fatura de 05/11 | 05/11 | 150 | — | — |
| Parcelado 3× | 15/10 | 3 × 100 | Lazer | vencem 05/11, 05/12, 05/01 |

## Unitários (TDD primeiro)

| Teste | Prova |
| --- | --- |
| `AnalysisDateResolverTest` | Tabela de [data-model](data-model.md): cada origem e cada fonte, ciclo com fevereiro e dia 31. |
| `ReportEntryAssemblerAnalysisDateTest` | Compra fora do período com fatura dentro entra; compra dentro com fatura fora sai; sem fatura usa o vencimento previsto ou a data estimada. |
| `SpendingProjectionRevisionTest` | Mudar só `analysisDate` muda a revisão. |

## Integração

| IT | Passos | Esperado |
| --- | --- | --- |
| IT-1 `CardDueDateDashboardIT` | Summary e categorias de out, nov e dez | out: R$ 0 de cartão. nov: R$ 290 (100 + 50 + 100 da parcela + 40 do débito), com Alimentação 140, Transporte 50 e Lazer 100. dez: Alimentação 80 e Lazer 100. O pagamento aparece em exclusões de nov. |
| IT-2 `QueryBudgetIT` (ampliado) | Limite de 120 em Alimentação em nov | Gasto 140, excesso 20, igual ao Dashboard. A soma da composição é igual ao total da categoria nos dois. |
| IT-3 | Série mensal de out a jan | Os baldes batem com o IT-1. A soma de 4 meses é igual à soma de todos os fatos (SC-003). |
| IT-4 | Estorno de 30 da compra de 10/10 na fatura de 05/12 | dez Alimentação = 80 − 30 = 50, e nov fica sem mudança. |
| IT-5 | Mudar o vencimento do cartão para o dia 10 e recalcular | Compras migram de acordo com as novas faturas. A revisão lida antes difere da nova, e o Orçamento com a precondição antiga responde conflito. |
| IT-6 | Bill órfã de 500 com vencimento em 05/09 e nenhuma compra no ciclo | set: "Cartão sem detalhamento" 500. Com uma compra no ciclo, a linha não aparece. |
| IT-7 | Dois titulares com faturas no mesmo mês | Cada um vê só as suas, e `openInvoices` é isolado. |
| IT-8 `DashboardIT` | Fatura aberta de 830, vencendo em 10/12, e outro cartão com total 0 | `openInvoices` tem 1 item, com os campos de [api.md](contracts/api.md). |
| IT-9 desempenho | 2.000 lançamentos em 12 meses, 3 cartões | Summary e Orçamento com no máximo 20% de aumento sobre a baseline e menos de 80 consultas SQL (SC-006). |

```bash
cd server && ./mvnw verify
```

## Frontend

```bash
cd client && npm run openapi:check && npm run verify && npm run format:check
cd client && npx playwright test dashboard budgets
```

Esperado: os asserts de [interface.md §4](contracts/interface.md) passam, e axe não acusa violações.

## Evidência

Antes e depois de um mês sintético no Dashboard e no Orçamento, com prints em `specs/011-cartao-data-fatura/evidence/`, sem dado real (G6).
