# Contrato de interface · F08

## 1 · Barra de totais (`TransactionTotalsBar`)

- Lugar: acima da lista, abaixo da busca e dos filtros. Substitui a linha "N resultados", que passa a fazer parte da barra.
- Conteúdo, em uma linha que quebra no celular: **Entradas {valor} · Saídas {valor} · Resultado {valor}**. O Resultado leva o sinal e a cor de receita ou despesa, como no Dashboard.
- Linha secundária, só com conteúdo:
  - "{n} lançamentos · {k} fora do resultado", seguido do detalhe por motivo: "Entre suas contas: R$ X", "Pagamento de fatura · compras já somadas: R$ X", "{n} pendentes", "{n} em outra moeda", "{n} outros".
  - "Inclui parcelas de compras anteriores: R$ X" quando `carriedInstallments` existe.
  - Valores em outra moeda: "US$ 20,00 em outra moeda, fora do total".
  - "Últimos 12 meses" quando `scope = LAST_12_MONTHS`.
  - "Total parcial · {texto de cobertura}" quando a cobertura não é `FULL`.
- Estados:
  - carregando: esqueleto com a mesma altura;
  - erro: "Não foi possível somar este recorte." e o botão "Tentar de novo";
  - `409 SUMMARY_TOO_LARGE`: "Há lançamentos demais para somar. Escolha um período menor.";
  - sem lançamentos: a barra some, e a lista mostra o vazio atual.
- Máscara (`ValueVisibilityContext`): todos os valores usam `MoneyText`. Nada de valor em `aria-label` quando a máscara está ativa.
- A barra é uma `region` com nome "Totais do filtro".

## 2 · Barras mensais (`TransactionMonthBars`)

- Aparecem só com `q` ou `categoryId` (ou `uncategorized`) ativos.
- São 12 barras verticais compactas, rotuladas pelo mês abreviado ("jan", "fev"…). A barra do mês de `to` fica destacada.
- Cada barra tem o valor como texto acessível (mascarado quando a máscara está ativa). O conjunto é uma lista com nome "Saídas por mês".
- Tocar numa barra aplica o período daquele mês na URL (`from`/`to`) e mantém os outros filtros.
- Sem gráfico de biblioteca: são elementos simples, com altura proporcional calculada no cliente só para desenho. O valor exibido vem da API (constituição XI).

## 3 · Linha da lista

- A data principal continua sendo a data do lançamento (`postedOn`).
- Texto secundário "Fatura vence {dd/MM}" (`formatDayMonth`) quando `invoiceDueDate` existe. Reusar a copy de `analysisDateLabel('INVOICE_DUE', …)` da F19.
- O pagamento de fatura não ganha rótulo na linha. A explicação fica na barra ("Pagamento de fatura · compras já somadas"), para não criar um campo novo na transação.

## 4 · Copy

| Chave | Texto |
| --- | --- |
| Entradas | "Entradas" |
| Saídas | "Saídas" |
| Resultado | "Resultado" |
| Entre contas | "Entre suas contas: {valor}" |
| Pagamento | "Pagamento de fatura · compras já somadas: {valor}" |
| Parcelas | "Inclui parcelas de compras anteriores: {valor}" |
| Escopo | "Últimos 12 meses" |
| Limite | "Há lançamentos demais para somar. Escolha um período menor." |
