# Contrato — página de transações, detalhe e proveniência

**Feature**: `006-transactions-search-categorization`
**Contrato base**: `specs/001-finance/contracts/openapi.yaml`
**Guardrails**: G5, G6, G7, G8, G9

## 1. `GET /api/v1/transactions/{id}`

Nova leitura autorizada, reutilizando `TransactionQueryService.get`.

```http
GET /api/v1/transactions/{id}
```

Resposta `200`: `Transaction` com os campos existentes + proveniência:

| Campo | Tipo | Semântica |
| --- | --- | --- |
| `categorySource` | `PROVIDER` \| `DEFAULT_TAXONOMY` \| `USER_RULE` \| `USER_OVERRIDE` \| `null` | `null` = legado não registrado |
| `categoryRuleId` | uuid? | Regra aplicada |
| `categoryRuleName` | string? | Nome decifrado da regra |
| `categoryRuleVersion` | integer? | Versão aplicada |
| `providerCategory` | string? | Categoria bruta do provedor, decifrada |
| `descriptionSource` | string? | Descrição original, quando diferente da efetiva |
| `amountSource` | string? | Valor original do provedor, decifrado e assinado |
| `sourceCurrency` | string? | Moeda original quando difere da efetiva |
| `externalIdMasked` | string? | ID externo mascarado; somente os últimos 4 caracteres |
| `suggestedCategoryId` | uuid? | Categoria que a regra local venceria; não aplicada |
| `suggestedCategoryName` | string? | Nome da categoria sugerida |
| `suggestionReason` | string? | Motivo/condição da sugestão |
| `suggestionRuleId` | uuid? | Regra que originou a sugestão |
| `suggestionRuleVersion` | integer? | Versão da regra no momento da sugestão |

`suggested*` é somente leitura, não altera a transação e fica `null` quando não há sugestão.
`externalIdMasked` nunca contém o ID integral. O frontend não recebe tokens HMAC nem IDs de índice.

Erros: `401`, `404` (inclusive recurso de outro usuário), `422` para ID inválido.

## 2. `PATCH /api/v1/transactions/{id}`

Mantém a correção existente e adiciona:

```json
{
  "categoryId": "uuid-ou-ausente",
  "clearCategory": true
}
```

- `categoryId` presente: categoria ativa do próprio usuário; grava `USER_OVERRIDE`.
- `clearCategory=true`: `category_id=null`, `category_source=USER_OVERRIDE`,
  `edited_fields` contém `category`; não pode ser combinado com `categoryId`.
- O restante do payload (descrição, data, valor, observações, vínculo) permanece como hoje.
- Categoria incompatível com transferência/pagamento → `422 CATEGORY_NATURE_CONFLICT`.
- Categoria inativa/inexistente → `422 CATEGORY_INACTIVE`/`404`.
- O retorno é o `Transaction` atualizado com proveniência.
- A correção é idempotente com `Idempotency-Key` e grava histórico com `origin=USER_OVERRIDE`.

## 3. `GET /api/v1/transactions/{id}/category-history`

Histórico sanitizado de mudanças de categoria, do mais recente para o mais antigo:

```json
{
  "items": [
    {
      "id": "uuid",
      "changedAt": "2026-11-24T12:00:00Z",
      "origin": "BATCH",
      "previousCategoryId": "uuid-1",
      "previousCategoryName": "Outros",
      "newCategoryId": "uuid-2",
      "newCategoryName": "Alimentação",
      "ruleId": null,
      "ruleName": null,
      "batchId": "uuid-batch"
    }
  ],
  "hasMore": false,
  "nextCursor": null
}
```

- Escopado por usuário; 404 para transação alheia.
- Nunca expõe descrição, valor, token ou payload do provedor.
- `newCategoryId=null` representa “sem categoria”.
- Usado para reverter uma correção de categoria; a reversão grava nova entrada e não apaga o
  histórico anterior.
- Reversão: `PATCH /transactions/{id}` com `categoryId` da entrada anterior ou `clearCategory=true`;
  grava nova correção `origin=USER_OVERRIDE`, preserva a entrada anterior e é idempotente por
  `Idempotency-Key`.

## 4. Hierarquia da lista

Cada linha prioriza:

1. descrição/estabelecimento;
2. categoria + ícone;
3. data;
4. conta/cartão;
5. valor com sinal.

No detalhe (drawer), exibir:

