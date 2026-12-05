# Roteiro de validação · F08

Dados 100% sintéticos (G6). Relógio fixo em 22/11/2026 nos ITs.

## Pré-requisitos

- `cd server && ./mvnw verify` e `cd client && npm run verify` verdes antes de começar.
- Baseline registrada em `evidence/baseline.md` (tarefa T001).

## Cenário sintético base

- Cartão "Cartão Alfa" (Pluggy stub), com fechamento no dia 25 e vencimento no dia 5.
- Conta corrente manual "Conta F08" e conta em USD "Conta Exterior".
- Categorias "Café F08" e "Mercado F08".
- Lançamentos:
  - "Café Centro" no cartão em 10/10 (R$ 12) e 20/10 (R$ 15), e na conta corrente em 12/11 (R$ 9);
  - reembolso de R$ 5 vinculado à compra de 20/10, em 22/10 no cartão (mesmo ciclo, fatura de 05/11);
  - transferência entre contas próprias "Reserva café" de R$ 200 em 15/11;
  - "Mercado" de R$ 300 em 3× no cartão em 10/10;
  - US$ 20 "Café exterior" em 14/11 na conta em USD;
  - pagamento de R$ 122 da fatura de 05/11 (12 + 15 − 5 + 100 da 1ª parcela) pela conta corrente em 05/11.

## Cenários

| ID | Passos | Esperado |
| --- | --- | --- |
| IT-1 | `GET /transactions/summary?q=café&from=2026-11-01&to=2026-11-30` | Saídas = 12 + 15 + 9 − 5 = R$ 31,00. Entradas R$ 0,00. `excluded` tem `OWN_TRANSFER` (1, R$ 200) e `FOREIGN_CURRENCY` (1). `otherCurrencies` tem USD 20,00. |
| IT-2 | Mesma busca, outubro e dezembro | Outubro: Saídas R$ 0,00 e nenhuma compra de café na lista, porque elas contam na fatura de 05/11. Dezembro: Saídas R$ 0,00. |
| IT-3 | `categoryId=Mercado F08`, meses de novembro, dezembro e janeiro | R$ 100 por mês. `carriedInstallments` em dezembro e janeiro. A soma dos três meses é R$ 300. |
| IT-4 | Sem `q`, todas as contas, novembro | `expenses` = `expenses` de `GET /dashboard/summary` em novembro. Por categoria, igual a `GET /dashboard/categories`. |
| IT-5 | `accountId=Conta F08`, novembro | O pagamento de R$ 122 entra nas Saídas, junto com o café de R$ 9: R$ 131,00. `GET /dashboard/summary` com o mesmo filtro dá o mesmo valor. |
| IT-6 | `accountId=Cartão Alfa`, novembro | Saídas R$ 122,00 (compras da fatura de 05/11, com o reembolso abatido e a 1ª parcela). O pagamento não aparece. |
| IT-7 | Todas as contas, novembro | As compras contam uma vez. `excluded` tem `INVOICE_PAYMENT` com R$ 122. Orçamento de novembro igual ao de antes da F08. |
| IT-8 | `GET /transactions?from=2026-11-01&to=2026-11-30` | A lista inclui as compras de outubro da fatura de 05/11, com `invoiceDueDate = 2026-11-05`. A compra de 28/10 só aparece em dezembro. |
| IT-9 | Série com `q=café` e `to=2026-11-30` | 12 meses de dez/2025 a nov/2026. O valor de novembro é igual ao IT-1. |
| IT-10 | Sem período | `scope = LAST_12_MONTHS`, de 01/12/2025 a 22/11/2026. |
| IT-11 | Recorte com mais de 20.000 lançamentos (teto reduzido por propriedade no teste) | `409 SUMMARY_TOO_LARGE`. A lista continua respondendo 200. |
| IT-12 | Outro titular com os mesmos filtros e o ID da conta de Alice | A mesma resposta da lista para recurso alheio; nenhum total de Alice. |
| IT-13 | Desempenho com 2.000 e 20.000 lançamentos | Consultas e tempo registrados; resumo do Dashboard filtrado por conta dentro de SC-005. |

## Interface

1. Em `/transactions?q=café&from=2026-11-01&to=2026-11-30`, a barra mostra Entradas, Saídas e Resultado, o resumo do que ficou fora e as 12 barras.
2. Ocultar valores mascara a barra e as barras mensais, inclusive no texto acessível.
3. Tocar na barra de outubro troca o período para outubro e mantém a busca.
4. Corrigir a categoria de uma linha atualiza a barra sem recarregar a página.
5. Rodar o axe em 320, 375, 768 e 1280 px, temas claro e escuro.

## Evidência

- `evidence/baseline.md`: consultas e tempos antes e depois.
- `evidence/passos.md`: "quanto gastei com café neste mês", passos antes e depois (meta: no máximo 2).
