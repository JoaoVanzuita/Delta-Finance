# Data Model: Transações, busca global e categorização rápida

**Feature**: `006-transactions-search-categorization`
**Date**: 2026-11-24
**Baseline**: snapshot de 2026-11-22 (`a6eef76`), migrations correntes até `V021`

Este documento descreve o modelo de persistência e as projeções da F04. Nenhum campo de descrição,
merchant, valor ou termo é persistido em texto puro. Valores monetários continuam em `BigDecimal`/
`Money` no backend e strings decimais no contrato.

## 1. Visão geral

```text
transaction 1 ─── * transaction_search_token
transaction 1 ─── * transaction_search_index_state (1 por usuário)
transaction 1 ─── * transaction_correction
transaction * ─── 1 categorization_rule (category_rule_id)
categorization_rule 1 ─── * categorization_batch (rule_id, opcional)
categorization_batch 1 ─── * categorization_batch_item
categorization_batch_item * ─── 1 transaction
```

Todas as tabelas novas são aditivas e escopadas por `user_id`. A FK composta
`(user_id, transaction_id)` usa a unicidade existente `transaction_user_id_uk (user_id, id)`.

## 2. Extensões em `transaction`

| Campo | Tipo | Nulo | Regra |
| --- | --- | --- | --- |
| `category_source` | varchar(24) | sim | `PROVIDER`, `DEFAULT_TAXONOMY`, `USER_RULE`, `USER_OVERRIDE`; `null` = legado não registrado |
| `category_rule_id` | uuid | sim | Regra que definiu a categoria; FK composta com `user_id` |
| `category_rule_version` | integer | sim | `definition_version` da regra no momento da aplicação |
| `provider_category_enc` | bytea | sim | Categoria bruta do provedor, AES-256-GCM; contexto `(user_id, transaction, provider_category, transaction_id)` |

Constraints e índices:

- `category_source` check nos quatro valores ou `null`;
- FK `(user_id, category_rule_id)` → `categorization_rule(user_id, id) ON DELETE SET NULL`;
- índice `(user_id, category_source)` para auditoria/filtros internos; não é usado para busca textual;
- `category_rule_version` positivo quando presente;
- `provider_category_enc` entra no `KeyRotationJob` como campo cifrado.

### 2.1 Transições de proveniência

| Situação | `category_source` | `category_rule_id` | `category_rule_version` | `category_id` |
| --- | --- | --- | --- | --- |
| Importação com categoria do provedor | `PROVIDER` | null | null | resolvida |
| Importação sem categoria do provedor | `DEFAULT_TAXONOMY` | null | null | taxonomia padrão |
| Regra local vence | `USER_RULE` | regra | versão | categoria da regra |
| Correção manual | `USER_OVERRIDE` | null | null | escolhida |
| Correção para “sem categoria” | `USER_OVERRIDE` | null | null | null |
| Criação manual com categoria | `USER_OVERRIDE` | null | null | escolhida |
| Reembolso herda categoria | copia do original | copia | copia | copia |
| Backfill de taxonomia | `DEFAULT_TAXONOMY` | null | null | categoria canônica |
| Desativação com reassociação | `USER_OVERRIDE` | null | null | destino; `edited_fields` contém `category`; `provider_category_enc` preservado |
| Desativação sem destino | `USER_OVERRIDE` | null | null | null; `edited_fields` contém `category`; `provider_category_enc` preservado |
| Legado manual/editado | `USER_OVERRIDE` | null | null | atual |
| Legado importado não editado | `null` | null | null | atual |

A precedência é `USER_OVERRIDE > USER_RULE > PROVIDER > DEFAULT_TAXONOMY`. A importação não
sobrescreve `USER_OVERRIDE`/`USER_RULE`; regras não são reaplicadas silenciosamente a transações
existentes.

### 2.2 Backfill de legado

A migration V023:

```sql
update transaction
   set category_source = 'USER_OVERRIDE'
 where category_id is not null
   and (source = 'MANUAL' or 'category' = any(edited_fields));
```

Nenhum `PROVIDER`/`DEFAULT_TAXONOMY` é inferido para legado, porque a categoria do provedor não foi
persistida antes da F04. A UI mostra “Origem não registrada (histórico)” para `null`. A partir da
F04, todo novo caminho grava uma das quatro origens.

## 3. `transaction_correction` (extensão)

