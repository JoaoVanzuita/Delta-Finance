# Contrato HTTP · E01 — Proventos de conta de investimento

As alterações valem para o contrato canônico `specs/001-finance/contracts/openapi.yaml`. Na implementação, a mesma entrega regenera `client/src/lib/api/schema.d.ts` e exige `npm run openapi:check`. **Nenhuma rota nova**; as rotas, os parâmetros e os erros existentes continuam como estão.

## Rotas afetadas (semântica)

| Rota | Mudança |
| --- | --- |
| `GET /api/v1/investments/income?from&to` | Passa a incluir itens `BANK` não suprimidos. O total, `byMonth` e `source` refletem esses itens. Novo `byAsset`, calculado no servidor (constituição XI). |
| `GET /api/v1/investments/overview` | `incomeLast12Months` e `incomeSource` passam a incluir `BANK`. |
| `GET /api/v1/investments/holdings`, `GET /api/v1/investments/holdings/{id}` | `incomeTotal`, `estimatedProfit` e `estimatedReturn` passam a incluir itens `BANK` atribuídos à posição. |
| `PATCH`/`DELETE` de provento manual | Sem mudança. Um ID que não seja de provento manual do titular, inclusive o ID de uma transação, responde `404` (`ProblemDetail`, sem revelar existência). |

## Esquemas

### `InvestmentIncome.source` e `InvestmentOverview.incomeSource`

```yaml
enum: [PROVIDER, MANUAL, BANK, MIXED, UNAVAILABLE]
description: >
  Origem dos proventos do período. Com uma única origem, o valor é PROVIDER, MANUAL ou BANK.
  MIXED indica duas ou mais origens. UNAVAILABLE indica que não há itens.
```

### `InvestmentIncomeItem`

```yaml
required: [date, incomeType, amount, source, editable]   # investmentId deixa de ser obrigatório
properties:
  id:
    type: [string, "null"]
    format: uuid
    description: Identificador do provento manual. Nulo para PROVIDER e BANK.
  investmentId:
    type: [string, "null"]
    format: uuid
    description: Posição associada. Nulo em BANK sem posição identificada.
  code:
    type: [string, "null"]
    description: Código da posição. Em BANK sem posição, é o ticker extraído da descrição, quando houver.
  source:
    type: string
    enum: [PROVIDER, MANUAL, BANK]
  editable:
    type: boolean
    description: true somente para MANUAL.
  transactionId:
    type: [string, "null"]
    format: uuid
    description: Lançamento bancário de origem. Preenchido somente quando source = BANK.
  possibleDuplicate:
    oneOf:
      - type: "null"
      - $ref: "#/components/schemas/InvestmentIncomePossibleDuplicate"
    description: >
      Somente em MANUAL. Crédito da conta de investimento na mesma posição, a até 5 dias, que não
      casou por valor; os dois itens somam no total.
```

### `InvestmentIncome.byAsset` (novo, obrigatório)

```yaml
type: array
items: { $ref: "#/components/schemas/InvestmentIncomeAsset" }
description: >
  Agrupamento por ativo dos itens do período, já ordenado por valor decrescente
  (empate: nome, depois código). O cliente só exibe; não soma nem calcula participação.
```

### `InvestmentIncomeAsset` (novo)

```yaml
type: object
required: [amount, count, sharePercent]
properties:
  investmentId:
    type: [string, "null"]
    format: uuid
    description: Posição do grupo. Nulo nos grupos de itens BANK sem posição.
  investmentName: { type: [string, "null"] }
  code:
    type: [string, "null"]
    description: Código da posição ou, sem posição, o código extraído. Nulo no grupo sem código.
  amount: { type: string, description: Soma do grupo em BRL, 2 casas. }
  count: { type: integer, minimum: 1 }
  sharePercent:
    type: string
    description: Participação no total do período, 1 casa decimal, HALF_EVEN. "0.0" quando o total é zero.
```

Regra de agrupamento: com posição, por `investmentId`; sem posição e com código, por `code`; sem posição e sem código, um único grupo com `investmentId`, `investmentName` e `code` nulos.

### `InvestmentIncomePossibleDuplicate` (novo)

```yaml
type: object
required: [transactionId, date, amount]
properties:
  transactionId: { type: string, format: uuid }
  date: { type: string, format: date }
  amount: { type: string, description: Valor do crédito em BRL, 2 casas. }
```

## Invariantes do contrato (testadas)

1. `source = BANK` ⇒ `transactionId ≠ null`, `id = null`, `editable = false` e `possibleDuplicate = null`.
2. `source ≠ BANK` ⇒ `transactionId = null`.
3. `possibleDuplicate ≠ null` ⇒ `source = MANUAL`.
4. `total` = soma de `items[].amount` = soma de `byAsset[].amount`. A soma de `byMonth[].count` e a de `byAsset[].count` são iguais a `items.length`.
5. Um mesmo `transactionId` aparece no máximo uma vez, e nunca de outro titular.

## Exemplo (sintético)

```json
{
  "from": "2026-11-01", "to": "2026-11-30", "total": "168.10", "source": "MIXED",
  "byMonth": [{ "month": "2026-11", "amount": "168.10", "count": 4 }],
  "byAsset": [
    { "investmentId": "7d2e…", "investmentName": "FII Beta", "code": "BBBB11",
      "amount": "88.10", "count": 2, "sharePercent": "52.4" },
    { "investmentId": "6f1c…", "investmentName": "FII Alfa", "code": "AAAA11",
      "amount": "40.00", "count": 1, "sharePercent": "23.8" },
    { "investmentId": null, "investmentName": null, "code": "ZZZZ11",
      "amount": "40.00", "count": 1, "sharePercent": "23.8" }
  ],
  "items": [
    { "id": null, "investmentId": "6f1c…", "investmentName": "FII Alfa", "code": "AAAA11",
      "type": "EQUITY", "incomeType": "RENT", "date": "2026-11-16", "amount": "40.00",
      "description": "Rendimento AAAA11", "source": "BANK", "editable": false,
      "transactionId": "0b9e…", "possibleDuplicate": null },
    { "id": null, "investmentId": null, "investmentName": null, "code": "ZZZZ11",
      "type": null, "incomeType": "RENT", "date": "2026-11-16", "amount": "40.00",
      "description": "Rendimento ZZZZ11", "source": "BANK", "editable": false,
      "transactionId": "1c2d…", "possibleDuplicate": null },
    { "id": "9a7b…", "investmentId": "7d2e…", "investmentName": "FII Beta", "code": "BBBB11",
      "type": "EQUITY", "incomeType": "RENT", "date": "2026-11-18", "amount": "45.00",
      "description": null, "source": "MANUAL", "editable": true, "transactionId": null,
      "possibleDuplicate": { "transactionId": "2e3f…", "date": "2026-11-16", "amount": "43.10" } },
    { "id": null, "investmentId": "7d2e…", "investmentName": "FII Beta", "code": "BBBB11",
      "type": "EQUITY", "incomeType": "RENT", "date": "2026-11-16", "amount": "43.10",
      "description": "Rendimento BBBB11", "source": "BANK", "editable": false,
      "transactionId": "2e3f…", "possibleDuplicate": null }
  ]
}
```

O terceiro item mostra o selo de possível duplicidade. O quarto é o crédito apontado por ele, e os dois somam no total.
