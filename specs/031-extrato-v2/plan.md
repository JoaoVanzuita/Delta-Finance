# Plano de implementação — Extrato v2

**F31 · 031-extrato-v2 · 09/12/2026** · [Especificação](spec.md)

## Decisões

| Tema | Decisão |
| --- | --- |
| Agrupar por fatura (Q3) | **No cliente**, sobre `invoiceDueDate` + `accountId`, sem `groupBy` no servidor. A lista usa página de 100 itens; quando há próxima página o rótulo mostra "N+ compras" e o grupo completa ao carregar mais. O cursor só quebra o grupo de cartões com mais de 100 compras no mês, caso em que o rótulo é conservador. |
| Estado da chave "Conta nos gastos" (Q2) | Derivado no cliente: conta = `!excludedFromAnalysis`. A opção "É entre minhas contas" aparece quando `type = TRANSFER`, `counterpartTransactionId` ou `matching.kind = TRANSFER`. Sem campo novo no contrato. |
| Contrato | Nenhuma mudança em OpenAPI/`schema.d.ts`; só o cliente `transactionsApi.setAnalysis` para o `PUT` já existente. |
| Outras receitas | Cliente: com `categoryId` de "Outros" e `type=CREDIT`/`direction=IN`, a busca soma a categoria "Pix e transferências" (páginas das duas fontes mescladas, cursores independentes). |
| Série mensal | Removida do Extrato (simplicidade). |
| Pendentes (Q4) | Marca textual "Pendente" no subtítulo; contam como qualquer lançamento. |

## Sequência

1. Spec/plano. 2. `setAnalysis` e helpers puros (`extrato.ts`). 3. Totais, lista, filtros em `Sheet`, seleção. 4. Detalhe em `Sheet`. 5. `QuickEntry`. 6. Testes, docs, medição.
