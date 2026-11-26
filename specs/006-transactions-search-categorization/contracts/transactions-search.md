# Contrato — busca global de transações

**Feature**: `006-transactions-search-categorization`
**Contrato base**: `specs/001-finance/contracts/openapi.yaml` (`GET /api/v1/transactions`)
**Tipo de mudança**: aditiva, mesma rota e mesmos filtros existentes
**Guardrails**: G5 (isolamento), G6 (dados), G7 (OpenAPI), G8 (reuso), G9 (snapshot)

## Requisição

```http
GET /api/v1/transactions
  ?q=<termos>&prefix=true|false
  &cursor=<cursor>&limit=50
  &from=YYYY-MM-DD&to=YYYY-MM-DD
  &accountId=<uuid>&categoryId=<uuid>&uncategorized=true|false
  &type=DEBIT|CREDIT|TRANSFER|REFUND|CHARGEBACK|ADJUSTMENT
  &status=PENDING|POSTED|SOURCE_REMOVED|RECONCILED
  &origin=MANUAL|IMPORTED
  &currency=BRL|USD|...
  &minAmount=<decimal>&maxAmount=<decimal>
```

- `q` é opcional. Ausente/vazio preserva a lista atual; `total` e `coverage` ficam `null`.
- `q` máximo: 200 caracteres, 5 termos, 2–64 caracteres por termo.
- Termos são separados por espaço e combinados com **AND**.
- `prefix` default `true`: um termo de 3–20 caracteres também encontra tokens que começam por ele.
  Termos de 2 caracteres usam correspondência exata. A API não promete substring no meio da palavra.
- `categoryId` e `uncategorized` são mutuamente exclusivos. `uncategorized=true` filtra
  `category_id is null`.
- `currency` é ISO-4217; não converte nem soma moedas.
- `minAmount`/`maxAmount` usam o valor efetivo absoluto, como hoje; o backend decifra e varre.
- `cursor` preserva a ordenação `posted_on DESC, id DESC`.
- `limit` mantém o limite atual (1–100).

## Semântica de texto

1. Normalização NFKC, minúsculas, sem acentos/diacríticos, pontuação e separadores convertidos em
   espaço; espaços colapsados.
2. Cada termo é um token normalizado. A busca cobre:
   - descrição efetiva (`description_effective`);
   - descrição original do provedor (`description_source`), quando diferente e disponível;
   - merchant derivado da descrição (sem campo novo em texto puro).
3. A busca **não** inclui nome de conta ou categoria; esses campos são filtros estruturados.
   Renomear conta/categoria não exige reindexação.
4. Acentos/caixa não diferenciam resultados; `q=alimentacao` encontra “Alimentação”.
5. Múltiplos termos exigem todos presentes, em qualquer ordem, não necessariamente na mesma frase.
6. Correspondência por prefixo é suportada para termos de 3–20 caracteres; acima de 20, apenas token
   completo.

## Resposta

`TransactionPage` existente + campos aditivos:

```json
{
  "items": [
    {
      "id": "00000000-0000-0000-0000-000000000001",
      "accountId": "00000000-0000-0000-0000-000000000002",
      "categoryId": "00000000-0000-0000-0000-000000000003",
      "categoryName": "Alimentação",
      "categorySource": "PROVIDER",
      "categoryRuleId": null,
      "categoryRuleName": null,
      "categoryRuleVersion": null,
      "providerCategory": "Food and drink",
      "source": "IMPORTED",
      "type": "DEBIT",
      "status": "POSTED",
      "postedOn": "2026-10-15",
      "amount": "-42.90",
      "currency": "BRL",
      "description": "Padaria Central",
      "editedFields": [],
      "reconciliationState": "NONE",
      "descriptionSource": "PADARIA CENTRAL LTDA"
    }
  ],
  "nextCursor": "MjAyNi0xMC0xNXwwMDAwMDAwMC0wMDAwLTAwMDAtMDAwMC0wMDAwMDAwMDAwMDE=",
  "hasMore": true,
  "total": 137,
  "coverage": {
    "status": "FULL",
    "indexedCount": 1840,
    "totalCount": 1840
  }
}
```

### `coverage.status`

| Valor | Significado | UI |
| --- | --- | --- |
| `FULL` | Backfill concluído na versão ativa, contagem final conferida; usuário sem transações = `FULL` com `0/0` | “Busca em todo o histórico” |
| `PARTIAL` | Índice em construção/incompleto ou `processed_count < total_count` | “Busca parcial (indexedCount de totalCount)” |
| `REBUILDING` | Nova versão de chave em reindexação | “Índice em reconstrução” |
| `UNKNOWN` | Usuário com transações e sem estado conhecido | Explicação; não afirmar cobertura total |
| `UNAVAILABLE` | Índice indisponível/falhou | Erro acionável; não mostrar vazio enganoso |