- origem (`MANUAL`/`IMPORTED`);
- status técnico (`PENDING`, `POSTED`, `SOURCE_REMOVED`, `RECONCILED`);
- descrição original do provedor;
- descrição efetiva/override;
- valor original e valor efetivo;
- moeda de origem e moeda/valor efetivos;
- identificação externa mascarada (somente os últimos 4 caracteres; nunca o ID integral);
- estado de reconciliação;
- categoria efetiva, origem da classificação, regra/prioridade/condição e motivo;
- categoria sugerida e motivo, quando aplicável; a sugestão é somente leitura e não é aplicada
  automaticamente;
- ações “Alterar categoria”, “Corrigir transação”, “Aplicar a semelhantes”, “Criar regra” (quando
  aplicável) e “Abrir fatura”.

Não exibir selo “Importada” em toda linha. A origem/status técnico ficam no detalhe, salvo quando
exigirem ação (ex.: `PENDING`/`SOURCE_REMOVED`).

## 5. Busca e filtros na URL

`TransactionFilterState` ganha:

| Parâmetro | Valores | Semântica |
| --- | --- | --- |
| `q` | string | Termo global; ausente = lista normal |
| `prefix` | boolean | Default `true`; só relevante com `q` |
| `uncategorized` | boolean | `true` = somente sem categoria; exclusivo de `categoryId` |
| `currency` | ISO-4217 | Moeda efetiva; não converte |

`from`, `to`, `accountId`, `categoryId`, `type`, `status`, `origin`, `minAmount`, `maxAmount`
permanecem. `q`/filtros são serializados na URL; back/forward/reload/cópia restauram o estado.

Regras de UI:

- busca é o campo principal; debounce de 300 ms; `replace: true` ao digitar para não criar uma
  entrada por tecla; filtros usam `replace: false`;
- chips removíveis para todo filtro ativo;
- filtros comuns (período, conta, categoria, tipo) visíveis; faixa/origem/status/moeda/“sem
  categoria” no drawer avançado;
- estados: carregando, erro, vazio por termo, histórico vazio, índice parcial, índice indisponível;
- resultado parcial mostra contagem indexada/total; nunca “busca local”;
- seleção múltipla preserva IDs entre páginas carregadas; “selecionar todos os N resultados” usa o
  filtro atual e abre preview;
- teclado, foco previsível, labels acessíveis e alvos de 44 px.

## 6. Chaves de consulta e invalidação

```text
queryKeys.transactions                       ['transactions']
queryKeys.transactionFilters(filters)        ['transactions', filters]
queryKeys.transactionDetail(id)              ['transactions', 'detail', id]
queryKeys.transactionCategoryHistory(id)     ['transactions', id, 'category-history']
queryKeys.categorizationRules                ['categorization-rules']
queryKeys.categorizationRule(id)             ['categorization-rule', id]
queryKeys.categorizationBatch(id)            ['categorization-batch', id]
queryKeys.categorizationBatchItems(id)       ['categorization-batch', id, 'items']
```

`invalidateTransactionViews` invalida o prefixo `transactions`, detalhe, histórico, lotes,
`accounts`, `cards`, `invoices`, `internalMatches` e dashboard. Mutações de regra invalidam
`transactions`, `categories` e dashboard. Nenhum total é recalculado no cliente.

## 7. Testes obrigatórios

- `GET /{id}` de outro usuário → 404; busca não revela existência.
- PATCH category grava `USER_OVERRIDE` e preserva `providerCategory`.
- clearCategory deixa “sem categoria” e sobrevive à reimportação.
- detalhe mostra origem/regra/versão/categoria do provedor.
- detalhe mostra valor/moeda original e efetivos; `externalIdMasked` expõe no máximo 4 caracteres e o ID integral nunca aparece.
- sugestão (`suggested*`) é exibida sem aplicar, com motivo/regra, ou fica oculta quando `null`.
- reversão via PATCH com categoria anterior/clear preserva o histórico anterior e não duplica com a mesma `Idempotency-Key`.
- correção de categoria reflete em dashboard/relatório e mantém total↔drill-down.
- lista prioriza os cinco campos e não exibe “Importada” em toda linha.
- URL de busca/filtros restaura estado e cursor.
- estados vazio/parcial/erro/indisponível são explícitos e acessíveis.
- `CategoryQuickEdit` e detalhe funcionam por teclado/leitor de tela.
