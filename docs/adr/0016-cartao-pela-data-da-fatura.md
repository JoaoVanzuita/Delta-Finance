# ADR-0016 — Compras de cartão contam no mês de vencimento da fatura

**Status** Aceito para a F19 · **Data** 05/12/2026 · Substitui a regra de data da [ADR-0013](0013-shared-spending-projection.md) para cartões

## Contexto

A projeção de gasto (ADR-0013) contava cada compra de cartão na data da compra (`postedOn`). O titular pensa o mês pela fatura que paga, como no Mobills, e as compras do fim do ciclo apareciam num mês diferente do da fatura. [Especificação](../../specs/011-cartao-data-fatura/spec.md) · [Pesquisa](../../specs/011-cartao-data-fatura/research.md)

## Decisão

- **Data de análise própria (R1).** `ReportEntry` e `SpendingLine` ganham `analysisDate` e `analysisDateSource`. `occurredOn` continua sendo a data da compra, usada na exibição e no cursor. O recorte do período e o balde da série usam `analysisDate`. Dashboard, série, composição e Orçamento leem a mesma regra.
- **Origem da data.**
  - Conta que não é cartão: `postedOn` (`POSTED`).
  - Compra com fatura local, parcela ou item de fatura: vencimento da fatura (`INVOICE_DUE`).
  - Compra sem fatura em cartão com ciclo: vencimento previsto pelo ciclo (`PREDICTED_DUE`).
  - Compra sem fatura em cartão sem ciclo: a própria data, marcada como estimada (`ESTIMATED_PURCHASE`).
  - Bill oficial sem fatura local e sem compras no ciclo: total no vencimento, no grupo "Cartão sem detalhamento" (`OFFICIAL_DUE`).
- **Leitura dirigida por fatura (R2).** Uma consulta busca as faturas com vencimento no período. Outra consulta única lê as transações do período, as das faturas encontradas e as de cartão sem fatura dos 100 dias anteriores. Nada é persistido.
- **Abatimentos (R5).** Créditos anteriores reduzem o teto da compra só quando a data de análise deles é anterior ao período.
- **Pagamentos e transferências (R6).** Sem mudança: o pagamento de fatura e as transferências entre contas próprias continuam fora do gasto.
- **Fatura aberta (R9).** O resumo do Dashboard lista a fatura `OPEN` corrente de cada cartão (`openInvoices`), fora dos totais, para que o gasto do ciclo não fique invisível até o vencimento.
- **Revisão (R7).** `analysisDate` entra no hash da revisão, então uma realocação de fatura invalida a leitura com `Spending-Revision`.

## Alternativas consideradas

- **Trocar `occurredOn` pelo vencimento.** A composição perderia a data da compra e o cursor mudaria de sentido.
- **Janela ampliada para todas as contas.** Decifraria cerca de 4 meses de lançamentos para mostrar um.
- **Persistir o mês de análise.** Exigiria migration e recálculo a cada mudança de ciclo, contra a ADR-0013.
- **Ratear a Bill oficial pelas categorias.** Seria atribuição por suposição, proibida pela F06.

## Consequências e verificação

- Meses passados são recalculados na próxima leitura. Limites de orçamento não mudam.
- Em meses importados com fatura de outro ciclo, os totais por mês mudam de lugar, mas a soma de um ano completo se mantém.
- Uma mudança de ciclo não move compras já alocadas: o módulo de faturas preserva as alocações, e o mês segue a fatura em que cada compra está.
- O resumo do Dashboard passou de 70 para 72 consultas SQL (teto: 80).

Cobertura:

- `AnalysisDateResolverTest`, `ReportEntryAssemblerAnalysisDateTest`, `SpendingProjectionRevisionTest`.
- `CardDueDateDashboardIT`.
- Os ITs `DashboardIT`, `FinalDashboardIT`, `FinalInvoiceIT` e `InvoiceIT` foram atualizados para a regra nova.
- `QueryBudgetIT`.
