# Pesquisa · F08 — Totais e série mensal do filtro em Transações

**Data** 05/12/2026 · [Especificação](spec.md) · [Plano](plan.md)

## Estado atual verificado no código (commit `1e3f08d`)

- `GET /api/v1/transactions` (`transactions/api/TransactionController#list`) aceita `cursor`, `limit`, `accountId`, `categoryId`, `status`, `type`, `origin`, `from`, `to`, `minAmount`, `maxAmount`, `q`, `prefix`, `uncategorized` e `currency`. Responde com `TransactionPageResponse(items, nextCursor, hasMore, total, coverage)`, em que `total` é uma contagem.
- Sem `q`, `TransactionQueryService.list` e `count` usam `TransactionRepository.findPage`, `findPageAfter` e `count` (JPQL) com `t.postedOn between :from and :to`, ordenados por `postedOn desc, id desc`. A faixa de valor é aplicada depois da decifragem, em blocos.
- Com `q`, `TransactionSearchQueryService.search` monta SQL nativo sobre o índice cego (`select t.id, t.posted_on from transaction t where t.user_id = ? …`), com a mesma ordem. Com faixa de valor, recusa acima de `SearchProperties.maxAmountScan` (20.000) com `SEARCH_TOO_BROAD`. Aplica `SearchRateLimiter` e devolve `SearchCoverage`.
- A projeção de gastos (`SpendingProjectionService`, ADR-0013 e ADR-0016) devolve `SpendingLine` (contribuições assinadas de despesa) e `SpendingExclusion`, ambos com `transactionId`, `analysisDate` (só nas linhas), `reasonCode` e valores. Receitas são calculadas por `ReportingService.summaryWithRevision` sobre o mesmo `ReportEntryAssembler`.
- `ReportEntryAssembler.exclusionReason` exclui sempre o pagamento de fatura (`INVOICE_PAYMENT`), qualquer que seja o filtro de conta. Também exclui `OWN_TRANSFER`, `INVESTMENT_MOVEMENT`, `FOREIGN_CURRENCY`, `PENDING_PURCHASE`, `SOURCE_REMOVED`, `UNLINKED_REFUND` e `NO_EXPENSE_EFFECT`.
- Parcelas de cartão (`INVOICE_ITEM`) carregam o `transactionId` da compra original.
- `ResolvedReportQuery` já suporta `accountIds`, `categoryId`, `type`, `origin`, `minAmount` e `maxAmount`. Não suporta texto, status nem moeda.
- O `ModuleBoundaryTest` (ArchUnit) proíbe ciclos entre módulos. `reporting` e `invoices` já dependem de `transactions`, então `transactions` não pode depender de nenhum dos dois.
- No cliente, `TransactionsPage` mostra "N resultados" (`firstPage.total`) e a cobertura. As query keys vêm de `lib/query-keys.ts` (prefixo `['transactions']`), e a invalidação em `lib/invalidation.ts` já invalida o prefixo inteiro em correção, lote, desfazer e exclusão.

## Decisões

### R1 · Endpoint no módulo reporting

- **Decisão** · `GET /api/v1/transactions/summary` é servido por um controller em `reporting/api` (`TransactionSummaryController`), com o serviço `TransactionSummaryService` em `reporting/application`. Ele pede a `transactions` apenas os IDs que casam com a busca, por um método público novo.
- **Motivo** · O plano técnico sugeria o serviço em `transactions/application`, mas a classificação mora em `reporting`, que já depende de `transactions`. Inverter criaria um ciclo, recusado pelo `ModuleBoundaryTest`. O caminho da URL continua sob `/transactions`, que é o que o cliente vê.
- **Alternativas** · Um evento ou porta para quebrar o ciclo: indireção sem ganho. Duplicar a classificação em `transactions`: viola a regra de uma só apuração.

### R2 · Totais sobre a projeção, não sobre a lista

