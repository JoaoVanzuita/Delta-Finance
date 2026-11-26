# Runbook: índice de busca de transações

**Escopo**: F04 / ADR-0010. Operar `transaction_search_token` e
`transaction_search_index_state`: inspecionar, pausar/retomar o backfill, reconstruir
por versão de chave, rotacionar e recuperar após restore. Complementa
[`key-rotation.md`](key-rotation.md), [`restore.md`](restore.md),
[`../security.md`](../security.md) e o plano em
`specs/006-transactions-search-categorization/`.

> A busca é uma projeção cega. Nenhum comando deste runbook imprime descrição,
> termo, valor, merchant ou HMAC. Tokens não são fonte financeira: podem ser
> apagados e reconstruídos sem perda de dados financeiros.

## 1. Modelo operacional

- `transaction_search_token` guarda apenas `user_id`, `transaction_id`,
  `field_source` (`EFFECTIVE`/`SOURCE`), `token_kind` (`EXACT`/`PREFIX`),
  `token_hmac` (32 bytes), `key_version` e `created_at`. Não há coluna de texto,
  valor, merchant, prefixo legível ou comprimento de termo.
- `transaction_search_index_state` tem uma linha por usuário: `status`,
  `key_version` alvo, `key_fingerprint` (HMAC de sentinela da chave), checkpoint `(cursor_created_at, cursor_id)`,
  `processed_count`, `total_count`, `lease_owner`, `lease_until`,
  `last_error_code`, `started_at`, `completed_at`, `updated_at` e `version`.
- O índice é mantido de forma síncrona na criação, importação, edição, correção
  de descrição e exclusão. O backfill cobre o histórico existente e é
  retomável, com `FOR UPDATE SKIP LOCKED`, lease de 5 min e lotes de 500.
- `processed_count`/`total_count` contam **transações**, nunca tokens HMAC.
- Não existe trigger de banco: o PostgreSQL não tem a chave HMAC nem o texto.

## 2. Inspecionar o estado

Acesso local:

```bash
docker compose exec db psql -U "$DELTA_DB_USER" -d "$DELTA_DB_NAME"
```

Estado por usuário:

```sql
select user_id, status, key_version, processed_count, total_count,
       cursor_created_at, cursor_id, lease_owner, lease_until,
       last_error_code, started_at, completed_at, updated_at
  from transaction_search_index_state
 order by updated_at desc;
```

Resumo por status (quantos usuários em cada estado):

```sql
select status, count(*) as usuarios,
       sum(processed_count) as processadas,
       sum(total_count) as total_snapshot
  from transaction_search_index_state
 group by status
 order by status;
```

Volume de tokens por versão/tipo:

```sql
select key_version, token_kind, field_source, count(*) as tokens
  from transaction_search_token
 group by key_version, token_kind, field_source
 order by key_version, token_kind, field_source;
```

Tokens por usuário:

```sql
select user_id, key_version, count(*) as tokens
  from transaction_search_token
 group by user_id, key_version
 order by user_id, key_version;
```

Órfãos (deve ser `0`; a FK cobre exclusões normais):

```sql
select count(*) as orfaos
  from transaction_search_token tok
 where not exists (
   select 1 from transaction t
    where t.user_id = tok.user_id
      and t.id = tok.transaction_id
 );
```

Conferência de cobertura contra a contagem **atual**:

```sql
select s.user_id, s.status, s.key_version,
       s.processed_count, s.total_count,
       (select count(*) from transaction t where t.user_id = s.user_id) as current_total,
       (s.status = 'COMPLETED'
        and s.processed_count = (select count(*) from transaction t where t.user_id = s.user_id)
       ) as full_confirmed
  from transaction_search_index_state s
 order by s.user_id;
```

`full_confirmed = true` exige `status = COMPLETED` e `processed_count` igual ao
total atual. A consulta não compara versões: confirme também que `key_version` é
a versão ativa (`DELTA_INDEX_KEY_VERSION`) e que ela existe no key ring. O
`total_count` é um snapshot recalculado no início de cada lote.

## 3. Cobertura exposta pela API

| `coverage.status` | Condição                                                                 | UI                                  |
| ----------------- | ------------------------------------------------------------------------ | ----------------------------------- |
| `FULL`            | `COMPLETED` na versão ativa e `processed_count == total_count` atual     | “Busca em todo o histórico”         |
| `PARTIAL`         | `PENDING`/`RUNNING`/`PAUSED`/`DEGRADED` ou `processed_count < total_count` | “Busca parcial (X de Y)”            |
| `REBUILDING`      | nova versão de chave em reindexação                                      | “Índice em reconstrução”            |
| `UNKNOWN`         | usuário com transações e sem linha de estado conhecida                   | explicação; não afirma cobertura    |
| `UNAVAILABLE`     | `FAILED` sem tokens utilizáveis                                          | erro acionável, nunca lista vazia   |

