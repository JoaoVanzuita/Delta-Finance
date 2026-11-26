# Quickstart — validação da F04

**Feature**: `006-transactions-search-categorization`
**Contratos**: [transactions-search](./contracts/transactions-search.md),
[transactions-page](./contracts/transactions-page.md),
[categorization](./contracts/categorization.md),
[reconciliation](./contracts/reconciliation.md)
**Modelo de dados**: [data-model.md](./data-model.md)
**Pesquisa**: [research.md](./research.md)

Este guia descreve como validar a implementação quando ela existir. Não contém implementação nem
substitui `tasks.md`.

## Pré-requisitos

- Java 25 + Maven wrapper no `server/`; Node/npm no `client/`.
- Docker/Testcontainers para integração PostgreSQL.
- Key ring de desenvolvimento com chaves `data` e `index` (nunca usar segredo real em fixture).
- Dados sintéticos: usuário `alice.familia`, conta bancária, cartão, transações antigas com acentos,
  uma transferência pareável e uma transação sem categoria.
- Nenhum dado real; screenshots/fixtures sanitizados.

## Gates

```bash
# Backend
cd server
./mvnw verify

# Frontend
cd ../client
npm run verify
npm run format:check
npm run test:e2e
npm run openapi:check

# Screenshots dos estados afetados
npm run screenshots -- --grep "10-transactions|20-reconciliation|30-categories"
```

O `InvoiceIT` fixa o relógio em 25/10/2026 para acompanhar as fixtures datadas; o gate completo deve
ficar sem falhas (`./mvnw verify`).

## 1. Migrations e proveniência

1. Subir PostgreSQL vazio e aplicar as migrations (`V001`–`V028`).
2. Rodar `MigrationIT` em banco vazio e em banco já migrado.
3. Confirmar:
   - `categorization_rule`, `categorization_batch`, `categorization_batch_item`,
     `transaction_search_token` e `transaction_search_index_state` existem;
   - `transaction.category_source` aceita os quatro valores ou `null`;
   - `transaction_correction.new_value_enc` aceita `null` para clear category;
   - `transaction` continua com `unique (user_id, id)` e as FKs compostas.
4. Verificar que o backfill de legado marcou `USER_OVERRIDE` somente para manual/editado:

```sql
select category_source, count(*)
  from transaction
 group by category_source
 order by 1 nulls last;
```

Esperado: importados antigos podem ficar `null` (origem não registrada); nenhuma origem inventada.

## 2. Índice e backfill

1. Subir a aplicação com `delta.search.backfill.enabled=true` (default).
2. Acompanhar o estado:

```sql
select user_id, status, key_version, processed_count, total_count,
       cursor_created_at, lease_until, last_error_code
  from transaction_search_index_state
 order by updated_at desc;
```

3. Durante o backfill, `GET /api/v1/transactions?q=padaria` deve retornar `coverage.status=PARTIAL`
   e a UI deve dizer “busca parcial”, nunca “todo o histórico”.
4. Ao terminar, `status=COMPLETED`, `coverage.status=FULL`, `indexedCount=totalCount`.
5. Pausar/cancelar com `delta.search.backfill.enabled=false` ou shutdown gracioso; confirmar que o lote
   atual termina, o estado fica `PAUSED` e o checkpoint é preservado; reabilitar a flag e confirmar a
   retomada.
6. Interromper o processo no meio, reiniciar e confirmar retomada do checkpoint sem duplicar tokens:

```sql
select count(*) from transaction_search_token;
select count(*) from transaction_search_token
 where key_version = 1;
```

7. Confirmar que logs/métricas não contêm termo, descrição, valor ou HMAC.

## 3. Busca global

Com fixture sintética que tenha uma transação antiga fora da primeira página:

1. Abrir `/transactions`, digitar “padaria” e confirmar que a transação antiga aparece.
2. Testar “PADARIA”, “padária” e “padaria central” (AND); confirmar mesmo conjunto quando aplicável.
3. Testar prefixo `pad` (3+ caracteres) e confirmar que encontra “padaria”; testar `pa` (2) e
   confirmar que não promete prefixo.
4. Combinar período, conta, categoria, tipo, status, origem e faixa de valor; confirmar que todos
   são aplicados no servidor.
5. Testar “sem categoria” e moeda.
6. Recarregar, voltar/avançar e copiar a URL; termo, filtros, contagem e cursor restauram.
7. Sem resultados: estado vazio com termo/filtros; não sugerir “carregar mais”.
8. Parcial: mensagem de cobertura; indisponível: erro acionável, não vazio.
9. Confirmar que busca não retorna transação de outro usuário (teste A/B).

## 4. Correção de categoria e proveniência

1. Abrir o detalhe de uma transação importada; confirmar categoria, origem `PROVIDER` (ou
   `DEFAULT_TAXONOMY`), categoria bruta do provedor, valor/moeda original e efetivos e
   `externalIdMasked` com no máximo 4 caracteres (nunca o ID integral).
