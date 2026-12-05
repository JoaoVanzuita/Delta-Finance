# Pesquisa · F19 — Compras de cartão no mês de vencimento da fatura

**Data** 05/12/2026 · [Especificação](spec.md) · [Plano](plan.md)

## Estado atual verificado no código

- `ReportEntryAssembler.entries` monta todas as contribuições de uma leitura. Transações vêm de `TransactionQueryService.listForReporting` por `postedOn ∈ [from, toExclusive)`. Parcelas (`installmentItems`) e itens sem transação (`unlinkedItems`) vêm por `InvoiceItem.occurredOn` no mesmo intervalo. A entrada guarda `occurredOn` = data da transação ou do item.
- `ReportEntry.occurredOn` alimenta a ordenação, `capExpenseReductions`, `SpendingAllocator` (ordem dos abatimentos e `SpendingLine.occurredOn`), `DrillDownService` (cursor `occurredOn|id`) e `ReportingService.timeseries` (`bucketStartFor(entry.occurredOn())`).
- `SpendingProjectionService.month` alimenta o Orçamento. `summaryWithRevision`, `categoriesWithRevision`, `timeseries` e drill-down alimentam o Dashboard. Ou seja, a regra de data está concentrada no assembler e no uso de `occurredOn` para recorte e balde.
- `Transaction.invoiceId` liga uma compra de cartão à fatura local. `Invoice` tem `cycleStart`, `cycleEnd`, `closingDate` e `dueDate`. `CardCycleService.cycleFor(profile, date)` calcula o vencimento previsto quando há `card_profile` com ciclo.
- Pagamentos de fatura (`InvoicePaymentReport`) já são excluídos do gasto com o motivo `INVOICE_PAYMENT`, pela data `paidOn`.
- Bills oficiais sem fatura local são expostas por `ProviderBillService.orphanInvoices` como `InvoiceView` com `officialOnly = true`, `dueDate` e total oficial. Hoje não entram em nenhum relatório.
- A revisão (`SpendingProjectionService.revision`) é um hash das linhas, incluindo a data. Se uma mudança de ciclo desloca uma compra para outro mês, as linhas mudam e a revisão muda junto. Não é preciso ouvir `CardRecalculationRequestedEvent`.
- O Dashboard já tem `nextInvoice` (`DashboardInvoiceAttentionView`), que mostra a fatura fechada que vence em até 7 dias ou já venceu. Não existe uma visão da fatura aberta. `CardOverviewService` já escolhe a `currentInvoice` (`OPEN` com maior `cycleStart`).
- O último ADR do repositório é `0015-proventos-conta-investimento.md`.

## Decisões

### R1 · Data de análise como campo próprio da entrada

- **Decisão** · `ReportEntry` ganha `analysisDate` e `analysisDateSource` (`POSTED`, `INVOICE_DUE`, `PREDICTED_DUE`, `ESTIMATED_PURCHASE`, `OFFICIAL_DUE`). `occurredOn` continua sendo a data da compra. O recorte do período e o balde da série usam `analysisDate`. A data exibida na composição continua sendo `occurredOn` (FR-008).
- **Motivo** · Separa "quando aconteceu" de "em que mês conta", sem perder a data da compra. Uma regra única no assembler garante que Dashboard, série, composição e Orçamento usem a mesma data (FR-007).
- **Alternativas** · Trocar `occurredOn` pela data de vencimento: a composição perderia a data da compra e o cursor mudaria de significado. Fazer o deslocamento em cada consumidor: repetiria a regra em cinco lugares.

### R2 · Leitura dirigida por fatura, não janela ampliada

- **Decisão** · Contas que não são cartão continuam com `postedOn ∈ [from, toExclusive)`. Para cartões:
  1. Faturas locais com `dueDate ∈ [from, toExclusive)`, buscadas por uma nova consulta de `InvoiceRepository`.
  2. Transações efetivas com `invoiceId` nessas faturas, buscadas por nova consulta de `TransactionRepository`, em qualquer `postedOn`.
  3. Parcelas e itens sem transação dessas faturas, por `invoiceId`.
  4. Compras de cartão sem fatura com `postedOn ∈ [from − 100 dias, toExclusive)`, mantidas só se a data de análise calculada cair no período.
  5. Transações de cartão do período normal cuja fatura vence fora do período são descartadas.
- **Motivo** · Uma janela fixa ampliada para todas as contas decifraria cerca de 4 meses de lançamentos para mostrar um. Isso ameaça o SC-006 e o teto de consultas da ADR-0013. A leitura por fatura busca apenas o que conta no mês, com um número de consultas constante por leitura.
- **Alternativas** · Janela de 100 dias para tudo e filtro em memória: código mais simples, mas custo 3–4× na decifragem. Persistir `analysis_month` na transação: exigiria migration e recálculo a cada mudança de ciclo, o que contraria a ADR-0013 (nada de somatório persistido).
- **Teto da busca sem fatura** · 100 dias cobrem um ciclo de até 31 dias somado a um intervalo de até 69 dias entre fechamento e vencimento. Uma compra mais antiga que isso sem fatura cai em `ESTIMATED_PURCHASE` na própria data. Ela já teria sido lida pela consulta normal do período.

### R3 · Compras sem fatura

