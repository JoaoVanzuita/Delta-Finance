# Recorte proposto do OpenAPI — F16

Integrar ao [contrato canônico](../../001-finance/contracts/openapi.yaml) e regenerar os tipos durante a implementação. Base `/api/v1`. Sessão obrigatória; aplicar CSRF às mutações e o padrão de idempotência das rotas equivalentes. IDs pessoais derivam do recurso e titular da sessão. Os exemplos usam identificadores abreviados apenas no texto; os campos de ID do contrato são UUID.

## Catálogo e edição individual

| Operação | Entrada | Saída e comportamento |
| --- | --- | --- |
| `GET /tags` | `includeArchived` opcional, false por padrão | 200 com lista de `Tag` do titular. Com true, inclui arquivadas para histórico e gestão. |
| `POST /tags` | Nome obrigatório, cor opcional | 201 com `Tag`. Nome repetido no catálogo do titular retorna 409 `TAG_NAME_CONFLICT`. |
| `PATCH /tags/{id}` | Ao menos um entre `name`, `color`, `archived` (booleano). Campo ausente conserva valor. | 200 com `Tag`. Repetir o estado conserva a data de arquivamento. Colisão de nome retorna o mesmo 409 da criação. |
| `DELETE /tags/{id}` | ID da tag confirmada | 204, exclui catálogo e vínculos. Leituras futuras pelo ID removido retornam 404. |
| `PUT /transactions/{id}/tags` | Objeto com `tagIds`, lista completa obrigatória de UUIDs. Lista vazia limpa, repetição de ID tem semântica de conjunto. | 200 com `Transaction` e a coleção atual. Validar todos os IDs antes de gravar. Uma tag arquivada pode ser mantida ou retirada; tentar adicioná-la retorna 409 `TAG_ARCHIVED`. |

`Tag` contém `id`, `name`, `color`, `createdAt` e `archivedAt` (data/hora ou null). O esquema `Transaction` inclui `tags` como array obrigatório, vazio quando aplicável. Cada chip recebe pelo menos `id`, `name`, `color` e o estado de arquivamento. Carregar os dados da página em conjunto. A versão do HMAC e o ciphertext são internos.

Exemplo de substituição do conjunto

```json
{"tagIds":["85bbe0d8-63f8-44d7-90ae-4ca32ebb0231","abeb297e-1a07-4b35-9fcf-f7cc92e795df"]}
```

## Consultas

| Operação | Efeito do parâmetro opcional `tagId` |
| --- | --- |
| `GET /transactions` | Uma tag por consulta, combinada por interseção com os filtros vigentes. Contagem, busca, paginação e cursor consideram o filtro. Ausente conserva a consulta atual. |
| `GET /transactions/summary` | Mesma identidade de origem e filtros da lista. Preservar `income`, `expenses`, `result`, `excluded`, `otherCurrencies`, `coverage`, `months` com 12 posições e o cabeçalho `Spending-Revision`. A série remove apenas a restrição de início do período conforme F08. |
| `GET /reports/entries` | Filtrar a visão normal e `view=CONTRIBUTIONS` pela mesma origem antes de paginar. Usar revisão da F08 para composição equivalente, preservar `expectedRevision`/cursor e vincular o cursor de contribuições ao titular, filtros e `tagId`. Revisão obsoleta conserva 409 `SPENDING_VIEW_CHANGED`. |

Parcelas consultam a associação da compra. Um reembolso selecionado usa as regras de abatimento da projeção. Uma linha sintética sem transação de origem fica fora do recorte por tag. Preservar exclusões da F15. Tag arquivada própria é válida como filtro. Tag inexistente ou de outro titular produz 404 indistinguível nas três operações. Uma tag própria válida sem resultados retorna 200 vazio e o resumo correspondente.

## Lotes

Reusar `POST /transactions/category-batches/preview`, `GET /transactions/category-batches/{id}`, `GET /transactions/category-batches/{id}/items` e os POSTs `/{id}/apply` e `/{id}/undo` sob o mesmo prefixo.

- `CategoryBatchPreviewRequest.mode` aceita `ADD_TAG` e `REMOVE_TAG`. Nesses modos, exigir `targetTagId` e `selectionMode` (`SELECTION` ou `ALL_FILTER`). Para seleção explícita, exigir `transactionIds` não vazio. Para todos os resultados, aceitar filtros da lista, incluindo `tagId`, `toConfirm`, `excludedFromAnalysis` e exceções `excludedTransactionIds`. Os modos preexistentes de todos os resultados também respeitam `tagId` quando presente.
- `targetTagId` identifica a associação a alterar. `tagId` filtra candidatos. Em ambos os modos de tag, categoria/regra de destino e `targetExcludedFromAnalysis` ficam ausentes. A UI apresenta “já tem a tag” ou “já está sem a tag” conforme o modo.
- A resposta `CategoryBatch` traz modo, `targetTagId`, `affectedFields: ["tags"]`, contagens, prazos e resultados. Para modos de tag, amostra e itens paginados expõem `previousTagPresent`. Preservar os cinco modos preexistentes e seus payloads.
- Aplicar apenas o delta do vínculo-alvo, usando o conjunto congelado na prévia. Manter tratamento de retry parcial, duplicação e expiração da API atual. Tag excluída após a prévia torna a aplicação obsoleta (409 `BATCH_STALE`). O undo informa itens pulados cujo estado não pode ser restaurado. Nunca recriar uma tag removida.

Exemplo de prévia para marcar todos os lançamentos de “café” com outra tag

```json
{
  "mode":"ADD_TAG",
  "selectionMode":"ALL_FILTER",
  "tagId":"85bbe0d8-63f8-44d7-90ae-4ca32ebb0231",
  "targetTagId":"abeb297e-1a07-4b35-9fcf-f7cc92e795df"
}
```

Representar entradas inválidas conforme o ProblemDetail de validação vigente. Validar ownership do lote, seleção explícita, transação e tags com o mesmo 404 para recurso alheio/inexistente. A consulta e o erro não expõem o nome do titular nem conteúdo financeiro de outro usuário.
