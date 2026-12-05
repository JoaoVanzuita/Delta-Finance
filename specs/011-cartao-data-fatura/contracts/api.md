# Contrato de API · F19

Mudanças apenas aditivas em `specs/001-finance/contracts/openapi.yaml`, seguidas de regeneração de `client/src/lib/api/schema.d.ts` (`npm run openapi:check`). Não há endpoint novo, parâmetro removido nem campo removido.

## Enum novo `AnalysisDateSource`

`POSTED | INVOICE_DUE | PREDICTED_DUE | ESTIMATED_PURCHASE | OFFICIAL_DUE`

## `ReportEntry` (drill-down do Dashboard)

| Campo | Tipo | Obrigatório | Descrição |
| --- | --- | --- | --- |
| `analysisDate` | `string(date)` | sim | Data que coloca a linha no período. Para cartão, o vencimento da fatura. |
| `analysisDateSource` | `AnalysisDateSource` | sim | Origem da data de análise. |

`occurredOn` mantém o significado atual: data da compra ou do lançamento. `source` passa a aceitar `OFFICIAL_BILL`.

## `BudgetEntry` (composição do Orçamento)

Recebe os mesmos dois campos, com a mesma semântica. `sourceType` passa a aceitar `OFFICIAL_BILL`.

## `DashboardSummary`

| Campo | Tipo | Obrigatório | Descrição |
| --- | --- | --- | --- |
| `openInvoices` | `DashboardOpenInvoice[]` | sim (pode ser vazio) | Faturas abertas por cartão, fora dos totais do período. |

### `DashboardOpenInvoice`

```yaml
type: object
required: [invoiceId, cardAccountId, cardLabel, total, currency, dueDate]
properties:
  invoiceId: { type: string, format: uuid }
  cardAccountId: { type: string, format: uuid }
  cardLabel: { type: string }
  total: { type: string, description: Decimal com 2 casas }
  currency: { type: string }
  dueDate: { type: string, format: date }
```

## Semântica alterada sem mudança de forma

- `GET /dashboard/summary`, `/dashboard/categories`, `/dashboard/timeseries`, drill-down e `GET /budgets/{month}` (e composição): as compras de cartão entram no período pela data de vencimento da fatura ([research R1–R4](../research.md)).
- A categoria virtual "Cartão sem detalhamento" pode aparecer em categorias e na composição com o id fixo `CARD_UNDETAILED_ID`. `PUT` de limite para esse id responde como para "Sem categoria".
- `Spending-Revision` muda quando a data de análise de qualquer linha muda.

## Isolamento

Todas as leituras continuam escopadas pelo `userId` da sessão. O acesso cruzado a fatura, Bill ou linha continua respondendo 404 sem revelar a existência do recurso.
