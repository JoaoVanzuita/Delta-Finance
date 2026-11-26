# ADR-0010 — Índice cego de busca de transações

**Status**: Accepted
**Data**: 2026-11-24
**Feature**: `006-transactions-search-categorization`
**Relacionado**: `RISK-F04-01`, `INV-025`, `INV-026`, `G6`, `FR-077`–`FR-082`

## Contexto

A F04 exige encontrar qualquer movimentação do histórico sem persistir descrição, merchant ou valor
em texto puro. O banco já protege esses campos com AES-256-GCM; qualquer busca precisa funcionar
sobre uma projeção derivada, sem criar uma segunda cópia legível.

A instalação é self-hosted, single-instance, com PostgreSQL e um key ring externo que já mantém
chaves de índice versionadas (`IndexHmacService`). O key ring não é acessível ao banco.

## Decisão

Criar a tabela `transaction_search_token`, uma projeção cega por usuário:

- `field_source` ∈ `EFFECTIVE|SOURCE`; `token_kind` ∈ `EXACT|PREFIX`;
- `token_hmac` é HMAC-SHA-256 de 32 bytes;
- `key_version` identifica a versão da chave de índice usada;
- nenhuma coluna de texto, merchant, valor, descrição, prefixo legível ou comprimento de termo.

Fórmula:

```text
domain = "transaction-search"
value  = user_id + "\u001f" + token_normalizado
key    = indexKey(key_version)
```

A identidade do usuário dentro do valor impede correlação entre titulares que compartilhem o mesmo
token. A normalização (NFKC, minúsculas, sem acentos, pontuação → espaço) é única para indexação e
consulta (`SearchTextNormalizer`).

### Tokens

- `EXACT`: token completo de 2–64 caracteres.
- `PREFIX`: prefixos de 3 até `min(20, len(token))`, excluindo o token completo.
- Descrição efetiva sempre indexada; descrição original apenas quando diferente/não vazia.
- A consulta valida 2–64 caracteres por termo, até 5 termos e 200 caracteres no total.

### Versões e rotação

- Cada linha guarda `key_version`.
- A consulta usa a versão ativa e até `max-index-versions` versões anteriores presentes no key ring.
- Uma nova versão entra como `REBUILDING`; a busca continua funcionando com as duas versões.
- Tokens antigos só são removidos depois que a reindexação da nova versão termina e a contagem é
  conferida.
- `IndexHmacService.searchToken(userId, keyVersion, token)` é o único caminho de geração.

### Backfill e restore

- O backfill não roda em migration. Ele começa após este ADR aceito, em lotes de 500, com lease de
  5 minutos, checkpoint `(cursor_created_at, cursor_id)` e `FOR UPDATE SKIP LOCKED`.
- Pausa/cancelamento: `delta.search.backfill.enabled=false` ou shutdown gracioso param após o lote e
  deixam `PAUSED`; a retomada é operacional, sem endpoint HTTP.
- Após restore de backup, a aplicação valida `key_version`, estado e contagem; sem conferência, a
  cobertura nunca é anunciada como `FULL`.

## Ameaças e vazamento residual (threat model)

| Ameaça | Mitigação | Residual |
| --- | --- | --- |
| Leitura do banco | HMAC sem chave não reverte; AES nos campos originais | Um atacante com o key ring pode testar dicionário de termos |
| Correlação entre usuários | `user_id` no valor do HMAC | Nenhuma equivalência direta entre titulares |
| Frequência de tokens | Limites de consulta, rate limit e sem exposição de contagem por token | Quantidade de linhas por token é observável no banco |
| Igualdade de termos | HMAC determinístico | Igualdade e prefixos são testáveis com dicionário |
| Padrões de prefixo | Prefixo mínimo 3/máximo 20, 5 termos | Ainda revela que duas transações compartilham prefixo |
| Consulta ampla | `query-timeout=5s`, `SEARCH_TOO_BROAD`, rate limit 30/min | Custo de CPU/IO observável |

O vazamento residual de igualdade, prefixo e frequência é **aceito explicitamente**. O produto não
promete conhecimento zero nem oculta que o servidor detém o key ring. O objetivo é impedir texto
puro no banco e leitura casual, não resistir a um adversário com o key ring e o banco.

## Alternativas rejeitadas

| Alternativa | Motivo da rejeição |
| --- | --- |
| Texto puro com índice GIN/trigram | Viola a constituição e o requisito de não persistir descrição/termo |
| `pg_trgm` sobre ciphertext | Não funciona: ciphertext é aleatório |
| Busca em memória a cada requisição | Não escala para 50.000 transações, expõe texto no processo e não é paginável |
| Serviço externo de busca | Introduz terceiro, custo e vazamento fora do perímetro; proibido pelo escopo |
| Criptografia pesquisável de ordem completa | Complexidade e garantias piores que o HMAC por token |
| Zero knowledge | Impossível com o servidor precisando indexar e responder consultas |

## Consequências

Positivas:
- O banco não contém descrição/termo em claro; a projeção não serve para reidentificação sem a chave.
- A busca é determinística, paginável e isolada por usuário.
- Rotação/restore têm procedimento explícito.

Negativas:
- Prefixos multiplicam linhas (até ~20 por token).
- Igualdade/frequência são observáveis; o ADR registra o risco.
- Mudança de versão de chave exige reindexação.

## Conformidade

- `SearchIndexRotationIT`, `SearchIndexBackfillIT`, `BackupRestoreIT`, `KeyRotationIT` e
  `TransactionSearchIT` cobrem o desenho.
- `docs/security.md`, `docs/runbooks/search-index.md` e `docs/runbooks/restore.md` documentam
  operação e limites, sem promessa de conhecimento zero.
