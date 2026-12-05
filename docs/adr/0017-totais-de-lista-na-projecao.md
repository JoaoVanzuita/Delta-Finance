# ADR-0017 — Totais do filtro de Transações saem da projeção de gasto

**Status** Aceito para a F08 · **Data** 05/12/2026 · Complementa a [ADR-0013](0013-shared-spending-projection.md) e a [ADR-0016](0016-cartao-pela-data-da-fatura.md)

## Contexto

Para responder "quanto gastei com café neste mês", o titular filtrava a lista e somava à mão. Uma soma da lista não serve: ela contaria transferências, pagamentos de fatura e compras em duplicidade, e recortaria compras de cartão pela data da compra, não pelo mês em que contam. [Especificação](../../specs/012-totais-transacoes/spec.md) · [Pesquisa](../../specs/012-totais-transacoes/research.md)

## Decisão

- **Endpoint no módulo de relatórios.** `GET /api/v1/transactions/summary` aceita os filtros da lista e é servido por `reporting`.
- **Totais sobre a projeção.** Entradas, Saídas, exclusões e série usam a montagem de entradas e o rateio do Dashboard e do Orçamento. Sem busca, as Saídas são iguais às do Dashboard no mesmo recorte.
- **Busca e status por IDs.** A projeção não conhece o texto nem o status. O módulo de transações devolve os IDs que casam, sem recorte de período, e a projeção é filtrada por eles antes do rateio. Categoria, tipo e origem continuam na projeção, para que um reembolso siga a compra original.
- **Pagamento de fatura contextual.** O pagamento conta como despesa somente quando a conta pagadora está no recorte e o cartão não está. Nesse caso as exclusões por transferência não se aplicam a ele, e um pagamento manual sem lançamento gera a própria linha. Em "todas as contas", as compras contam e o pagamento fica fora.
- **Lista pelo mês de análise.** Com período, a lista, a contagem e a seleção de "todos os N resultados" recortam por `coalesce(vencimento da fatura, posted_on)`. A ordem e o cursor continuam por `posted_on desc, id desc`. A linha mostra "Fatura vence dd/MM".
- **Série de 12 meses.** Uma segunda montagem, sobre os 12 meses civis que terminam no mês de `to`, com os tetos de abatimento aplicados mês a mês. O período é montado à parte, exatamente como no Dashboard.
- **Parcelas.** Parcelas de compras que aparecem na lista de um período anterior somam nas Saídas e são informadas à parte (`carriedInstallments`).
- **Teto.** Acima de 20.000 itens no recorte (ou na busca), ou com período maior que 366 dias, a resposta é `409 SUMMARY_TOO_LARGE`. A lista continua respondendo.

## Alternativas consideradas

- **Somar no cliente.** A lista é paginada e não conhece abatimentos, transferências nem faturas.
- **Somar no módulo de transações.** Criaria uma segunda regra de gasto, que divergiria do Dashboard.
- **Persistir totais.** Uma correção afetaria meses diferentes e exigiria invalidação, contra a ADR-0013.
- **Uma única montagem para período e série.** Os tetos de abatimento do período deixariam de coincidir com os do Dashboard.

## Limites conhecidos

- Compra sem fatura em cartão com ciclo (`PREDICTED_DUE`) aparece na lista pela data da compra, enquanto o total usa o vencimento previsto. A geração de faturas aloca a compra na sincronização ou correção seguinte.
- O teto da busca considera os resultados em todo o histórico, não só no período.
- Um pagamento registrado na fatura e, além disso, lançado à mão como débito sem vínculo conta duas vezes no recorte da conta pagadora.
- Com o período na lista aplicado como filtro, e não como condição de índice, períodos antigos leem mais linhas.

## Consequências e verificação

- O Dashboard filtrado pela conta pagadora passa a incluir o pagamento da fatura, inclusive em meses passados.
- Dashboard e Orçamento sem filtro de conta não mudam, nem em valores nem em número de consultas.
- A lista ganhou uma consulta por página (vencimento das faturas).

Cobertura: `TransactionSummaryServiceTest`, `ReportEntryAssemblerInvoicePaymentTest`, `TransactionSummaryIT`, `CardDueDateDashboardIT`, `TransactionSearchIT`, `QueryBudgetIT`, `TransactionTotalsBar.test.tsx`, `TransactionMonthBars.test.tsx` e `e2e/transactions-totals.spec.ts`.