`coverage` é calculado por usuário e nunca revela dados de outro titular. `indexedCount`/`totalCount`
contam transações, não tokens HMAC, e não são valores financeiros. O `totalCount` é recalculado a cada
lote; novas transações durante o backfill mantêm `PARTIAL` até a verificação final.

## Erros

| Código HTTP | Código estável | Quando |
| --- | --- | --- |
| 422 | `SEARCH_TERM_TOO_SHORT` | Termo com 1 caractere |
| 422 | `SEARCH_TERM_TOO_LONG` | Termo > 64 caracteres |
| 422 | `SEARCH_TOO_MANY_TERMS` | Mais de 5 termos |
| 422 | `SEARCH_TOO_BROAD` | `q` > 200 ou varredura de valor acima do teto |
| 422 | `SEARCH_INVALID_FILTER` | `uncategorized` + `categoryId`, moeda inválida etc. |
| 429 | `SEARCH_RATE_LIMITED` | Limite por usuário excedido; inclui `Retry-After` |
| 503 | `SEARCH_INDEX_UNAVAILABLE` | Índice falhou e não há tokens utilizáveis |
| 504 | `SEARCH_TIMEOUT` | Consulta excedeu `query-timeout`; nenhuma varredura ilimitada |

A validação de `q` segue esta ordem: comprimento por termo (`SEARCH_TERM_TOO_LONG`), quantidade de
termos (`SEARCH_TOO_MANY_TERMS`) e total de `q` (`SEARCH_TOO_BROAD`).

Erros usam `ProblemDetail`, sem termo, descrição, valor, token ou stack.

## Invariantes

- `user_id` vem exclusivamente de `AuthenticatedUser`; nenhum parâmetro escolhe o titular.
- Nenhum texto/valor é persistido em claro para busca; o contrato não expõe HMAC, `key_version` ou
  tokens.
- `PENDING`/`SOURCE_REMOVED` podem ser retornados com estado explícito, mas não entram em totais.
- Busca não altera valores, sinais, status, vínculos, faturas ou reconciliação.
- Tokens são removidos por cascade na exclusão de transação/conta/conexão; a F04 não introduz
  retenção própria de transações.
- A ordenação e o cursor são estáveis entre páginas e recarregamentos.
- A contagem reflete os filtros e a cobertura; resultado parcial é rotulado.
- O backend é a autoridade de contagem/cobertura; o cliente não recalcula nem filtra localmente.

## Desempenho e limites

- Alvo: 95% das buscas com até 3 termos em até 1 s para 10.000 transações.
- Até 50.000 transações por usuário; 5 termos; 64 caracteres por termo; 20 de prefixo.
- Varredura de faixa de valor limitada a 20.000 candidatos; acima disso, `SEARCH_TOO_BROAD`.
- Rate limit inicial: 30 consultas/minuto/usuário, janela fixa de 60 s, em memória por instância;
  a instalação self-hosted é single-instance. Resposta `429` inclui `Retry-After`.
- Consultas usam `query-timeout=5s`; acima disso, `504 SEARCH_TIMEOUT`, sem varredura ilimitada.
- Cancelamento/pausa do backfill é operacional: `delta.search.backfill.enabled=false` ou shutdown
  gracioso param após o lote, preservam o checkpoint e deixam o estado `PAUSED`; a retomada ocorre ao
  reabilitar a flag ou reiniciar o scheduler. Não há endpoint HTTP de cancelamento.
- Nenhum N+1: categorias da página são carregadas em lote; contagem/página usam a projeção.

## Testes obrigatórios

- Resultado fora das páginas já carregadas.
- Acentos/caixa, múltiplos termos AND, prefixo e termos curtos/especiais.
- Filtros combinados, `sem categoria`, moeda, faixa de valor e paginação sem duplicata.
- Cobertura `FULL`/`PARTIAL`/`UNAVAILABLE` e UI sem promessa enganosa.
- Usuário A nunca vê resultado de B; tentativa de `user_id` em query é ignorada.
- `q` ausente preserva o comportamento atual (`total`/`coverage` nulos).
- Mudança de descrição reflete na busca; mudança de categoria reflete no filtro, sem reindexar.
