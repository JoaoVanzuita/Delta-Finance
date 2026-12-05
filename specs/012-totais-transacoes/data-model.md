# Modelo de dados · F08

Sem tabela nova. Possível migration aditiva só de índice (research R5), decidida pela medição.

## TransactionSummaryView (reporting → API)

| Campo | Tipo | Regra |
| --- | --- | --- |
| `scope` | enum `PERIOD` · `LAST_12_MONTHS` | `LAST_12_MONTHS` quando a requisição não traz `from`/`to` (R9). |
| `from`, `to` | date | Período efetivamente somado. |
| `income` | decimal string | Entradas em BRL, mesma regra de `income` do Dashboard. |
| `expenses` | decimal string | Saídas em BRL: soma das contribuições da projeção no período, depois do rateio. |
| `result` | decimal string | `income − expenses`. |
| `countedCount` | integer | Lançamentos que contribuíram. |
| `excluded` | lista de `TransactionSummaryExclusion` | Grupos fora do resultado (R8). Só grupos com contagem > 0. |
| `otherCurrencies` | lista de `CurrencyTotal` | `currency`, `count`, `income`, `expenses`, na moeda original. |
| `carriedInstallments` | `{count, amount}` ou nulo | Parcelas de compras de meses anteriores incluídas nas Saídas (R7). |
| `months` | lista de 12 `MonthTotal` | `month` (`YYYY-MM`) e `expenses`, do mais antigo ao mais recente, terminando no mês de `to` (R6). |
| `coverage` | `SearchCoverage` ou nulo | Presente quando há `q`. Repete a cobertura da lista. |

Invariantes:

- Sem `q`, com os mesmos filtros e período, `expenses` = `expenses` de `GET /dashboard/summary`.
- Com `categoryId`, `expenses` = valor da categoria em `GET /dashboard/categories`.
- O item de `months` cujo mês é o de `to` é igual a `expenses` quando o período é exatamente esse mês.

## TransactionSummaryExclusion

| Campo | Tipo | Regra |
| --- | --- | --- |
| `reason` | enum `OWN_TRANSFER` · `INVOICE_PAYMENT` · `PENDING` · `FOREIGN_CURRENCY` · `OTHER` | `OWN_TRANSFER` inclui `INVESTMENT_MOVEMENT`. `OTHER` reúne `SOURCE_REMOVED`, `UNLINKED_REFUND` e `NO_EXPENSE_EFFECT`. |
| `count` | integer | |
| `amount` | decimal string ou nulo | Soma absoluta em BRL. Nulo para `FOREIGN_CURRENCY`. |

## TransactionView (transactions → API)

Ganha `invoiceDueDate` (date, nulo quando a transação não tem fatura). Com período, o recorte da lista usa `invoiceDueDate` quando presente e `postedOn` nos demais casos (research R5).

## ReportEntryAssembler (regra alterada)

| Pagamento de fatura | Cartão no recorte | Resultado |
| --- | --- | --- |
| Sem filtro de conta | sim | Exclusão `INVOICE_PAYMENT` (como hoje). |
| Filtro = cartão | sim | Pagamento fora do recorte (débito é da conta pagadora). |
| Filtro = conta pagadora | não | Entrada de despesa na data do pagamento, categoria efetiva da transação. |
| Filtro com conta pagadora e cartão | sim | Exclusão `INVOICE_PAYMENT`. |
