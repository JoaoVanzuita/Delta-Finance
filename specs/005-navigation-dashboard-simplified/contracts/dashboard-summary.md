# Contrato — `GET /api/v1/dashboard/summary` (extensão aditiva)

**Feature**: `005-navigation-dashboard-simplified`
**Contrato base**: `specs/001-finance/contracts/openapi.yaml`
**Tipo de mudança**: aditiva, mesma rota, mesmos filtros e mesmos totais existentes
**Guardrails**: G5 (isolamento), G7 (OpenAPI/schema), G8 (reuso), G9 (snapshot datado)

## Requisição

A operação permanece:

```http
GET /api/v1/dashboard/summary
  ?period=WEEK|MONTH|YEAR
  &from=YYYY-MM-DD&to=YYYY-MM-DD
  &accountId=<uuid>&accountId=<uuid>
  &categoryId=<uuid>
  &type=<string>&origin=MANUAL|IMPORTED
  &minAmount=<decimal>&maxAmount=<decimal>
```

Todos os parâmetros são opcionais e mantêm a semântica atual (`ReportQueryResolver`). O usuário é
sempre o autenticado; nenhum identificador de usuário é aceito na URL.

## Resposta existente (preservada)

`periodStart`, `periodEnd`, `periodResult`, `currentBalance`, `currentBalanceReferenceAt`,
`income`, `expenses`, `pendingCount`, `pendingIncome`, `pendingExpenses`,
`pendingInternalMatches`, `lastSuccessfulSyncAt`, `cardOutstandingBalance`,
`investmentContributions`, `investmentWithdrawals`, `netInvestmentContributions`,
`investmentTrackingAvailable`.

Nenhum valor existente muda de fórmula, sinal, moeda ou período.

## Campos novos

### `balanceQuality` (obrigatório)

```json
{
  "coverageState": "PARTIAL",
  "coverageReason": "PRODUCT_PARTIAL",
  "connectionCount": 2,
  "completeCount": 1,
  "partialCount": 1,
  "unknownCount": 0,
  "errorCount": 0,
  "actionRequiredCount": 1,
  "temporaryErrorCount": 0,
  "manualAccountCount": 1,
  "freshnessState": "POSSIBLY_OUTDATED",
  "freshnessReason": "PROVIDER_CADENCE"
}
```

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `coverageState` | enum | sim | `COMPLETE`, `PARTIAL`, `UNKNOWN`, `ERROR`, `NOT_APPLICABLE` |
| `coverageReason` | string/null | sim | Código estável; sem PII; `null` quando completo |
| `connectionCount` | int ≥ 0 | sim | Conexões que contribuem para as contas incluídas no filtro |
| `completeCount` | int ≥ 0 | sim | Conexões com cobertura completa |
| `partialCount` | int ≥ 0 | sim | Cobertura parcial |
| `unknownCount` | int ≥ 0 | sim | Cobertura desconhecida |
| `errorCount` | int ≥ 0 | sim | Cobertura em erro |
| `actionRequiredCount` | int ≥ 0 | sim | Conexões que exigem ação |
| `temporaryErrorCount` | int ≥ 0 | sim | Falhas temporárias |
| `manualAccountCount` | int ≥ 0 | sim | Contas manuais elegíveis incluídas no saldo filtrado |
| `freshnessState` | enum | sim | `CURRENT`, `POSSIBLY_OUTDATED`, `UNKNOWN` |
| `freshnessReason` | string/null | sim | Código estável; `null` quando atual |

**Semântica**:

- `balanceQuality` e `nextInvoice` descrevem a posição atual do saldo/cartões; eles são
  independentes de `period`, `from`, `to`, `categoryId`, `type`, `origin` e faixa de valor. Somente
  o filtro `accountId` (contas/cartões incluídos) recorta esses dois campos.
- `balanceQuality` considera apenas as contas que efetivamente compõem `currentBalance` (ACTIVE,
  BRL, BANK/CASH/WALLET) e o filtro de conta; conexões que só possuem cartões não tornam o saldo
  parcial. `nextInvoice` considera apenas cartões CREDIT incluídos no filtro de conta.
- `coverageState` agrega `ConnectionQualitySummary.coverageState` das conexões contribuintes:
  `ERROR > PARTIAL > UNKNOWN > COMPLETE`; se não houver conexão contribuinte e houver conta manual,
  `NOT_APPLICABLE`.
