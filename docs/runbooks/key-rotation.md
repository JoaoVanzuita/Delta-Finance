# Runbook: rotação de chaves

**Escopo**: T176 / FR-101. Rotação online da chave de dados AES-256-GCM e
procedimento separado para a chave de índice HMAC.

## 1. Pré-requisitos

- Backup verificado (ver `backup.md`) e janela sem sincronizações críticas.
- Acesso ao key ring externo e à versão correspondente do backend.
- Nunca remova a chave antiga antes de concluir a rotação e validar leituras.
- A chave de índice HMAC **não** é rotacionada por este job: ela exige
  reindexação completa, pois os HMACs de unicidade/deduplicação seriam perdidos.
  O procedimento da busca está na seção 6 e em [`search-index.md`](search-index.md).

## 2. Adicionar a nova versão

Edite `secrets/crypto-keys.json` mantendo as versões antigas:

```json
{
  "data": [
    { "version": 1, "key": "<base64 32B antiga>" },
    { "version": 2, "key": "<base64 32B nova>" }
  ],
  "index": [{ "version": 1, "key": "<base64 32B>" }]
}
```

No `.env`, aponte a versão ativa e reinicie o servidor:

```bash
DELTA_CRYPTO_ACTIVE_VERSION=2
DELTA_CRYPTO_KEY_VERSION=2
docker compose up -d server
```

Confirme `/actuator/health/readiness` (o health check valida as versões ativas
sem expor material de chave).

## 3. Executar a rotação

```bash
./deploy/scripts/rotate-keys.sh --yes
```

O script roda um processo efêmero com
`--delta.crypto.rotation.run=true`, executa `KeyRotationJob` e encerra com
código 0 se não houver falhas. O job:

- percorre todos os campos cifrados ativos (`pluggy_integration`,
  `pluggy_connection`, `financial_account`, `card_profile`, `transaction`,
  `invoice`, `invoice_item`, `invoice_payment`, `provider_bill`,
  `provider_bill_payment`, `provider_investment`,
  `provider_investment_transaction`, `investment_income`, correções,
  `manual_asset_liability`, `wealth_snapshot`, `wealth_snapshot_item`,
  `financial_goal`, `goal_allocation`,
  `goal_progress_snapshot` e `idempotency_key.response_body`);
- na F20, `financial_goal` inclui também `manual_amount_enc` (`manual_amount`) e
  `frozen_amount_enc` (`frozen_amount`), além de `name`, `description`, `notes` e
  `target_amount`;
- na F04, inclui também `transaction.provider_category_enc`
  (`provider_category`), `categorization_rule.name_enc` (`name`),
  `categorization_rule.matcher_value_enc` (`matcher_value`) e
  `transaction_correction.reason_enc` (`reason`);
- `transaction_search_token` **não** entra neste job: é HMAC, não AES, e é
  reconstruído pelo procedimento de índice (seção 6);
- regrava cada valor com a versão ativa, preservando o AAD
  (`user_id`, tabela, coluna, ID do registro);
- processa em lotes por ID e é idempotente;
- registra apenas `targetVersion`, `rotated` e `failed`.

Saída esperada:

```text
Rotação concluída: targetVersion=2 rotated=<n> failed=0
```

## 4. Validar

1. Repita o comando: `rotated=0 failed=0`.
2. Abra dashboard, uma conta, uma fatura e uma exportação.
3. Confirme que novos logs não contêm valores financeiros.
4. Verifique o health check e uma sincronização de teste.

Consulta auxiliar (não revela texto claro):

```sql
-- Conta campos que ainda estão na versão 1 (deve ser 0 após a rotação).
select count(*) from transaction where get_byte(amount_effective_enc, 1) < 2;
select count(*) from financial_account where get_byte(alias_enc, 1) < 2;
select count(*) from invoice where get_byte(total_enc, 1) < 2;
select count(*) from idempotency_key where get_byte(response_body_enc, 1) < 2;
select count(*) from wealth_snapshot where get_byte(gross_assets_enc, 1) < 2;
select count(*) from wealth_snapshot_item where get_byte(value_enc, 1) < 2;
select count(*) from transaction
 where provider_category_enc is not null and get_byte(provider_category_enc, 1) < 2;
select count(*) from categorization_rule where get_byte(name_enc, 1) < 2;
select count(*) from categorization_rule
 where matcher_value_enc is not null and get_byte(matcher_value_enc, 1) < 2;
select count(*) from transaction_correction
 where reason_enc is not null and get_byte(reason_enc, 1) < 2;
```

## 5. Remover a chave antiga

Somente após validar todas as leituras e manter um backup recente:

1. remova a entrada `version: 1` de `data`;
2. reinicie o servidor;
3. confirme health e uma leitura de cada módulo;
4. mantenha o backup anterior pelo prazo de retenção.

Se algum campo antigo aparecer como ilegível, restaure o key ring anterior e
execute a rotação novamente antes de remover a chave.

## 6. Índice HMAC e reindexação da busca

A chave `index` do key ring alimenta os HMACs de unicidade/deduplicação e os
tokens de `transaction_search_token`. Ela **não** é rotacionada pelo
`KeyRotationJob` de dados (seção 3). A rotação é manual, exige reindexação e não
pode ser feita apenas apagando a chave antiga.

