# Contrato de API · F08

Recorte do contrato canônico `specs/001-finance/contracts/openapi.yaml`. As mudanças são aditivas.

## `GET /api/v1/transactions/summary` (novo)

- **Parâmetros** · Os mesmos filtros de `GET /api/v1/transactions`, sem `cursor` e `limit`: `q`, `prefix`, `accountId`, `categoryId`, `uncategorized`, `status`, `type`, `origin`, `from`, `to`, `minAmount`, `maxAmount` e `currency`. As validações são as mesmas: período, faixa de valor, `uncategorized` junto com `categoryId` e moeda.
- **200** · `TransactionSummary` ([data-model](../data-model.md)). Cabeçalho `Spending-Revision`.
- **400** · `ProblemDetail` de validação, igual à lista.
- **409 `SUMMARY_TOO_LARGE`** · Mais de 20.000 lançamentos no recorte. Texto: "Há lançamentos demais para somar. Escolha um período menor."
- **429** · Limite da busca, quando há `q` (mesmo `SearchRateLimiter`).
- **503 `SEARCH_INDEX_UNAVAILABLE`** · Busca desabilitada ou índice indisponível, quando há `q`.
- Escopado pelo titular autenticado. Uma conta ou categoria de outro titular recebe a mesma resposta da lista, sem revelar existência.

```yaml
TransactionSummary:
  type: object
  required: [scope, from, to, income, expenses, result, countedCount, excluded, otherCurrencies, months]
  properties:
    scope: { type: string, enum: [PERIOD, LAST_12_MONTHS] }
    from: { type: string, format: date }
    to: { type: string, format: date }
    income: { type: string }
    expenses: { type: string }
    result: { type: string }
    countedCount: { type: integer }
    excluded:
      type: array
      items: { $ref: "#/components/schemas/TransactionSummaryExclusion" }
    otherCurrencies:
      type: array
      items: { $ref: "#/components/schemas/TransactionSummaryCurrency" }
    carriedInstallments:
      oneOf:
        - { $ref: "#/components/schemas/TransactionSummaryAmount" }
        - { type: "null" }
    months:
      type: array
      minItems: 12
      maxItems: 12
      items: { $ref: "#/components/schemas/TransactionSummaryMonth" }
    coverage:
      oneOf:
        - { $ref: "#/components/schemas/SearchCoverage" }
        - { type: "null" }
TransactionSummaryExclusion:
  type: object
  required: [reason, count]
  properties:
    reason: { type: string, enum: [OWN_TRANSFER, INVOICE_PAYMENT, PENDING, FOREIGN_CURRENCY, OTHER] }
    count: { type: integer }
    amount: { type: [string, "null"] }
TransactionSummaryCurrency:
  type: object
  required: [currency, count, income, expenses]
  properties:
    currency: { type: string }
    count: { type: integer }
    income: { type: string }
    expenses: { type: string }
TransactionSummaryAmount:
  type: object
  required: [count, amount]
  properties:
    count: { type: integer }
    amount: { type: string }
TransactionSummaryMonth:
  type: object
  required: [month, expenses]
  properties:
    month: { type: string, pattern: "^[0-9]{4}-[0-9]{2}$" }
    expenses: { type: string }
```

Registrar `SUMMARY_TOO_LARGE` no enum de `ErrorCode` e no `ProblemDetail`.

## `GET /api/v1/transactions` (alterado)

- Com `from`/`to`, compras de cartão com fatura entram pelo vencimento da fatura (research R5).
- `Transaction` ganha `invoiceDueDate` (date, opcional e anulável): o vencimento da fatura da compra de cartão.

## `GET /api/v1/dashboard/*` e `GET /api/v1/reports/entries` (semântica)

- Com filtro de conta que exclui o cartão, o pagamento de fatura passa a contar como despesa (research R4). Não há mudança de esquema.