Campos existentes preservados: `id`, `user_id`, `transaction_id`, `field_name`, `old_value_enc`,
`new_value_enc`, `changed_at`, timestamps e `version`.

Novos campos:

| Campo | Tipo | Nulo | Regra |
| --- | --- | --- | --- |
| `origin` | varchar(24) | sim | `USER_OVERRIDE`, `USER_RULE`, `BATCH`, `BATCH_UNDO`, `RULE_REVERT`, `SYSTEM_BACKFILL` |
| `old_category_id` | uuid | sim | Categoria anterior para correções de categoria |
| `new_category_id` | uuid | sim | Categoria nova; `null` representa “sem categoria” |
| `category_source_before` | varchar(24) | sim | Origem anterior |
| `category_source_after` | varchar(24) | sim | Origem nova |
| `category_rule_id` | uuid | sim | Regra associada |
| `categorization_batch_id` | uuid | sim | Lote associado |
| `reason_enc` | bytea | sim | Motivo opcional da correção de categoria, AES-GCM; nunca em texto puro |

`new_value_enc` passa a ser nullable para permitir “sem categoria” sem valor cifrado artificial. O
motivo é opcional, cifrado e exibido apenas no histórico da própria transação. Para
descrição/valor/data/observações, o comportamento atual permanece. O histórico de categoria é exposto
por `GET /transactions/{id}/category-history` com IDs, nomes de categoria, origem, regra/lote e data;
nunca expõe descrição/valor.

Reversão de uma correção: `PATCH /transactions/{id}` com `categoryId` da entrada anterior ou
`clearCategory=true`; grava nova correção `origin=USER_OVERRIDE`, com `old_category_id/new_category_id`
e `category_source_before/after`; não apaga a entrada anterior. Repetir com a mesma
`Idempotency-Key` retorna o mesmo resultado.

## 4. `categorization_rule`

| Campo | Tipo | Nulo | Regra |
| --- | --- | --- | --- |
| `id` | uuid | não | PK |
| `user_id` | uuid | não | Dono; FK `app_user` |
| `name_enc` | bytea | não | Nome 1–120, AES-GCM; contexto `(user_id, categorization_rule, name, id)` |
| `matcher_kind` | varchar(16) | sim | `MERCHANT`, `TOKEN`, `PHRASE` |
| `matcher_value_enc` | bytea | sim | Condição cifrada; contexto `(user_id, categorization_rule, matcher_value, id)` |
| `category_id` | uuid | não | Destino |
| `account_id` | uuid | sim | Condição de conta |
| `transaction_type` | varchar(16) | sim | `DEBIT`, `CREDIT`, `TRANSFER`, `REFUND`, `CHARGEBACK`, `ADJUSTMENT` |
| `priority` | integer | não | 0–1000, maior vence |
| `definition_version` | integer | não | 1 na criação; incrementa em edição semântica |
| `active` | boolean | não | Ativa/inativa |
| `deleted_at` | timestamptz | sim | Exclusão lógica |
| `created_at`, `updated_at` | timestamptz | não | Auditoria |
| `version` | bigint | não | Optimistic lock |

Constraints:

- `unique (user_id, id)` para FK composta;
- FK `(user_id, category_id)` → `category(user_id, id) ON DELETE RESTRICT`;
- FK `(user_id, account_id)` → `financial_account(user_id, id) ON DELETE CASCADE`;
- FK `user_id` → `app_user(id) ON DELETE CASCADE`;
- check de `matcher_kind`, `transaction_type`, `priority` e `definition_version >= 1`;
- `deleted_at is null or active = false`;
- pelo menos uma condição: `matcher_kind is not null or account_id is not null or transaction_type is not null`.

Índices:

- `(user_id, active, deleted_at, priority desc, created_at asc)` para avaliação;
- `(user_id, category_id)` para integridade/relatórios;
- `(user_id, account_id)`.

Semântica:

| Matcher | Comparação |
| --- | --- |
| `TOKEN` | Token normalizado exato aparece na descrição efetiva |
| `PHRASE` | Frase normalizada contígua aparece na descrição efetiva |
| `MERCHANT` | Frase derivada de merchant (após prefixos genéricos) contém a condição como tokens contíguos |
| Conta | `transaction.account_id` igual |
| Tipo | `transaction.type` igual |
| Todas as condições | AND |
| Ordem de conflito | `priority DESC`, `specificity DESC`, `created_at ASC`, `id ASC` |