> **Aviso**: cobertura `FULL` só é honesta depois de
> `processed_count == total_count` **atual**, com `status = COMPLETED` na versão
> ativa. `processed_count == total_count` de um snapshot antigo não basta. Se
> novas transações chegaram, a cobertura permanece `PARTIAL` até a verificação
> final. Nunca anuncie “todo o histórico” com base apenas em `status` ou em
> `coverage` de uma resposta antiga.

Usuário sem transações é `FULL` com `indexedCount = 0` e `totalCount = 0`.

## 4. Backfill: iniciar, pausar e retomar

O backfill sobe habilitado por padrão (`delta.search.backfill.enabled=true`,
equivalente a `DELTA_SEARCH_BACKFILL_ENABLED=true`) e roda pelo scheduler a cada
30 s, processando até 4 lotes por tick.

**Pausar/cancelar** após o lote corrente:

```bash
# .env
DELTA_SEARCH_BACKFILL_ENABLED=false
docker compose up -d server
```

Confirme que o lote terminou e o estado ficou `PAUSED`:

```sql
select user_id, status, lease_until, cursor_created_at, cursor_id,
       processed_count, total_count, last_error_code
  from transaction_search_index_state
 where status in ('RUNNING', 'PAUSED', 'DEGRADED', 'FAILED')
 order by updated_at desc;
```

Se ainda houver `lease_until` no futuro, aguarde o fim do lote (lease de 5 min)
antes de considerar a pausa concluída. Shutdown gracioso também para após o lote
e deixa `PAUSED` quando há checkpoint pendente.

**Retomar**:

```bash
# .env
DELTA_SEARCH_BACKFILL_ENABLED=true
docker compose up -d server
```

O checkpoint é preservado; não edite `cursor_created_at`/`cursor_id` manualmente.
Não há endpoint HTTP de cancelamento ou retomada. A reinicialização do scheduler
também retoma um estado pendente.

## 5. Reconstruir o índice por versão de chave

Reconstrua quando: restore com key ring incompatível, tokens ausentes/corrompidos,
`FAILED` sem tokens utilizáveis ou suspeita de índice inconsistente. Uma nova
versão de chave entra em `REBUILDING` automaticamente; use esta seção apenas para
forçar a reconstrução de um usuário ou de toda a base.

**Por usuário (preferido)** — com o servidor parado ou backfill desabilitado:

```sql
\set user_id 'UUID_DO_USUARIO'
\set active_version 2

begin;
delete from transaction_search_token where user_id = :'user_id';
update transaction_search_index_state
   set status = 'PENDING',
       key_version = :active_version,
       cursor_created_at = null,
       cursor_id = null,
       processed_count = 0,
       total_count = 0,
       lease_owner = null,
       lease_until = null,
       last_error_code = null,
       started_at = null,
       completed_at = null,
       updated_at = now(),
       version = version + 1
 where user_id = :'user_id';
commit;
```

Depois habilite o backfill e reinicie o servidor. Se a linha de estado não
existir, reinicie com backfill habilitado: o scheduler cria a linha; só use
`insert ... on conflict` manual se o procedimento exigir e o servidor estiver
parado.

**Todos os usuários** (janela de manutenção, banco sob backup):

```sql
begin;
delete from transaction_search_token;
update transaction_search_index_state
   set status = 'PENDING',
       key_version = 2,          -- substitua pela versão ativa
       cursor_created_at = null,
       cursor_id = null,
       processed_count = 0,
       total_count = 0,
       lease_owner = null,
       lease_until = null,
       last_error_code = null,
       started_at = null,
       completed_at = null,
       updated_at = now(),
       version = version + 1;
commit;
```

A reconstrução é idempotente: o backfill apaga os tokens da versão alvo por
transação antes de inserir `EXACT`/`PREFIX`. Não reconstrua uma versão antiga que
não será mais consultada; versões obsoletas devem ser descartadas após a
rotação.

## 6. Rotação da chave de índice

O procedimento detalhado está em [`key-rotation.md`](key-rotation.md), seção 6.
Resumo operacional:

1. Adicione a nova versão em `index` no key ring, mantendo a antiga.
2. Aponte `DELTA_INDEX_KEY_VERSION` para a nova versão e reinicie.
3. O estado passa a `REBUILDING`; a busca continua usando a versão ativa e as
   anteriores presentes no key ring, até `delta.search.max-index-versions=3`.
4. Acompanhe até `COMPLETED` com `processed_count == total_count` atual.
5. Só então remova os tokens da versão antiga e, depois, a chave antiga do key
   ring.
6. Valide uma busca de teste sintética; nunca use dado real em ticket/log.

Não remova a chave antiga antes da limpeza dos tokens: consultas durante a
transição ainda podem usá-la.

## 7. Restore

