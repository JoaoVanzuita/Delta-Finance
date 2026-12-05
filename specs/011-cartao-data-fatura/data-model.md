# Modelo de dados · F19

Sem migration. Tudo é leitura derivada em memória, conforme a ADR-0013.

## ReportEntry (reporting, interno)

| Campo | Mudança | Regra |
| --- | --- | --- |
| `occurredOn` | sem mudança | Data da compra ou do lançamento. É a data exibida e a ordem da composição. |
| `analysisDate` | **novo** | Data que define o mês. Recorte do período e balde da série. |
| `analysisDateSource` | **novo**, enum `AnalysisDateSource` | `POSTED` · `INVOICE_DUE` · `PREDICTED_DUE` · `ESTIMATED_PURCHASE` · `OFFICIAL_DUE` |
| `source` | novo valor `OFFICIAL_BILL` | Entrada pelo total de Bill órfã (R4). `sourceId` = id da Bill. |

### Cálculo de `analysisDate`

| Origem | `analysisDate` | Fonte |
| --- | --- | --- |
| Transação de conta não cartão | `postedOn` | `POSTED` |
| Transação de cartão com `invoiceId` | `invoice.dueDate` | `INVOICE_DUE` |
| Transação de cartão sem fatura e cartão com ciclo | `cycleFor(profile, postedOn).dueDate` | `PREDICTED_DUE` |
| Transação de cartão sem fatura e sem ciclo | `postedOn` | `ESTIMATED_PURCHASE` |
| Parcela ou item de fatura | `invoice.dueDate` da fatura do item | `INVOICE_DUE` |
| Bill órfã sem compras no ciclo | `bill.dueDate` | `OFFICIAL_DUE` |

Invariante: para cada fato de cartão existe exatamente uma `analysisDate`. Portanto, ele aparece em exatamente um mês (SC-003).

## SpendingLine (reporting, interno → API)

Ganha `analysisDate` e `analysisDateSource`, copiados da entrada. Ambos entram na string canônica da revisão.

## Categoria virtual "Cartão sem detalhamento"

`ReportQueryResolver.CARD_UNDETAILED_ID` é um UUID fixo e determinístico, como `UNCATEGORIZED_ID`. O nome exibido é "Cartão sem detalhamento", e a categoria é de despesa. Não aceita limite de orçamento: `BudgetLimitService` a recusa como recusa "Sem categoria". Não é persistida em `category`.

## DashboardOpenInvoiceView (reporting → API)

| Campo | Tipo | Origem |
| --- | --- | --- |
| `invoiceId` | UUID | fatura `OPEN` de maior `cycleStart` já iniciado (`cycleStart ≤ hoje`) do cartão |
| `cardAccountId` | UUID | |
| `cardLabel` | string | apelido → instituição → "Cartão" |
| `total` | decimal string | `InvoiceView.total` |
| `currency` | string | moeda do cartão |
| `dueDate` | date | `InvoiceView.dueDate` |

Regras: uma por cartão incluído no recorte de contas, apenas com `total > 0`, ordenadas por `dueDate` e depois por `cardLabel`. Lista vazia quando não há nenhuma.
