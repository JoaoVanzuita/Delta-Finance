# Contrato — categorização rápida, regras locais e lotes

**Feature**: `006-transactions-search-categorization`
**Contrato base**: `specs/001-finance/contracts/openapi.yaml` (novas operações)
**Guardrails**: G5, G6, G7, G8, G10

## 1. Precedência

```text
USER_OVERRIDE > USER_RULE > PROVIDER > DEFAULT_TAXONOMY
```

- `USER_OVERRIDE`: correção manual, criação manual com categoria ou clear category. Nunca é
  sobrescrito por importação, regra ou lote.
- `USER_RULE`: regra local ativa/versionada; pode vencer provedor/default.
- `PROVIDER`: categoria bruta informada pelo provedor.
- `DEFAULT_TAXONOMY`: categoria canônica do Delta quando o provedor não informa ou o tipo exige
  ajuste local.

`category_source` é `null` apenas para legado sem evidência; a UI mostra “Origem não registrada
(histórico)” e não inventa a origem.

## 2. Regras locais

### 2.1 `GET /api/v1/categorization-rules`

```http
GET /api/v1/categorization-rules?status=ACTIVE|ALL&limit=50&cursor=...
```

Resposta:

```json
{
  "items": [
    {
      "id": "uuid-rule",
      "name": "Padaria Central",
      "categoryId": "uuid-food",
      "categoryName": "Alimentação",
      "matcherKind": "MERCHANT",
      "matcherValue": "padaria central",
      "accountId": null,
      "accountName": null,
      "transactionType": null,
      "priority": 100,
      "definitionVersion": 1,
      "active": true,
      "createdAt": "2026-11-24T12:00:00Z",
      "updatedAt": "2026-11-24T12:00:00Z"
    }
  ],
  "nextCursor": null,
  "hasMore": false
}
```

- `matcherValue`/`name` são decifrados apenas para o titular; nunca vão para logs/telemetria.
- Regras excluídas logicamente não aparecem em `ACTIVE`; `ALL` pode incluir inativas para auditoria.

### 2.2 `POST /api/v1/categorization-rules`

```json
{
  "name": "Padaria Central",
  "categoryId": "uuid-food",
  "matcherKind": "MERCHANT",
  "matcherValue": "padaria central",
  "accountId": null,
  "transactionType": null,
  "priority": 100,
  "active": true
}
```

Regras:

- `name` 1–120; `matcherValue` 1–120; sem regex.
- `matcherKind=MERCHANT|TOKEN|PHRASE`; `MERCHANT` compara a frase derivada como tokens
  contíguos; `PHRASE` exige frase normalizada contígua; `TOKEN` exige token exato.
- Pelo menos uma condição: matcher, `accountId` ou `transactionType`.
- `priority` 0–1000.
- Categoria ativa do usuário e compatível com a natureza das transações elegíveis.
- `accountId`/`transactionType` opcionais; se presentes, devem pertencer ao usuário/enum válido.
- `201` retorna `CategorizationRule`; erros: `RULE_NO_CONDITION`, `RULE_INVALID_MATCHER`,
  `RULE_CATEGORY_INACTIVE`, `CATEGORY_NATURE_CONFLICT`, `404`, `422`.

### 2.3 `PATCH /api/v1/categorization-rules/{id}`

Permite nome, prioridade, ativo e condições. Edição semântica de matcher/categoria/conta/tipo
incrementa `definitionVersion`; transações já classificadas mantêm a versão antiga e o detalhe avisa
“regra alterada após a classificação”. Não reaplica retroativamente.

### 2.4 `DELETE /api/v1/categorization-rules/{id}`

Exclusão lógica (`deleted_at`, `active=false`). A classificação existente permanece explicável; a
regra deixa de ser aplicada. `204`.

### 2.5 `POST /api/v1/categorization-rules/{id}/preview`

Dry-run que gera um `categorization_batch` com `mode=RULE`, sem alterar transações.

```json
{
  "limit": 50
}
```

Resposta:

```json
{
  "batchId": "uuid-batch",
  "mode": "RULE",
  "categoryId": "uuid-food",
  "candidateCount": 37,
  "affectedCount": 31,
  "protectedCount": 6,
  "currencies": [{ "currency": "BRL", "count": 37 }],
  "statuses": [{ "status": "POSTED", "count": 35 }, { "status": "PENDING", "count": 2 }],
  "conflicts": [
    { "transactionId": "uuid", "reason": "REGRA_MAIS_ESPECIFICA", "winningRuleId": "uuid-other" }
  ],
  "sample": [
    {
      "transactionId": "uuid-tx",
      "postedOn": "2026-10-15",
      "description": "Padaria Central",
      "accountId": "uuid-account",
      "categoryId": "uuid-other",
      "categorySource": "PROVIDER",
      "amount": "-42.90",
      "currency": "BRL",
      "status": "POSTED",
      "protected": false
    }
  ],
  "expiresAt": "2026-11-24T12:30:00Z"
}
```

