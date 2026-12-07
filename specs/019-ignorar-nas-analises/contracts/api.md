# Recorte proposto do contrato OpenAPI — F15

Base `/api/v1`. Incorporar este delta no [contrato canônico](../../001-finance/contracts/openapi.yaml) no início da implementação e regenerar os tipos do cliente. Valem a sessão, CSRF e as chaves de idempotência previstas nas rotas atuais.

## Escrita e leitura individual

| Operação | Contrato |
| --- | --- |
| `PATCH /transactions/{id}` | `TransactionCorrectionRequest.excludedFromAnalysis` é booleano opcional, com `true` para ignorar e `false` para incluir. Ausência mantém a escolha. Um PATCH pode também corrigir campos existentes sob suas validações usuais. Retorna 200 com a transação efetiva. |
| `GET /transactions` e `GET /transactions/{id}` | `Transaction.excludedFromAnalysis` é booleano obrigatório nas respostas que retornam a transação. |
| `GET /transactions` e `GET /transactions/summary` | Query opcional `excludedFromAnalysis`. Ausente abrange ambos os estados, `true` recorta as marcadas e `false` as desmarcadas. Seletores de marcação exigem uma transação de origem. Aplicar em conjunto com os filtros vigentes, inclusive busca e `toConfirm`. A lista respeita a paginação, o resumo usa o recorte completo. |

Exemplo de corpo de correção individual

```json
{"excludedFromAnalysis": true}
```

## Totais e composições

Acrescentar `IGNORED_BY_USER` ao enum `TransactionSummaryExclusion.reason`. No caso das duas marcadas, um elemento de `TransactionSummary.excluded` será o seguinte.

```json
{"reason":"IGNORED_BY_USER","count":2,"amount":null}
```

`count` conta transações de origem distintas no recorte. `amount` é nulo para este motivo, inclusive em recorte multimoeda. Uma marcação explícita tem precedência sobre os demais motivos na contagem. Um item ignorado não contribui para `income`, `expenses`, `result`, `countedCount`, `months`, `carriedInstallments` ou somas por moeda. As mudanças em Dashboard, relatórios e Orçamento se aplicam aos valores e linhas de composição que esses endpoints já retornam. Quando a composição expõe exclusões, o motivo é `IGNORED_BY_USER`. A revisão opaca identifica a composição atual e o orçamento mantém sua resposta de revisão obsoleta. Um PATCH que repete o estado mantém a revisão do mesmo recorte.

## Lotes

Usar os endpoints atuais em `/transactions/category-batches`. O campo `mode` admite `SET_EXCLUDED`. Para esse modo, a prévia exige `targetExcludedFromAnalysis` booleano e `selectionMode` igual a `SELECTION` ou `ALL_FILTER`. Destino e filtro da seleção são independentes. Preservar o contrato dos quatro modos de categorização para clientes existentes.

| Operação | Entrada ou saída do novo modo |
| --- | --- |
| `POST /preview` | Para `SELECTION`, exigir `transactionIds` não vazio e escopado ao titular. Para `ALL_FILTER`, usar os filtros da lista, inclusive `excludedFromAnalysis` e `toConfirm`, e as exceções `excludedTransactionIds`. Aplicar limites e cobertura de busca vigentes. Rejeitar combinação ambígua de seletores, alvo ausente e destino de categoria/regra no novo modo. Retornar 200 com o conjunto congelado, sem alterar transações. |
| `GET /{id}` e respostas das mutações | Em `CategoryBatch`, admitir categoria/nome nulos neste modo. Emitir `targetExcludedFromAnalysis`, `affectedFields: ["excludedFromAnalysis"]`, contagens e prazos reais. Itens já no alvo integram a contagem de pulados e aparecem como “Já nesse estado”. |
| `GET /{id}/items` e amostra | Em `CategoryBatchItem`, expor `previousExcludedFromAnalysis` para o novo modo, além de resultado, versão e código por item. |
| `POST /{id}/apply` e `POST /{id}/undo` | Reutilizar estados, janela e resposta 200 de resultado completo ou parcial. Prévia vencida ou desatualizada, reaplicação e undo expirado usam os conflitos 409 existentes. |

Exemplo de prévia para incluir novamente as despesas marcadas do período

```json
{
  "mode": "SET_EXCLUDED",
  "targetExcludedFromAnalysis": false,
  "selectionMode": "ALL_FILTER",
  "excludedFromAnalysis": true,
  "from": "2026-11-01",
  "to": "2026-11-30"
}
```

Todas as leituras e escritas derivam o titular da sessão. Um ID individual, de lote ou de transação explicitamente selecionada no novo modo que seja inexistente ou de outro titular recebe o mesmo 404. Manter respostas de autenticação, validação, limites e conflitos em ProblemDetail conforme cada operação. O dataset pessoal `transactions` passa a expor `excludedFromAnalysis` em CSV e JSONL.