> A mesma versão de índice também é usada por `login_attempt`,
> `category.normalized_name_hash`, `external_*_hash`, `dedup_key` e
> `fingerprint`. Planeje a janela com esses consumidores; a busca é a parte
> reindexável automaticamente, os demais HMACs precisam ser recalculados ou
> validados antes de remover a versão antiga.

### 6.1 Adicionar a nova versão

Mantenha a versão antiga e acrescente a nova em `index`:

```json
"index": [
  { "version": 1, "key": "<base64 32B antiga>" },
  { "version": 2, "key": "<base64 32B nova>" }
]
```

Aponte a versão ativa e reinicie:

```bash
DELTA_INDEX_KEY_VERSION=2
docker compose up -d server
```

Confirme `/actuator/health/readiness` e que as duas versões estão no key ring.

### 6.2 Reindexar a busca

1. Com `delta.search.backfill.enabled=true` (default), o backfill detecta a nova
   versão e muda o estado para `REBUILDING`.
2. A busca continua funcionando com a versão ativa e as anteriores presentes no
   key ring, até `delta.search.max-index-versions=3`.
3. Acompanhe `transaction_search_index_state` e a contagem de tokens:

```sql
select user_id, status, key_version, processed_count, total_count, last_error_code
  from transaction_search_index_state
 order by updated_at desc;

select key_version, count(*) as tokens
  from transaction_search_token
 group by key_version
 order by key_version;
```

4. Não desligue a busca durante a transição. Se precisar pausar, use
   `DELTA_SEARCH_BACKFILL_ENABLED=false`; o checkpoint é preservado.

### 6.3 Validar antes de limpar

- `status = COMPLETED` e `processed_count == total_count` **atual** para a versão
  nova. Cobertura `FULL` só depois dessa conferência; ver
  [`search-index.md`](search-index.md).
- Existe token da versão nova para usuários com transações.
- Uma busca sintética encontra a transação de teste e retorna `coverage FULL`.
- Login, deduplicação e unicidade continuam funcionando.

### 6.4 Remover tokens antigos e a chave antiga

O caminho de reindexação remove os tokens da versão antiga após a conferência.
Se a limpeza não ocorrer, valide e execute de forma controlada:

```sql
-- Substitua 2 pela versão ativa; rode com backup e servidor parado.
begin;
delete from transaction_search_token where key_version <> 2;
commit;

select count(*) from transaction_search_token where key_version <> 2; -- deve ser 0
```

Somente com `0` tokens antigos e todas as leituras validadas:

1. remova a entrada `version: 1` de `index` no key ring;
2. reinicie o servidor;
3. confirme health, uma busca de teste e os demais HMACs;
4. mantenha o backup anterior pelo prazo de retenção.

Se a versão antiga for removida antes da limpeza, os tokens antigos ficam
ilegíveis e a busca pode retornar `SEARCH_INDEX_UNAVAILABLE`; restaure a chave,
reindexe e só então repita a limpeza.

Esse procedimento é manual e não faz parte do MVP automatizado; registre a janela,
a versão e o responsável no ticket operacional.

## 7. Falhas

| Sintoma                              | Ação                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------- |
| `failed>0`                           | mantenha ambas as chaves; investigue a linha pelo ID no log sanitizado e repita |
| `CryptoException` de autenticação    | AAD/registro divergente ou chave antiga ausente; restaure o key ring e o backup |
| Health readiness vermelho            | versão ativa não existe no key ring; corrija o arquivo e reinicie               |
| Valores ilegíveis após remover chave | restaure a chave antiga e o backup imediatamente                                |
| `REBUILDING` não conclui             | verifique `DELTA_SEARCH_BACKFILL_ENABLED`, lease e `last_error_code`; ver `search-index.md` |
| `SEARCH_INDEX_UNAVAILABLE` após remover a chave antiga | restaure a versão antiga no key ring, reindexe e valide antes de remover de novo |
| Tokens com `key_version` antigo > 0  | não remova a chave antiga; conclua/limpe a reindexação primeiro                  |

### 6.5 Tags: reindexação de `tag.name_hmac`

A F16 usa a chave de índice para a unicidade do nome de tag. O HMAC inclui o
domínio `tag-name`, o UUID do titular e o nome normalizado; o ciphertext não é
alterado por esse procedimento.

1. **Bloqueie escritas de nome de tag** (criação, renomeação e reativação) e
   mantenha as leituras normais. Não apague a versão antiga do key ring.
2. **Recalcule em lotes idempotentes**: leia `tag.name_enc`, decifre com o AAD
   `(user_id, 'tag', 'name', tag.id)`, normalize o nome (NFC, espaços externos
   removidos, sequências internas comprimidas, minúsculas `Locale.ROOT`) e
   regrave `name_hmac` com a chave ativa. Interromper e repetir não altera o
   resultado; o recálculo inclui arquivadas.
3. **Verifique a completude** antes de liberar as escritas: nenhuma linha pode
   conservar HMAC da versão anterior e a constraint `tag_user_name_uk` deve
   continuar válida. Uma colisão indica nome duplicado sob a nova chave; corrija
   o cadastro antes de prosseguir.
4. **Reative as escritas**, faça uma criação/renomeação sintética e confirme a
   rejeição de duplicata. Só então remova a versão antiga do key ring, conforme
   as seções 5 e 6.4.
5. **Recuperação de falha**: mantenha a versão antiga e as escritas bloqueadas,
   restaure o backup do catálogo se necessário e repita a reindexação. Nunca
   libere escritas com HMACs mistos; isso permitiria dois cadastros equivalentes.
