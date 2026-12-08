# Runbook: restauração

**Escopo**: restaurar um backup verificado em banco limpo. Complementa
`backup.md`, que descreve geração, cifra e retenção.

> Para o kit de release LAN, o procedimento simplificado com `docker compose cp`
> está em `deploy/release/README.md`.

## 1. Antes

1. Confirme o incidente e o horário-alvo (RPO de 24 h).
2. Faça um backup do estado atual, mesmo que degradado.
3. Localize o par backup + key ring usado na época.
4. Avise os usuários sobre a indisponibilidade (RTO de 2 h).

## 2. Restaurar

```bash
export AGE_IDENTITY_FILE="$HOME/age-key.txt"
./deploy/scripts/restore.sh --latest --yes
# ou
./deploy/scripts/restore.sh --file backups/SEU_ARQUIVO.dump.age --yes
```

O script valida o checksum, decifra, para o serviço `server`, executa
`pg_restore --clean --if-exists`, valida o histórico Flyway e reinicia.

## 3. Validar

```bash
curl -fsS http://localhost:8080/actuator/health/readiness
docker compose logs --tail=100 server
```

```sql
select max(version) from flyway_schema_history;
select count(*) from app_user;
select count(*) from financial_account;
select count(*) from transaction;
select count(*) from invoice;
select status, key_version, key_fingerprint, processed_count, total_count, last_error_code
  from transaction_search_index_state
 order by updated_at desc;
select key_version, count(*) as tokens
  from transaction_search_token
 group by key_version
 order by key_version;
```

- Login com conta de teste.
- Dashboard e drill-down.
- Leitura de um campo cifrado (apelido/descrição).
- Uma sincronização com dados já importados.

## 4. Índice de busca após restore

`transaction_search_token` é uma projeção derivada: pode ser apagada e
reconstruída sem perda financeira. `transaction_search_index_state` é
operacional e também pode ser recriado.

1. Confirme o key ring e as versões ativas:

```bash
curl -fsS http://localhost:8080/actuator/health/readiness
```

2. Compare `transaction_search_index_state.key_version` com as versões de
   índice presentes no key ring e com `DELTA_INDEX_KEY_VERSION`.
3. Confira a cobertura contra a contagem atual:

```sql
select s.user_id, s.status, s.key_version, s.processed_count, s.total_count,
       (select count(*) from transaction t where t.user_id = s.user_id) as current_total,
       (s.status = 'COMPLETED'
        and s.processed_count = (select count(*) from transaction t where t.user_id = s.user_id)
       ) as full_confirmed
  from transaction_search_index_state s
 order by s.user_id;
```

4. Decida:

| Situação                                                        | Ação                                                                 |
| --------------------------------------------------------------- | -------------------------------------------------------------------- |
| `key_version` existe no key ring e `full_confirmed = true` e `key_fingerprint` confere | manter; validar uma busca de teste |
| `key_version` existe, mas `processed_count < current_total` ou `key_fingerprint` ausente/divergente | manter e deixar o backfill/rebuild concluir; cobertura fica `PARTIAL` |
| `key_version` não existe no key ring                            | parar o backfill, apagar os tokens e reconstruir com a versão ativa   |
| tokens ausentes/inconsistentes ou estado `FAILED`/`UNAVAILABLE` | reconstruir o índice antes de liberar a busca                         |
| dump anterior à `V025`                                          | migrations criam as tabelas vazias; o backfill reconstrói o histórico |

A reconstrução (reset de estado e `delete` de tokens) está em
[`search-index.md`](search-index.md), seção 5. Execute com o servidor parado ou
com `DELTA_SEARCH_BACKFILL_ENABLED=false`, e só habilite o backfill depois.

> Não declare cobertura `FULL` após o restore apenas porque o backup era
> íntegro. `FULL` exige `status = COMPLETED` na versão ativa e
> `processed_count == total_count` **atual**. Tokens de versão ausente não são
> consultáveis.

## 5. Sem key ring

Se o key ring correto não estiver disponível, os campos cifrados permanecem
ilegíveis e **não há recuperação**. Não tente quebrar a cifra; restaure o key
ring do backup separado. O ensaio `BackupRestoreIT` comprova essa propriedade.

## 6. Falhas

| Sintoma               | Ação                                            |
| --------------------- | ----------------------------------------------- |
| checksum inválido     | usar outro backup; não ignorar                  |
| `pg_restore` com erro | manter `server` parado, revisar log, repetir    |
| readiness vermelho    | verificar datasource, Flyway e key ring         |
| dados ilegíveis       | key ring divergente; restaurar o correspondente |
| migração pendente     | subir a versão de código compatível com o dump  |
| `SEARCH_INDEX_UNAVAILABLE` | `key_version` ausente ou sem tokens; reconstruir o índice |
| cobertura `UNKNOWN`   | linha/estado ausente; reiniciar com backfill habilitado |
| tokens de versão antiga | manter a chave antiga até reindexar e limpar; ver `key-rotation.md` |

## 7. Encerrar

- Reative o scheduler e confirme a fila.
- Confirme o backfill de busca e a cobertura; não anuncie `FULL` antes de
  `processed_count == total_count`.
- Rode o backup pós-restauração.
- Registre no incidente: backup usado, key ring, horário, contagens, versões de
  índice e validações.

## 8. Verificação após restaurar metas (F20)

1. Confirme que `financial_goal`, `goal_allocation` e `goal_progress_snapshot`
   foram restaurados e que `V039` consta como aplicada.
2. Abra a lista de metas e confira por ID: nome, alvo, prazo, estado, fonte e
   valor congelado das pausadas/arquivadas.
3. Abra uma meta de conta e confira que o valor corresponde ao saldo da fonte; se
   a fonte estiver indisponível, a leitura deve mostrar qualidade, não zero.
4. Abra uma meta convertida para manual e confirme que o aviso ainda aparece até
   “Entendi”. A confirmação deve sobreviver a um novo acesso.
5. Se a restauração for anterior ao corte, rode novamente o conversor com
   `delta.goals.migration=true` somente após o backup do passo atual.