- **Decisão** · O total é calculado pela mesma montagem de entradas do Dashboard (`ReportEntryAssembler` → `SpendingAllocator`), com os filtros mapeados para `ReportQuery`. Com `q`, as entradas e exclusões são filtradas pelo conjunto de `transactionId` que casam com a busca. Status, moeda e "sem categoria" viram filtros sobre as linhas da projeção.
- **Motivo** · FR-001 e SC-002. Somar a lista diretamente repetiria a regra de reembolsos, transferências, investimentos e faturas, e divergiria do Dashboard.
- **Mapeamento de filtros**
  - `accountId` → `accountIds`; `categoryId` → `categoryId`; `uncategorized` → `UNCATEGORIZED_ID`; `type` e `origin` → os mesmos campos; `minAmount` e `maxAmount` → os mesmos campos.
  - `status`: só `POSTED` e `RECONCILED` contribuem. Com `status=PENDING`, os totais são zero e os pendentes aparecem em "fora".
  - `currency` diferente de BRL: Entradas e Saídas em BRL zeradas, com o valor em `otherCurrencies`.
  - `q`: interseção por `transactionId` (R3).

### R3 · Conjunto de IDs da busca

- **Decisão** · Novo método público `TransactionSearchQueryService.matchingIds(userId, criteria, cap)`. Ele reusa `buildFilter` sem cursor e sem `from`/`to` (o período é aplicado pela projeção, pelo mês de análise) e devolve no máximo `cap + 1` IDs. Também aplica o limite de requisições e devolve a cobertura.
- **Motivo** · Uma compra de cartão de outubro que conta em novembro precisa casar com a busca de novembro. Filtrar por `posted_on` no índice a perderia.
- **Teto** · `SearchProperties.maxAmountScan` (20.000), reaproveitado como teto do resumo. Acima disso, `409 SUMMARY_TOO_LARGE`. Sem `q`, o teto é aplicado ao número de entradas da projeção.

### R4 · Regra contextual do pagamento de fatura

- **Decisão** · Em `ReportEntryAssembler`, o pagamento de fatura só é exclusão `INVOICE_PAYMENT` quando o cartão da fatura está no recorte de contas (`accountIncluded(resolved, cardAccountId)`). Se o recorte tem a conta pagadora e não tem o cartão, o pagamento vira uma entrada de despesa (`TRANSACTION`, `Direction.EXPENSE`) na data do pagamento (`POSTED`), com a categoria efetiva da transação.
- **Motivo** · FR-003 e FR-004. A regra fica na montagem de entradas, então vale para Dashboard e Transações ao mesmo tempo. Sem filtro de conta, todas as contas estão no recorte, logo nada muda para o Orçamento, que nunca filtra por conta.
- **Exclusão nova** · Quando o pagamento fica fora porque as compras estão no recorte, o motivo continua `INVOICE_PAYMENT`. O cliente rotula como "Pagamento de fatura · compras já somadas".
- **Alternativas** · Fazer a regra só no endpoint novo: o Dashboard filtrado por conta divergiria de Transações (contra a decisão do titular).

### R5 · Mês de análise na lista

- **Decisão** · Com `from`/`to`, a lista e a contagem passam a usar como data de recorte o vencimento da fatura quando a transação tem `invoice_id`, e `posted_on` nos demais casos. A ordenação e o cursor continuam por `posted_on desc, id desc`. A `TransactionView` ganha `invoiceDueDate` (nulo sem fatura). O cliente mostra "Fatura vence dd/MM" com ele.
- **Fronteira de módulos** · `invoices` depende de `transactions`. Por isso, `transactions` não pode importar classes de `invoices` nem o `AnalysisDateSource` de `reporting`. O vencimento é lido por SQL sobre a tabela `invoice`, escopado por `user_id`:
  - no SQL nativo da busca: `left join invoice i on i.user_id = t.user_id and i.id = t.invoice_id` e `coalesce(i.due_date, t.posted_on) between ? and ?`;
  - na JPQL de `findPage`, `findPageAfter` e `count`, por subconsulta correlacionada. Se o Hibernate não aceitar a subconsulta dentro de `coalesce`, essas três consultas migram para SQL nativo no mesmo formato da busca;
  - na montagem da view, uma consulta em lote `select id, due_date from invoice where user_id = ? and id in (…)` no `TransactionViewAssembler`.