Após restaurar um backup, siga [`restore.md`](restore.md). Em resumo:

1. Confirme o key ring compatível (`/actuator/health/readiness`) e as versões
   ativas de dados e de índice.
2. Compare `transaction_search_index_state.key_version` e `key_fingerprint` com as versões de índice
   do key ring.
3. Se a versão não existir ou a contagem não fechar, reconstrua o índice antes de
   declarar `FULL`.
4. Tokens podem ser apagados e reconstruídos sem perda financeira; a cobertura
   permanece `PARTIAL`/`REBUILDING` até a conferência final.

## 8. Falhas e códigos

Erros da API de busca (todos sem termo, descrição, valor ou HMAC na resposta):

| HTTP | Código                      | Causa/ação                                                        |
| ---- | --------------------------- | ----------------------------------------------------------------- |
| 422  | `SEARCH_TERM_TOO_SHORT`     | termo com 1 caractere; use 2–64                                    |
| 422  | `SEARCH_TERM_TOO_LONG`      | termo acima de 64 caracteres                                       |
| 422  | `SEARCH_TOO_MANY_TERMS`     | mais de 5 termos; reduza a consulta                                |
| 422  | `SEARCH_TOO_BROAD`          | `q` acima de 200 caracteres ou varredura de valor acima de 20.000; refine filtros |
| 422  | `SEARCH_INVALID_FILTER`     | filtros incompatíveis (ex.: `uncategorized` + `categoryId`) ou moeda inválida |
| 429  | `SEARCH_RATE_LIMITED`       | 30 consultas/min/usuário; aguarde `Retry-After`                    |
| 503  | `SEARCH_INDEX_UNAVAILABLE`  | indexação síncrona falhou (mutação desfeita) ou não há tokens utilizáveis; repita/verifique o estado |
| 504  | `SEARCH_TIMEOUT`            | consulta excedeu 5 s; refine termo/filtros e verifique o banco     |

Falhas operacionais do backfill:

| Sintoma                                             | Ação                                                                                   |
| --------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `status = FAILED`/`DEGRADED` com `last_error_code`  | consulte o código sanitizado e o log; corrija, reabilite a flag e reinicie             |
| `last_error_code = BACKFILL_FAILED`                 | o lote falhou; o checkpoint foi preservado. Investigue o log sanitizado e retome         |
| `last_error_code = SEARCH_INDEX_FAILED`             | indexação síncrona falhou e a mutação financeira foi desfeita; repita a sincronização/correção |
| `status = PAUSED` e não retoma                      | confirme `DELTA_SEARCH_BACKFILL_ENABLED=true` e reinicie o servidor                    |
| `RUNNING` com `lease_until` vencido                 | worker morreu; reinicie o servidor. O lease expira em 5 min e é retomado; não edite o cursor |
| `COMPLETED` com `processed_count < current_total`   | índice inconsistente; reconstrua o usuário (seção 5)                                   |
| `UNKNOWN` para usuário com transações               | linha de estado ausente; reinicie com backfill habilitado                              |
| `UNAVAILABLE`                                       | sem tokens utilizáveis ou falha persistente; reconstrua e valide a cobertura           |
| Nenhum token para usuário com transações            | backfill não executou ou versão não é consultável; verifique estado e key ring         |

## 9. Limites e desempenho

| Limite                        | Valor padrão | Propriedade                              |
| ----------------------------- | ------------ | ---------------------------------------- |
| Termos por busca              | 5            | `delta.search.max-terms`                 |
| Comprimento do termo          | 2–64         | `delta.search.min-term-length` / `max-term-length` |
| Prefixo indexado              | 3–20         | `delta.search.max-prefix-length`         |
| `q` total                     | 200          | — (contrato)                             |
| Varredura de faixa de valor   | 20.000       | `delta.search.max-amount-scan`           |
| Rate limit                    | 30/min/usuário | `delta.search.rate-limit` / `rate-window` |
| Timeout da consulta           | 5 s          | `delta.search.query-timeout`             |
| Versões de índice em consulta | 3            | `delta.search.max-index-versions`        |
| Lote do backfill              | 500          | `delta.search.batch-size`                |
| Lease                         | 5 min        | `delta.search.lease`                     |
| Lotes por tick                | 4            | `delta.search.max-batches-per-tick`      |
| Intervalo do scheduler        | 30 s         | `delta.search.scheduler-interval`        |

O rate limit é em memória por instância, janela fixa de 60 s. A instalação
self-hosted é single-instance.

## 10. Evidência operacional

- Registre no ticket: janela, versão de chave, usuário(s), contagens antes/depois,
  status final e confirmação `processed_count == total_count`.
- Nunca registre termo, descrição, valor, merchant, HMAC ou ID externo integral.
- Métricas `delta.search.backfill.*` usam apenas contagens, status e duração.