`specificity` é o número de condições preenchidas (matcher, conta, tipo). Edição semântica
(`name`/`priority` não contam; matcher/categoria/conta/tipo contam) incrementa
`definition_version`. Transações já classificadas guardam a versão aplicada; a UI avisa quando a
regra atual tem versão diferente.

`name_enc` e `matcher_value_enc` entram no `KeyRotationJob`. A matcher value nunca vai para logs,
telemetria ou exportação.

## 5. `categorization_batch`

| Campo | Tipo | Nulo | Regra |
| --- | --- | --- | --- |
| `id` | uuid | não | PK |
| `user_id` | uuid | não | Dono; FK `app_user` |
| `mode` | varchar(16) | não | `SIMILAR`, `SELECTION`, `ALL_FILTER`, `RULE` |
| `status` | varchar(16) | não | `PREVIEW`, `APPLIED`, `PARTIAL`, `STALE`, `EXPIRED`, `REVERTED`, `PARTIAL_REVERTED` |
| `category_id` | uuid | não | Categoria alvo |
| `rule_id` | uuid | sim | Regra quando `mode=RULE` |
| `rule_definition_version` | integer | sim | Versão da regra no preview; usada para stale detection e `USER_RULE` |
| `candidate_count` | integer | não | Candidatos avaliados |
| `affected_count` | integer | não | Não protegidos |
| `protected_count` | integer | não | Overrides preservados |
| `applied_count` | integer | não | Aplicados com sucesso |
| `failed_count` | integer | não | Falhas/ignorados |
| `created_at` | timestamptz | não | Criação do preview |
| `preview_expires_at` | timestamptz | não | +30 min |
| `applied_at` | timestamptz | sim | Aplicação |
| `undo_expires_at` | timestamptz | sim | +24 h após aplicar |
| `reverted_at` | timestamptz | sim | Reversão |
| `version` | bigint | não | Optimistic lock |

Constraints:

- `unique (user_id, id)`;
- FK `(user_id, category_id)` → `category(user_id, id) ON DELETE RESTRICT`;
- FK `(user_id, rule_id)` → `categorization_rule(user_id, id) ON DELETE SET NULL`;
- checks de `mode`, `status`, contagens `>= 0`, `affected_count + protected_count = candidate_count`;
- `preview_expires_at > created_at`; `undo_expires_at is null or undo_expires_at > applied_at`.

Índices:

- `(user_id, status, created_at desc)`;
- `(user_id, rule_id, created_at desc)`.

A resposta `CategoryBatchView.Conflict` expõe `priority`, `specificity`, `matchedCount`, `winnerCount`,
`winner` e `winnerReason`; o último descreve o desempate determinístico (prioridade, especificidade
ou antiguidade) para a regra vencedora. O detalhe da transação continua mostrando prioridade,
condição e versão da regra aplicada.

Estados:

```text
PREVIEW ──apply──> APPLIED | PARTIAL
PREVIEW ──stale──> STALE
PREVIEW ──expire─> EXPIRED
APPLIED | PARTIAL ──undo──> REVERTED | PARTIAL_REVERTED
```

`APPLIED` significa que todos os itens não protegidos foram aplicados; `PARTIAL` usa resultado por
item. `BATCH_STALE` não altera nenhum item. Após `REVERTED`/`PARTIAL_REVERTED`, o lote não aceita
novo apply; um novo preview é necessário.

## 6. `categorization_batch_item`

| Campo | Tipo | Nulo | Regra |
| --- | --- | --- | --- |
| `id` | uuid | não | PK |
| `batch_id` | uuid | não | FK composta `(user_id, batch_id)` |
| `user_id` | uuid | não | Dono |
| `transaction_id` | uuid | não | FK composta `(user_id, transaction_id)` |
| `previous_category_id` | uuid | sim | Categoria antes do preview |
| `previous_category_source` | varchar(24) | sim | Origem anterior |
| `previous_rule_id` | uuid | sim | Regra anterior |
| `previous_rule_version` | integer | sim | Versão da regra anterior, restaurada no undo |
| `expected_version` | bigint | não | `transaction.version` no preview |
| `applied_category_id` | uuid | sim | Categoria aplicada |
| `applied_version` | bigint | sim | `transaction.version` depois da aplicação; usado no undo para detectar alterações posteriores |
| `result` | varchar(24) | não | `PENDING`, `APPLIED`, `IGNORED_PROTECTED`, `FAILED`, `REVERTED`, `UNDO_SKIPPED` |
| `error_code` | varchar(64) | sim | Código estável sanitizado |
| `created_at`, `updated_at` | timestamptz | não | Auditoria |