- Até 10.000 candidatos; acima → `422 BATCH_TOO_LARGE`.
- `protectedCount` conta `USER_OVERRIDE` (por padrão) e outras condições de proteção.
- O preview inclui `PENDING`/`POSTED`/`RECONCILED`; `SOURCE_REMOVED` é excluído de aplicação.
- O conjunto é persistido; aplicar usa o `batchId`, não o payload do cliente.

### 2.6 `POST /api/v1/categorization-rules/{id}/revert`

Reverte transações que ainda estão em `USER_RULE` daquela regra/versão, sem tocar overrides
posteriores. Retorna contagens e IDs internos; publica eventos financeiros e grava auditoria
`RULE_REVERT`.

```json
{
  "revertedCount": 28,
  "skippedCount": 3,
  "failedCount": 0
}
```

## 3. Lotes de categoria

### 3.1 `POST /api/v1/transactions/category-batches/preview`

```json
{
  "mode": "SIMILAR",
  "referenceTransactionId": "uuid-ref",
  "categoryId": "uuid-food",
  "transactionIds": null,
  "ruleId": null,
  "filters": null
}
```

Modos:

| Modo | Entrada | Conjunto |
| --- | --- | --- |
| `SIMILAR` | `referenceTransactionId` | frase normalizada de merchant contígua (ou descrição efetiva, se merchant ausente) + mesma conta + tipo/direção; tokens HMAC apenas como pré-filtro, com confirmação da frase após decifrar |
| `SELECTION` | `transactionIds[]` | seleção explícita; máx. 10.000; valida titular |
| `ALL_FILTER` | `filters` (mesmos parâmetros da busca) | até 10.000; acima → `BATCH_TOO_LARGE` |
| `RULE` | `ruleId` | regra aplicada ao histórico elegível |

Resposta: mesmo formato de `RulePreview` com `batchId`, contagens, moedas, status, conflitos,
amostra e `expiresAt`. Preview não altera transações.

Regras de proteção:

- `USER_OVERRIDE` é excluído por padrão e aparece em `protectedCount`.
- Inclusão explícita de override exige `includeProtected=true` e listagem individual na prévia; o
  lote nunca inclui protegidos silenciosamente.
- Categoria incompatível com transferência/pagamento → `CATEGORY_NATURE_CONFLICT`.
- Categoria inativa → `CATEGORY_INACTIVE`.
- Moedas são agrupadas; nenhum total é somado entre moedas.

### 3.2 `GET /api/v1/transactions/category-batches/{id}`

Retorna o resumo do lote (`status`, contagens, categoria, modo, expiração, regra). Escopado por
usuário; 404 para lote alheio.

### 3.3 `GET /api/v1/transactions/category-batches/{id}/items`

Lista paginada do conjunto exibido, com `result`, `previousCategory`, `appliedCategory`,
`errorCode`, `protected`. Usada para a “lista completa” do preview e para o resultado pós-apply/undo.

### 3.4 `POST /api/v1/transactions/category-batches/{id}/apply`

Sem corpo (ou `{}`), com `Idempotency-Key`.

- Valida `status=PREVIEW`, `expiresAt`, categoria ativa, e `expected_version` de todos os itens.
- Divergência → `409 BATCH_STALE`, nenhuma transação alterada; novo preview é necessário.
- Aplica por registro; grava `transaction_correction` com `origin=BATCH`, categoria anterior/nova,
  `category_source_before/after`, `categorization_batch_id`; publica evento financeiro por item.
- Retorna `status=APPLIED|PARTIAL`, `appliedCount`, `failedCount`, `items` com resultado por
  transação. Nunca retorna sucesso integral se houve falha.
- Repetir a mesma chave retorna o mesmo resultado; não duplica correções.
- `409 BATCH_ALREADY_APPLIED` para apply repetido sem a mesma chave de idempotência.

### 3.5 `POST /api/v1/transactions/category-batches/{id}/undo`

Sem corpo, com `Idempotency-Key`.

- Permitido até `undoExpiresAt` (24 h após apply); depois → `409 BATCH_UNDO_EXPIRED`.
- Reverte somente itens cujo valor/versão atual ainda é o aplicado e cuja origem não foi alterada
  por override/regra posterior; os demais viram `UNDO_SKIPPED` com motivo.