- **Decisão** · Se o cartão tem ciclo (`CardCycleService.profileFor`), a data de análise é o `dueDate` de `cycleFor(profile, postedOn)`, com fonte `PREDICTED_DUE`. Sem ciclo, a data de análise é `postedOn`, com fonte `ESTIMATED_PURCHASE`.
- **Motivo** · FR-004. Usa a mesma conta que o ciclo do cartão já faz ao gerar faturas, então a compra cai no mesmo mês quando for alocada.

### R4 · Fatura apenas oficial

- **Decisão** · Para cada Bill órfã (`ProviderBillService.orphanInvoices`) com `dueDate` no período, total maior que zero e moeda BRL, o assembler gera uma entrada `OFFICIAL_BILL` de despesa. A entrada vai para a categoria virtual `ReportQueryResolver.CARD_UNDETAILED_ID` ("Cartão sem detalhamento"), com fonte de data `OFFICIAL_DUE`. Ela só é gerada se nenhuma transação efetiva desse cartão tiver `postedOn` no ciclo da Bill (`cycleStart..closing` da `InvoiceView`) e se nenhuma fatura local cobrir o mesmo vencimento.
- **Motivo** · FR-006. Sem isso, um mês importado apenas com a fatura oficial pareceria sem gasto no cartão. A condição de ciclo vazio evita contagem dupla quando há compras locais.
- **Alternativas** · Ratear o total pelas categorias do mês anterior: seria uma suposição, proibida pela F06 (FR-009 da F06: "nenhuma exclusão é atribuída a uma categoria por suposição").
- **Orçamento** · Como "Sem categoria", a categoria virtual não aceita limite. Ela entra no gasto geral e aparece como linha no Orçamento.

### R5 · Abatimentos e teto ao valor original

- **Decisão** · `remainingReduction` passa a buscar os créditos vinculados com `postedOn < toExclusive`, calcular a data de análise de cada um e somar como anteriores apenas os que têm `analysisDate < from`. Os créditos de fatura (`EXPENSE_DECREASE`) continuam limitados pelo total corrente da fatura e pelo gasto bruto do cartão no período. O gasto bruto passa a ser calculado sobre as entradas do próprio período de análise.
- **Motivo** · FR-005. Um estorno lançado antes do fim do mês, mas em fatura do mês seguinte, não pode reduzir o teto do mês corrente.

### R6 · Pagamentos e transferências

- **Decisão** · Sem mudança. O pagamento continua sendo excluído pela data `paidOn`, com o motivo "Pagamento de fatura". Transferências entre contas próprias continuam excluídas (`OWN_TRANSFER`).
- **Motivo** · FR-002. O pagamento é movimento da conta corrente, não consumo. A semântica contextual (conta pagadora filtrada sozinha) é da F08.

### R7 · Revisão e recálculo

- **Decisão** · A entrada canônica da revisão inclui `analysisDate`. Nenhum listener novo.
- **Motivo** · FR-009. Mudanças de alocação alteram `analysisDate` ou o conjunto de linhas e, portanto, a revisão. O mecanismo da F06 (`Spending-Revision`, `Budget-Precondition`) já trata a leitura desatualizada.
- **Achado na implementação (05/12/2026)** · Mudar o ciclo do cartão (`CardProfileUpdatedListener` → `ensureInvoices`) só aloca compras ainda sem fatura e preserva as alocações existentes. Compras que chegam depois do fechamento vão para a fatura aberta seguinte (`InvoiceCycleLookup.invoiceForDate`). A F19 não altera essas regras do módulo de faturas: o mês segue sempre a fatura em que a compra está. O IT `CardDueDateDashboardIT` verifica a invariante "categorias do mês = compras das faturas que vencem no mês" após a mudança de ciclo, e a mudança de revisão quando uma correção realoca a compra.

### R8 · Ordenação e paginação

- **Decisão** · O cursor da composição e do drill-down continua sendo `occurredOn|id`, e a ordem continua sendo `occurredOn`, depois `id`.
- **Motivo** · FR-008. Todas as linhas da página pertencem ao período de análise, e a data da compra é a data exibida. O cursor existente continua estável, sem migração de cursores abertos.

### R9 · Fatura aberta no Dashboard

- **Decisão** · `DashboardSummaryView` ganha `openInvoices: List<DashboardOpenInvoiceView>`. Para cada cartão incluído no recorte, entra a fatura local `OPEN` de maior `cycleStart` com `total > 0`. A lista é ordenada por `dueDate` e depois pelo rótulo. A seleção reutiliza a regra de `CardOverviewService` por meio de um método público novo em `InvoiceQueryService` (`openInvoices(userId, cardIds)`), para não duplicar o critério. O rótulo usa `cardLabel(account)`, já existente (apelido, depois instituição).
- **Motivo** · FR-011. Com a data da fatura, as compras do ciclo corrente somem do mês até o vencimento. A linha evita que o titular ache que gastou menos.
- **Alternativas** · Somar a fatura aberta num indicador "previsto": cria mais um número no topo, contra a diretriz de simplicidade. Reaproveitar `nextInvoice`: ele trata atenção a vencimento (fatura fechada), outro fato.

### R10 · Número do ADR

- **Decisão** · `docs/adr/0016-cartao-pela-data-da-fatura.md`. O plano de simplificação reservava 0021. Como a F19 é a primeira a ser implementada, ela recebe o próximo número livre, e as demais features renumeram ao entrar.

### R11 · Meses passados

- **Decisão** · Recalculados pela regra nova na primeira leitura. Nenhuma migração, nenhum limite alterado (FR-010). A evidência registra o antes e o depois de um mês sintético.