Constraints:

- `unique (batch_id, transaction_id)`;
- FK `(user_id, batch_id)` → `categorization_batch(user_id, id) ON DELETE CASCADE`;
- FK `(user_id, transaction_id)` → `transaction(user_id, id) ON DELETE CASCADE`;
- checks de `result` e `error_code` quando `FAILED`/`UNDO_SKIPPED`;
- índice `(batch_id, result)` e `(user_id, transaction_id)`.

O item protegido é persistido com `result=IGNORED_PROTECTED` e entra em `protected_count`, para que o
preview mostre exatamente o conjunto avaliado sem alterar a transação.

## 7. `transaction_search_token`

Projeção sem entidade JPA, escrita por `JdbcTemplate.batchUpdate`.

| Campo | Tipo | Nulo | Regra |
| --- | --- | --- | --- |
| `id` | uuid | não | PK |
| `user_id` | uuid | não | Dono; sempre da sessão |
| `transaction_id` | uuid | não | Transação indexada |
| `field_source` | varchar(16) | não | `EFFECTIVE` ou `SOURCE` |
| `token_kind` | varchar(8) | não | `EXACT` ou `PREFIX` |
| `token_hmac` | bytea | não | HMAC-SHA-256 de 32 bytes |
| `key_version` | integer | não | Versão da chave de índice |
| `created_at` | timestamptz | não | Criação |

Constraints:

- `unique (user_id, transaction_id, field_source, token_kind, token_hmac, key_version)`;
- FK `(user_id, transaction_id)` → `transaction(user_id, id) ON DELETE CASCADE`;
- checks de `field_source`, `token_kind`, `key_version >= 1`, `octet_length(token_hmac) = 32`.

Índices:

- `(user_id, key_version, token_kind, token_hmac, transaction_id)` — consulta;
- `(user_id, transaction_id)` — manutenção/reindex;
- o índice único cobre a deduplicação de tokens.

Não há coluna de texto, merchant, valor, descrição, prefixo legível ou `token_length`. O HMAC inclui
`userId + 0x1F + token normalizado` e o domínio `transaction-search`; ver `research.md`.

### 7.1 Tokenização

- Normalização NFKC, minúsculas, remoção de acentos/diacríticos, pontuação → espaço, espaços
  colapsados.
- Tokens alfanuméricos de 2–64 caracteres.
- `EXACT`: token completo.
- `PREFIX`: prefixos de 3 até `min(20, len(token))`, excluindo o token completo.
- Descrição efetiva sempre; descrição original apenas se diferente e não vazia.
- Descrição válida sem tokens (vazia, pontuação ou apenas caracteres curtos) grava um marcador
  `EXACT`/`EFFECTIVE` com HMAC de um valor interno que nunca coincide com termo normalizado do
  usuário. O marcador mantém a contagem de cobertura por transação e nunca é retornado.
- Termo de consulta de 1 caractere → `SEARCH_TERM_TOO_SHORT`; acima de 64 → `SEARCH_TERM_TOO_LONG`;
  mais de 5 termos → `SEARCH_TOO_MANY_TERMS`; `q` acima de 200 caracteres → `SEARCH_TOO_BROAD`/
  `SEARCH_TERM_TOO_LONG` conforme o caso.

## 8. `transaction_search_index_state`

| Campo | Tipo | Nulo | Regra |
| --- | --- | --- | --- |
| `user_id` | uuid | não | PK; FK `app_user` |
| `status` | varchar(16) | não | `PENDING`, `RUNNING`, `PAUSED`, `COMPLETED`, `REBUILDING`, `DEGRADED`, `FAILED` |
| `key_version` | integer | não | Versão alvo |
| `cursor_created_at` | timestamptz | sim | Checkpoint |
| `cursor_id` | uuid | sim | Checkpoint |
| `processed_count` | bigint | não | Linhas processadas |
| `total_count` | bigint | não | Snapshot para progresso |
| `lease_owner` | varchar(64) | sim | Worker |
| `lease_until` | timestamptz | sim | Expiração do lease |
| `last_error_code` | varchar(64) | sim | Código sanitizado |
| `started_at` | timestamptz | sim | Início |
| `completed_at` | timestamptz | sim | Conclusão |
| `updated_at` | timestamptz | não | Atualização |
| `version` | bigint | não | Optimistic lock |

