# ADR-0027 — Uma fatura por vencimento no cartão importado

**Status:** Aceita · **Data:** 09/12/2026 · **Contexto:** F30 / ADR-0012 / ADR-0016 · **Substitui** partes da [ADR-0012](0012-invoice-bill-attribution.md)

## Contexto

O cartão importado tinha duas fontes de verdade para a mesma fatura: o ciclo local, inferido pelo dia de fechamento do perfil, e a Bill do banco. Quando os dois divergiam apareciam dois totais, uma diferença e até "3 ciclos vencem neste mês". A ADR-0012 tratava a Bill como referência de conciliação e a fatura local como fonte; na prática o total exibido já era o do banco, mas as compras continuavam presas a um ciclo que o banco não usa. Utilizado, saldo devedor e disponível vinham de fontes diferentes (`CardDebtService`).

## Decisão

1. **A fatura do vencimento é a Bill.** Em cartão cuja conexão entrega Bills, a compra se vincula à fatura do vencimento da Bill: pelo mês informado pelo provedor (`billForecastDate`) ou, sem ele, pela janela de fechamento (a primeira Bill que fecha em até 45 dias após a data). Pagamento de fatura vai para a Bill imediatamente anterior. Nenhum ciclo é inferido pelo perfil (`BillInvoiceResolver`).
2. **Ciclo local só sem Bill.** Cartão manual, conexão sem Bills e datas fora de qualquer janela (antes da primeira Bill, ou depois da última, a fatura aberta ainda sem Bill) seguem o ciclo local. Quando a Bill do mesmo vencimento chega, ela absorve essa fatura.
3. **A fatura-Bill continua uma linha de `invoice`** (`source = LOCAL`), casada à `provider_bill` pela regra existente. Sem migração de esquema; itens, pagamentos e a atribuição de pagamentos da ADR-0012 (`SAME_CYCLE`/`NEXT_CYCLE`/`AMBIGUOUS`) permanecem.
4. **Fusão dos dados existentes (migração aprovada).** Faturas locais com exatamente o vencimento de uma Bill são fundidas em uma só (itens, pagamentos, decisões de pareamento, correspondências internas e `invoice_id` das transações são re-vinculados; as demais são removidas; o fechamento é alinhado ao da Bill). Faturas sem Bill permanecem; mesmo mês com outra data não funde e vai ao relatório. É idempotente e roda só por runner de manutenção, em simulação por padrão (`delta.maintenance.invoice-merge.dry-run=true`); ver [runbook](../runbooks/fusao-de-faturas.md).
5. **Visão geral simples (R13).** `GET /cards/overview` expõe, por cartão, `invoiceSummary {amount, dueDate, status}` (fatura do mês), `availableLimit` e `overdueAmount` (só quando maior que zero). Utilizado, saldo devedor, faturado e diferença do provedor ficam `deprecated` e saem na F35, na mesma versão.
6. **Divergência fora da tela.** A diferença entre compras locais e Bill vai para log sanitizado (contagens e identificadores internos, sem valores). `providerBill` sai da lista de faturas e da visão geral; o detalhe da fatura o mantém até a F33 trocar a tela, e a F35 o remove.

## Alternativas consideradas

- **Fundir por mês de vencimento.** Mais agressivo; arrisca juntar itens de ciclos distintos. Preferiu-se a data exata e relatar o resto.
- **Nova coluna/tabela para a fatura-Bill.** Exigiria migração de esquema e reescrita de ADR-0012 sem ganho; a linha existente já representa a Bill.
- **Fundir automaticamente na sincronização.** Contornaria a simulação e o backup que o risco pede; fica só no runner.
- **Trocar o formato de `currentInvoice`.** Quebraria o cliente atual; o campo novo é `invoiceSummary` e a limpeza fica para a F35.

## Consequências

- Para toda fatura com Bill comparável, o total exibido é o total da Bill; é protegido por `BillInvoiceIT`.
- Compras do mesmo vencimento ficam numa só fatura; "3 ciclos no mesmo mês" deixa de ser gerado e os já existentes saem pela fusão.
- Em cartão importado, itens e pagamentos manuais deixam de fazer sentido (R14); a UI os esconde na F33.
- A divergência deixa de ser visível ao titular; o diagnóstico depende do log e do relatório do runner.