- Grava `transaction_correction` com `origin=BATCH_UNDO`; publica eventos; retorna
  `REVERTED|PARTIAL_REVERTED` e contagens.
- Override manual posterior prevalece; undo não o desfaz.

### 3.6 Idempotência de escrita

- `POST`, `PATCH` e `DELETE` de `/categorization-rules`, `POST /{id}/preview` e
  `POST /{id}/revert` aceitam `Idempotency-Key`; a mesma chave retorna o mesmo resultado e não
  duplica regra, preview ou correção.
- `POST /category-batches/preview|apply|undo` seguem a mesma regra; o `batchId` é estável e apply/undo
  repetidos com a mesma chave retornam o resultado original.
- A implementação reutiliza o `IdempotencyFilter` existente; não criar um segundo mecanismo.

## 4. Estado do lote

```text
PREVIEW → APPLIED | PARTIAL | STALE | EXPIRED
APPLIED | PARTIAL → REVERTED | PARTIAL_REVERTED
```

- `STALE`: versão de um ou mais itens mudou; nenhuma alteração.
- `EXPIRED`: preview passou de 30 min; aplicar exige novo preview.
- `PARTIAL`: alguns itens falharam/foram ignorados; o resultado por item é obrigatório.
- `REVERTED`/`PARTIAL_REVERTED`: undo concluído; lote não aceita novo apply.

## 5. Invariantes

- Todo lote/regra é escopado por `user_id` da sessão; IDs do payload são validados e não podem
  cruzar titulares.
- Lote/regra altera somente categoria/origem; nunca valor, descrição, data, status, moeda, vínculo,
  fatura ou reconciliação.
- `USER_OVERRIDE` prevalece sobre regra/lote automático; inclusão exige ação explícita.
- Transferência interna confirmada e pagamento de fatura não podem virar receita/despesa por
  categoria; `CategoryNatureGuard` bloqueia.
- Categoria “sem categoria” é um estado válido; clear category é `USER_OVERRIDE` com `null`.
- Toda alteração gera auditoria sanitizada e evento financeiro; nenhum total é recalculado no
  cliente.
- Reprocessar a mesma regra/lote é idempotente e não duplica histórico/tokens.

## 6. Erros

| Código | HTTP | Quando |
| --- | --- | --- |
| `BATCH_TOO_LARGE` | 422 | > 10.000 candidatos |
| `BATCH_EXPIRED` | 409 | Preview > 30 min |
| `BATCH_STALE` | 409 | Versão/conjunto divergente |
| `BATCH_ALREADY_APPLIED` | 409 | Apply repetido sem idempotência |
| `BATCH_UNDO_EXPIRED` | 409 | Undo > 24 h |
| `BATCH_UNDO_CONFLICT` | 409 | Item já alterado por override/regra posterior |
| `CATEGORY_NATURE_CONFLICT` | 422 | Categoria incompatível com transferência/pagamento |
| `CATEGORY_INACTIVE` | 422 | Categoria inativa |
| `RULE_NO_CONDITION` | 422 | Regra sem matcher/conta/tipo |
| `RULE_INVALID_MATCHER` | 422 | Matcher inválido/vazio |
| `RULE_CATEGORY_INACTIVE` | 422 | Categoria da regra inativa |
| `RULE_TOO_MANY` | 422 | Limite de 200 regras ativas |

Todos usam `ProblemDetail` com código estável e sem conteúdo financeiro.

## 7. Testes obrigatórios

- Preview de semelhantes mostra quantidade/amostra e cancelar não altera nada.
- Seleção manual não alcança fora do filtro/seleção; “todos os N” usa o conjunto do filtro.
- Override manual é protegido; inclusão exige ação explícita.
- Apply detecta versão divergente (`BATCH_STALE`) e não altera parcialmente o conjunto exibido.
- Apply por registro reporta sucesso/ignorado/falha; idempotência não duplica.
- Undo dentro de 24 h restaura; após override posterior, não desfaz o override.
- Regra: prioridade/especificidade/antiguidade determinísticas; dry-run; desativar/reverter; versão.
- Categoria incompatível com transferência/pagamento é recusada em regra, lote e correção.
- Usuário A não vê/edita regra, lote ou histórico de B.
- Repetir a mesma `Idempotency-Key` em regra/preview/apply/undo não duplica e retorna o mesmo resultado.
- OpenAPI/schema e testes de componente/E2E/axe.