Constraints:

- `status` check;
- `processed_count >= 0`, `total_count >= 0`;
- `completed_at is null or status = 'COMPLETED'`.

Estados:

```text
PENDING → RUNNING → COMPLETED
                  ↘ DEGRADED/FAILED → RUNNING (retry)
PENDING/RUNNING → PAUSED (shutdown) → RUNNING
COMPLETED + nova versão → REBUILDING → RUNNING → COMPLETED
```

Cobertura exposta pela API:

| Status | `coverage.status` | UI |
| --- | --- | --- |
| `COMPLETED` e versão ativa, contagem final conferida | `FULL` | “Busca em todo o histórico”; usuário sem transações = `FULL` com `0/0` |
| `PENDING`/`RUNNING`/`PAUSED`/`DEGRADED` com tokens ou processado < total | `PARTIAL` | “Busca parcial (X de Y)”; X/Y contam transações |
| `REBUILDING` | `REBUILDING` | “Índice em reconstrução” |
| linha ausente e usuário com transações | `UNKNOWN` | Explicação; não afirmar cobertura total |
| `FAILED`/`DEGRADED` sem tokens | `UNAVAILABLE` | Erro acionável, não vazio |

`indexedCount`/`totalCount` contam transações, nunca tokens HMAC. O `total_count` é recalculado no
início de cada lote; novas transações durante o backfill mantêm `PARTIAL` até a verificação final
`processed_count == total_count` atual. `PAUSED` é operacional: `delta.search.backfill.enabled=false`
ou shutdown gracioso param após o lote e preservam o checkpoint; a retomada é feita reabilitando a flag
ou reiniciando o scheduler, sem endpoint HTTP de cancelamento.

## 9. Projeções de leitura

### `TransactionView` (aditivo)

| Campo | Tipo | Semântica |
| --- | --- | --- |
| `categorySource` | enum? | Origem atual; `null` para legado |
| `categoryRuleId` | uuid? | Regra aplicada |
| `categoryRuleName` | string? | Nome decifrado da regra |
| `categoryRuleVersion` | integer? | Versão aplicada |
| `providerCategory` | string? | Categoria bruta do provedor, decifrada |
| `descriptionSource` | string? | Descrição original, quando diferente/exposta |
| `amountSource` | string? | Valor original do provedor, decifrado e assinado |
| `sourceCurrency` | string? | Moeda original quando difere da efetiva |
| `externalIdMasked` | string? | ID externo mascarado; somente os últimos 4 caracteres |
| `suggestedCategoryId` | uuid? | Categoria que a regra local venceria; não aplicada |
| `suggestedCategoryName` | string? | Nome da categoria sugerida |
| `suggestionReason` | string? | Motivo/condição da sugestão |
| `suggestionRuleId` | uuid? | Regra que originou a sugestão |
| `suggestionRuleVersion` | integer? | Versão da regra no momento da sugestão |

Campos existentes permanecem. `suggested*` é somente leitura, não altera a transação e fica `null`
quando não há sugestão. `externalIdMasked` nunca contém o ID integral. O frontend não recebe tokens
HMAC nem IDs de índice.

### `TransactionPage` (aditivo)

| Campo | Tipo | Semântica |
| --- | --- | --- |
| `total` | integer? | Total de resultados; `null` fora de busca |
| `coverage` | `SearchCoverage?` | `status`, `indexedCount`, `totalCount` |

### `InternalMatchView` (aditivo)

| Campo | Tipo | Semântica |
| --- | --- | --- |
| `debit` | `InternalMatchLeg` | Perna de saída |
| `credit` | `InternalMatchLeg` | Perna de entrada |
| `differenceAmount` | string? | Diferença absoluta no backend; `null` se moedas diferentes |
| `differenceDays` | integer | Diferença absoluta de dias |

`InternalMatchLeg`: `id`, `description`, `accountId`, `accountName`, `postedOn`, `amount`, `currency`,
`status`. Nenhum cálculo monetário é feito no cliente.

## 10. Invariantes e validações

1. Todo `user_id` novo vem de `AuthenticatedUser`; nenhum payload/query pode escolhê-lo.
2. `transaction_search_token` não contém texto claro; `token_hmac` tem 32 bytes.
3. `categorization_rule.matcher_value_enc`/`name_enc` e `transaction.provider_category_enc` são
   cifrados com AAD do registro; não aparecem em logs/exportação.