- **Motivo** · FR-005. Sem isso, a lista de novembro mostraria as compras de novembro, que contam em dezembro, e o total mostraria as de outubro. Lista e total não fechariam.
- **Limite conhecido** · Compra sem fatura em cartão com ciclo (`PREDICTED_DUE` na projeção) aparece na lista pela data da compra, enquanto o total usa o vencimento previsto. É um estado transitório: a geração de faturas aloca a compra na mesma sincronização ou correção. Calcular o ciclo em SQL não compensa. Compra em cartão sem ciclo (`ESTIMATED_PURCHASE`) usa a data da compra nos dois lados.
- **Índice** · Avaliar no plano de execução se o `left join` mantém o uso do índice `(user_id, posted_on)`. Se não, criar por migration aditiva um índice em `invoice (user_id, id) include (due_date)`.

### R6 · Série de 12 meses na mesma passada

- **Decisão** · Uma única projeção cobre `[início do 12º mês anterior, fim do período]`. Os totais do período são filtrados por `analysisDate ∈ [from, to]`, e a série agrupa as saídas por mês de `analysisDate`. O redistribuidor de excedentes (`SpendingAllocator`) é executado por mês, para que cada barra seja igual ao total daquele mês.
- **Motivo** · SC-004. Uma leitura em vez de 13. A exigência de igualdade por mês (US2-2) impede alocar a janela inteira de uma vez, porque os excedentes de reembolso se redistribuem dentro do mês.
- **Alternativas** · 12 chamadas ao endpoint atual de série: 12 vezes o custo. Série só do período: não mostra o "antes".

### R7 · Parcelas de compras anteriores

- **Decisão** · Linhas `INVOICE_ITEM` cujo `transactionId` não está na página do período (a compra original tem mês de análise anterior) somam normalmente nas Saídas. O resumo devolve `carriedInstallments` (contagem e valor), e a barra mostra "Inclui parcelas de compras anteriores: R$ X".
- **Motivo** · FR-006. A lista mostra a compra no mês da primeira fatura. A nota explica por que a soma visível difere da lista.

### R8 · Fora do resultado

- **Decisão** · `excluded` agrupa as exclusões do recorte em `OWN_TRANSFER` (inclui `INVESTMENT_MOVEMENT`), `INVOICE_PAYMENT`, `PENDING`, `FOREIGN_CURRENCY` e `OTHER`, cada uma com contagem e valor absoluto em BRL. `FOREIGN_CURRENCY` não tem valor em BRL e é detalhado em `otherCurrencies`.
- **Motivo** · FR-007. Um resumo curto evita um filtro novo, que seria mais um conceito na tela.

### R9 · Sem período

- **Decisão** · Sem `from`/`to`, o resumo usa `to = hoje` e `from = 1º dia do 11º mês anterior` (12 meses), com `scope = LAST_12_MONTHS` na resposta.
- **Motivo** · FR-009. O histórico inteiro pode passar de 20 mil lançamentos, e a pergunta usual é recente.

### R10 · Revisão e cache

- **Decisão** · A resposta traz o cabeçalho `Spending-Revision`, calculado como no Dashboard. Não há cache no servidor nesta entrega. A TanStack Query mantém o resultado por chave, e a invalidação por prefixo `['transactions']` cobre as mutações.
- **Motivo** · Medir antes de cachear (IT de desempenho). O plano técnico citava o cache por revisão como mitigação, que fica disponível se o SC-004 falhar.

### R11 · Número do ADR

- **Decisão** · `docs/adr/0017-totais-de-lista-na-projecao.md`. O plano reservava 0016, que foi usado pela F19.