- `freshnessState` é independente da cobertura. `POSSIBLY_OUTDATED` quando a referência exceder o
  limite vigente ou qualquer conexão contribuinte indicar `POSSIBLY_OUTDATED`; `UNKNOWN` quando a
  referência/qualidade não permitir concluir; caso contrário `CURRENT`.
- `coverageState` parcial/desconhecida **não** significa zero nem “saldo total”; o frontend deve
  qualificar o valor.
- `freshnessState` velho **não** significa parcial; o total conhecido permanece total.
- `manualAccountCount` permite distinguir “dados manuais” de “cobertura desconhecida”.

### `nextInvoice` (obrigatório, nullable)

```json
{
  "invoiceId": "00000000-0000-0000-0000-000000000000",
  "cardAccountId": "00000000-0000-0000-0000-000000000000",
  "cardLabel": "Cartão Alfa",
  "dueDate": "2026-11-30",
  "outstanding": "220.00",
  "status": "OPEN",
  "overdue": false,
  "daysUntilDue": 7
}
```

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `invoiceId` | uuid | sim | Link direto para a fatura |
| `cardAccountId` | uuid | sim | Link para o cartão |
| `cardLabel` | string | sim | Alias/instituição; fallback “Cartão” |
| `dueDate` | date | sim | Vencimento |
| `outstanding` | decimal string | sim | Saldo em aberto > 0 |
| `status` | string | sim | Status existente da fatura |
| `overdue` | boolean | sim | `dueDate < hoje` em `America/Sao_Paulo` |
| `daysUntilDue` | int | sim | Negativo quando vencida; 0 hoje |

**Elegibilidade**: fatura não paga, `outstanding > 0`, `dueDate <= hoje + 7 dias`, cartão incluído
no filtro de contas. Se não houver, `nextInvoice: null`. A mais próxima vence primeiro. O backend é
a autoridade da data/limite; o frontend não recalcula a janela de 7 dias.

## Contrato OpenAPI

Adicionar:

- `DashboardSummary.required`: `balanceQuality`, `nextInvoice`;
- `DashboardSummary.balanceQuality: $ref DashboardBalanceQuality`;
- `DashboardSummary.nextInvoice: oneOf [$ref DashboardInvoiceAttention, null]`;
- schemas `DashboardBalanceQuality` e `DashboardInvoiceAttention`.

Regenerar `client/src/lib/api/schema.d.ts` com `npm run openapi:types`; `npm run openapi:check`
deve passar.

## Isolamento e privacidade (G5/G6)

- A resposta é escopada pelo usuário autenticado; nenhum identificador de usuário na URL.
- `coverageReason`, `freshnessReason` e `cardLabel` são sanitizados; sem itemId integral, token,
  payload bancário ou PII.
- Testes com dois usuários devem garantir que qualidade, fatura e contagens não cruzam titulares.

## Performance (G8)

- `QueryBudgetIT.dashboardResumeDentroDoOrcamentoDeConsultas` continua `< 80`.
- A cobertura usa uma leitura em lote das conexões contribuintes; a fatura usa uma consulta
  escopada por cartões filtrados; sem N+1.
- Se o novo caminho exceder o orçamento, otimizar a consulta; não relaxar o limite sem evidência.

## Testes de contrato

- `balanceQuality` e `nextInvoice` NÃO DEVEM mudar quando apenas `period`, `from`/`to`,
  `categoryId`, `type`, `origin`, `minAmount` ou `maxAmount` mudarem; somente o filtro `accountId`
  pode recortar os dois campos.
- `coverageState=NOT_APPLICABLE` quando não houver conexão contribuinte e houver apenas contas
  manuais; `freshnessState=UNKNOWN` quando a referência/qualidade não permitir concluir.
- Cobertura parcial/desconhecida nunca pode ser serializada como “saldo total”; frescor velho não
  pode ser serializado como “parcial”.
- Dois usuários com conexões/cartões distintos não podem ver qualidade, fatura ou contagens um do
  outro.

## Compatibilidade

- A rota, os filtros e os campos existentes não mudam.
- Consumidores antigos podem ignorar os campos novos; o cliente atual passa a exigi-los via
  `schema.d.ts`.
- Nenhuma migration; nenhuma operação de escrita.