2. Alterar a categoria no detalhe/linha; confirmar `USER_OVERRIDE` e histórico com anterior/nova.
3. Limpar a categoria (`clearCategory`); confirmar “Sem categoria” e `USER_OVERRIDE`.
4. Rodar sync/reimportação; confirmar que override/clear sobrevive.
5. Corrigir uma transferência confirmada para categoria de despesa; confirmar recusa
   `CATEGORY_NATURE_CONFLICT`.
6. Abrir o histórico de categoria e reverter uma correção; confirmar nova entrada de auditoria e
   preservação do histórico anterior.
7. Quando houver regra compatível, confirmar que a sugestão (`suggested*`) aparece no detalhe sem ser
   aplicada automaticamente e que nenhuma transação é alterada só por exibir a sugestão.

## 5. Regras locais

1. Criar uma regra a partir de uma correção (“Criar regra”), com matcher `MERCHANT`, categoria e
   prioridade.
2. Confirmar que o nome/condição não aparecem em logs; que a regra só se aplica a novas importações.
3. Criar uma segunda regra conflitante com prioridade maior; confirmar que a ordem
   prioridade/especificidade/antiguidade é explicada.
4. Rodar “Testar em transações”: preview com quantidade/amostra/protegidos; cancelar não altera.
5. Aplicar o preview; confirmar `USER_RULE` e versão no detalhe.
6. Desativar a regra; importar nova transação e confirmar que não é aplicada.
7. Reverter a regra; confirmar que só transações ainda classificadas por ela voltam; override
   manual posterior é preservado.
8. Categoria inativa/condição vazia/regex: confirmar recusa.

## 6. Lotes

1. Selecionar linhas e abrir “Alterar categoria”; confirmar preview com quantidade, amostra, moedas,
   status e protegidos.
2. Cancelar; confirmar 0 alterações.
3. Aplicar; confirmar resultado por item e que transações fora da seleção/filtro não mudaram.
4. Alterar uma transação entre preview e apply; confirmar `BATCH_STALE` e nenhuma alteração.
5. Aplicar novamente com nova prévia e desfazer dentro de 24 h; confirmar reversão.
6. Fazer override manual depois do apply e tentar undo; confirmar que o override é preservado.
7. Testar lote com moedas diferentes; confirmar agrupamento sem soma/conversão.
8. Testar lote acima de 10.000; confirmar `BATCH_TOO_LARGE`.

## 7. Reconciliação

1. Criar/sincronizar um par pendente cujas pernas estejam fora das 100 transações mais recentes.
2. Abrir `/reconciliation`; confirmar frase financeira, valor, contas, datas, diferença e motivo.
3. Expandir “Por que sugerimos?”; confirmar score/versão/critérios recolhidos.
4. Confirmar o par; confirmar que a transferência/pagamento não entra em receita/despesa e que só
   então os totais mudam.
5. Rejeitar outro par; recarregar e confirmar que não volta na mesma versão de critério.
6. Testar perna ausente/moeda diferente; confirmação bloqueada com explicação.
7. Abrir “Abrir transação” e confirmar o drawer via `GET /transactions/{id}`.

## 8. Segurança, rotação e restore

1. Inspecionar o banco e confirmar que `transaction_search_token` só tem IDs, HMAC, tipo/versão e
   timestamps; nenhuma descrição/valor.
2. Confirmar que `provider_category_enc`, `categorization_rule.name_enc` e
   `categorization_rule.matcher_value_enc` são ciphertext e entram no `KeyRotationJob`.
3. Rodar `KeyRotationJob` e confirmar que os novos campos são regravados na versão ativa.
4. Simular rotação de índice com duas versões; confirmar busca durante a transição, estado
   `REBUILDING` e limpeza posterior.
5. Restaurar backup com key ring compatível; confirmar `coverage` e reindexação se versão divergir.
6. Confirmar que logs/erros/exportação não contêm termo, descrição, valor, merchant ou HMAC.

## 9. Acessibilidade e visual

1. Navegar por teclado em busca, filtros, seleção, preview, apply/undo, regras e reconciliação.
2. Rodar axe nos viewports 360, 390, 768, 1024, 1280 e 1440 px.
3. Confirmar foco previsível, labels, `aria-live` de contagem/estado, contraste, alvos de 44 px e
   ausência de dependência exclusiva de cor.
4. Comparar screenshots antes/depois dos estados: busca com resultado, parcial, vazio/erro, detalhe
   com origem, preview de lote, regra e reconciliação; sem dados reais.

## 10. Rollback funcional

1. `delta.search.query-enabled=false`: a busca global desaparece com mensagem explícita; a lista
   continua funcionando; nenhuma busca local silenciosa.
2. `delta.categorization.enabled=false`: correção inline/regras/lotes ficam indisponíveis; dados já
   aplicados permanecem auditados.
3. Parar o backfill; estado/checkpoint permanecem; reiniciar retoma.
4. Nenhuma migration é revertida destrutivamente; tokens podem ser apagados/reconstruídos.