4. Uma transação não pode ter dois tokens idênticos para o mesmo campo/tipo/versão.
5. `category_source` só aceita os quatro valores ou `null`; `USER_RULE` exige `category_rule_id`
   não nulo; `USER_OVERRIDE` limpa regra/versão.
6. `USER_OVERRIDE` nunca é reclassificado por importação, regra ou lote.
7. `PENDING`/`SOURCE_REMOVED` não entram em totais; busca/lote não mudam status.
8. Transferência/pagamento de fatura só aceitam categoria compatível; `CategoryNatureGuard` é
   aplicado em correção, lote e regra.
9. Lote aplica exatamente o conjunto do preview; `expected_version` é obrigatório; divergência →
   nenhuma alteração.
10. Undo só reverte itens que ainda estão no valor aplicado e sem override/regra posterior.
11. Reembolso/estorno mantém `related_transaction_id`; categoria/lote não altera vínculo.
12. Multi-moeda não é convertida/somada; `differenceAmount` é `null` se as pernas diferem.
13. A remoção de transação/conta/conexão remove tokens por FK cascade; retenção de transação remove
    tokens junto.
14. Nenhum total é recalculado no cliente; o backend é a autoridade.
15. `coverage` conta transações, nunca tokens; `FULL` só é exposto após a conferência final
    `processed_count == total_count` atual.
16. `suggested*` é somente leitura; nenhuma sugestão é aplicada ou auditada como correção sem ação
    explícita do usuário.
17. `externalIdMasked` contém no máximo os últimos 4 caracteres; o ID externo integral nunca é
    retornado pela API.

## 11. Retenção, backup e restore

- `transaction_search_token` segue o ciclo da transação; não tem retenção própria.
- A F04 não introduz retenção própria de transações; o `RetentionJob` atual não expurga transações
  financeiras. Tokens seguem a exclusão da transação e o cascade de conta/conexão; uma política futura
  de retenção de transações deve remover tokens na mesma transação.
- `transaction_search_index_state` é operacional; pode ser recriado. Contém apenas IDs, status,
  contadores e checkpoint, sem PII financeira.
- Regras excluídas são lógicas (`deleted_at`) e permanecem para explicar classificações; retenção
  acompanha a conta. `name_enc`/`matcher_value_enc` são cifrados.
- Lotes e itens são auditoria operacional; reter por 1 ano (mesma política de auditoria) e permitir
  expurgo posterior sem afetar transações. A implementação deve documentar a janela no runbook.
- Backup do banco não substitui o key ring; restore exige key ring compatível ou reconstrução do
  índice. Tokens antigos podem ser apagados/reindexados sem perda financeira.
- `KeyRotationJob` inclui os novos campos cifrados; `transaction_search_token` não é campo AES (é
  HMAC) e é reindexado pelo procedimento de índice.

## 12. Mapeamento de migrations

| Migration | Objetos | Dados |
| --- | --- | --- |
| `V022__categorization_rules.sql` | `categorization_rule` + constraints/índices | Nenhum |
| `V023__transaction_category_provenance.sql` | colunas em `transaction`, FKs/checks, índice | Backfill de `USER_OVERRIDE` demonstrável; legado `null` |
| `V024__categorization_batches.sql` | `categorization_batch`, `categorization_batch_item`, colunas em `transaction_correction` | Nenhum; `new_value_enc` nullable |
| `V025__transaction_search_index.sql` | `transaction_search_token`, `transaction_search_index_state`, índices | Nenhum; backfill fora da migration |
| `V026__categorization_convergence.sql` | `rule_definition_version` no lote, `previous_rule_version` no item, `reason_enc` na correção | Nenhum; colunas opcionais |
| `V027__categorization_batch_applied_version.sql` | `applied_version` no item de lote | Nenhum; coluna opcional para distinguir alterações posteriores no undo |
| `V028__transaction_search_key_fingerprint.sql` | `key_fingerprint` no estado do índice | Nenhum; coluna opcional preenchida pelo backfill |

Ordem obrigatória: V022 antes de V023 (FK de regra); V022 antes de V024 (FK de lote/regra); V023
antes de V024 (FK de transação/correção); V025 independente; V026 depois de V024; V027 depois de
V024. Todas aditivas e compatíveis com banco vazio/migrado. `MigrationIT` valida constraints,
backfill e existência de índices.
