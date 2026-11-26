# Research: Transações, busca global e categorização rápida

**Feature**: `006-transactions-search-categorization`
**Date**: 2026-11-24
**Baseline**: `specs/002-baseline-inventory/baseline/` (snapshot `a6eef76`, 2026-11-22)
**Current HEAD inspected**: `104fb2f7161160fc4fd2cc1b8de9e05109325545` (F01–F03 aplicadas)
**Unknowns**: nenhum `NEEDS CLARIFICATION` permanece. As 5 clarificações da spec estão refletidas nas
decisões abaixo.

## Escopo da pesquisa

Foram inspecionados, na branch corrente:

- `client/src/features/transactions/pages/TransactionsPage.tsx`, `filters.ts`,
  `TransactionDetailDrawer.tsx`, `CorrectionDialog.tsx`, `TransactionFiltersDrawer.tsx`,
  `Transactions.test.tsx`, `client/src/features/reconciliation/pages/ReconciliationPage.tsx`,
  `ReconciliationPage.test.tsx`, `client/src/lib/query-keys.ts`, `client/src/lib/invalidation.ts`,
  `client/src/lib/api/domains/transactions.ts` e `client/src/lib/api/schema.d.ts`;
- `TransactionController`, `TransactionQueryService`, `TransactionImportService`,
  `ImportCategoryResolver`, `TransactionCorrectionService`, `Transaction`, `TransactionCorrection`,
  `TransactionRepository`, `ManualTransactionService`, `ImportTransactionRules`,
  `CardPaymentCategoryBackfillService`, `SalaryCategoryBackfillService`;
- `IndexHmacService`, `KeyRing`, `CryptoService`, `EncryptedValueReader`, `KeyRotationJob`,
  `KeyRotationRunner`;
- `InternalMatchService`, `InternalMatchDecisionService`, `InternalMatchView`, `InternalMatch`,
  `InternalMatchRepository`, `InternalMatchController`, `InternalMatchIT`;
- `Category`, `CategoryService`, `CategoryKind`, `CategoryTaxonomy`;
- `V001__baseline.sql`, `V018`–`V021`, `MigrationIT`, `IsolationIT`, `QueryBudgetIT`,
  `BackupRestoreIT`, `KeyRotationIT`, `docs/security.md`, `docs/runbooks/key-rotation.md`,
  `docs/runbooks/restore.md`, `docs/review-checklist.md`, `docs/adr/0009...`.

Confirmações relevantes:

- `GET /api/v1/transactions` não tem `q`; a busca textual é local em `TransactionsPage` e há teste
  `Transactions.test.tsx:165` que fixa “busca apenas nos registros carregados”.
- A faixa de valor é aplicada no servidor após decifrar `amount_effective`, varrendo páginas para
  manter cursor/`hasMore` (`TransactionQueryService`).
- `TransactionCorrectionService` já grava categoria e `edited_fields`, mas não registra origem.
- `TransactionImportService`/`ImportCategoryResolver` preservam `hasEdited("category")`, porém a
  categoria bruta do provedor não é persistida.
- `IndexHmacService` já oferece HMAC-SHA-256 com domínio, mas não tem token de busca por usuário nem
  exposição das versões de índice.
- `InternalMatchService` calcula score/critérios determinísticos e a página usa
  `transactionsApi.transactions({limit:100})` + `subtractDecimals` no cliente; pernas fora das 100
  mais recentes ficam “não disponíveis”.
- `transaction` já tem `unique (user_id, id)` e FKs compostas, permitindo projeção com FK
  `(user_id, transaction_id)`.
- `KeyRotationJob` já lista os campos cifrados; novos campos precisam ser adicionados.

## Decisão 1 — Índice cego por usuário, com tokens exatos e prefixos

**Decisão**: criar `transaction_search_token` como projeção derivada, sem entidade JPA, com
`user_id`, `transaction_id`, `field_source` (`EFFECTIVE`/`SOURCE`), `token_kind` (`EXACT`/`PREFIX`),
`token_hmac`, `key_version` e `created_at`. O HMAC usa:

```text
domain = "transaction-search"
value  = userId + "\u001f" + token_normalizado
```

A chave é a chave de índice do `KeyRing`; a linha guarda a versão. Não há coluna de descrição,
merchant ou valor em claro. `merchant` é derivado da descrição normalizada, sem campo novo; a
descrição original só é indexada quando difere da efetiva.

**Rationale**:

- HMAC-SHA-256 é o mecanismo já usado pelo projeto para igualdade/deduplicação e é compatível com
  `INV-FIN-025` e com o `KeyRing`.
- A identidade do usuário dentro do valor impede que o mesmo token de titulares diferentes produza
  o mesmo HMAC, reduzindo correlação cruzada.
- Token exato atende palavras normalizadas; prefixos de 3–20 caracteres atendem a expectativa de
  “prefixo” sem indexar todas as substrings e sem prometer substring arbitrária.
- Separar `field_source` permite pesquisar descrição efetiva e original e apagar/reindexar sem
  ambiguidade.
- A projeção pode ser reconstruída; não é fonte financeira nem precisa de backup lógico próprio.

**Alternativas consideradas**:

- **Coluna `description_text` em claro + `LIKE`**: rejeitada por violar `INV-FIN-025`, `G6` e a
  Constituição IV.
- **Índice trigram em claro**: rejeitada pelo mesmo motivo; trigram sobre HMAC não preserva
  similaridade.
- **HMAC de n-gramas**: rejeitada porque HMAC destrói a relação de prefixo/substring e multiplicaria
  tokens sem entregar busca útil.
- **Serviço externo de busca**: rejeitada por enviar descrição/valor a terceiros e criar dependência
  comercial.
- **Busca apenas no cliente sobre todo o histórico**: rejeitada por exigir carregar/decifrar todo o
  histórico e não escalar para 50.000 transações.
- **Índice global sem `user_id` no HMAC**: rejeitada por permitir correlação entre titulares e
  dificultar o isolamento.

## Decisão 2 — Consulta AND, contagem e cobertura explícita

**Decisão**: `GET /transactions` aceita `q` (até 5 termos, 2–64 caracteres cada, 200 no total),
`prefix` (default `true`), `uncategorized` e `currency`. Cada termo é um `EXISTS` na projeção; termos
combinam com AND. `prefix=true` usa `EXACT` + `PREFIX`; `prefix=false` usa só `EXACT`. A resposta
inclui `total` e `coverage {status, indexedCount, totalCount}`. Sem `q`, o comportamento atual é
preservado e `total`/`coverage` são `null`.

Quando há faixa de valor, o serviço varre candidatos em blocos, decifra o valor efetivo e mantém a
paginação, com teto de 20.000 candidatos; acima disso responde `SEARCH_TOO_BROAD`. A contagem é
exata dentro do teto. A ordenação é `posted_on DESC, id DESC`, a mesma da lista.

**Rationale**:

- AND é previsível, explicável e reduz falsos positivos; não exige frase exata.
- A contagem e a cobertura evitam a promessa enganosa de “todo o histórico” quando o backfill ainda
  não terminou.
- O filtro de valor não pode ser indexado em claro; reutilizar a varredura atual mantém a invariante
  e evita um segundo caminho de cálculo.
- O teto protege a latência e evita varredura ilimitada; o erro é explícito e acionável.

**Alternativas consideradas**:

- **OR entre termos**: rejeitado por ampliar demais o resultado e dificultar relevância.
- **Frase exata/aspas**: rejeitada para o MVP; a semântica mínima é tokens AND.
- **Substring arbitrária**: rejeitada porque o índice HMAC não suporta e a spec não promete.
- **Contagem aproximada**: rejeitada; a UI precisa distinguir resultado de histórico completo.
- **Busca sem teto**: rejeitada por risco de varredura/DoS.

## Decisão 3 — Ciclo de vida síncrono + backfill com lease/checkpoint

**Decisão**: o índice é atualizado na mesma transação financeira nos caminhos de criação/importação/
edição de descrição e exclusão. Remoção na origem mantém tokens porque a linha continua no histórico;
restauração não muda descrição. Exclusões em massa são cobertas por FK cascade. Um backfill separado,
com `transaction_search_index_state` por usuário, processa o histórico em lotes de 500, com lease de
5 min, checkpoint `(created_at,id)`, retomada e cancelamento gracioso. Falha de indexação falha a
mutação (o sync tem retry), em vez de deixar inconsistência silenciosa.

**Rationale**:

- Escrita e índice na mesma transação garantem que uma transação criada já apareça na busca; o teste
  de componente não depende de evento after-commit.
- Backfill fora da migration evita bloquear o deploy e permite retomada após restart.
- Lease em banco permite múltiplos workers sem processar o mesmo usuário; `FOR UPDATE SKIP LOCKED` é
  compatível com o padrão de fila existente sem reescrevê-la.
- FK cascade cobre exclusões de conexão/conta sem lógica adicional.
- Falhar a mutação em erro de índice é preferível a prometer busca incompleta sem sinal; o retry do
  sync e o backfill reparam.

**Alternativas consideradas**:

- **Trigger PostgreSQL**: rejeitado; o banco não tem as chaves HMAC nem o texto claro.
- **Evento after-commit**: rejeitado para escrita porque complica testes e permite janela de
  inconsistência; pode ser usado apenas como repair futuro.
- **Backfill na migration**: rejeitado por bloquear deploy, não ser cancelável e misturar schema com
  dados.
- **Recalcular tudo a cada busca**: rejeitado por latência e custo.
- **Fila de sync**: rejeitada para não reescrever a fila existente (`G1`).

## Decisão 4 — Rotação e restore multi-versão

**Decisão**: `IndexHmacService` expõe as versões de índice disponíveis. Durante rotação, a consulta
aceita `key_version` ativo + versões anteriores ainda presentes (limite 3); o backfill muda o estado
para `REBUILDING`, reindexa com a versão ativa e só depois remove tokens antigos. Após restore, o
serviço valida `key_version`/estado; se o key ring ou a versão não coincidir, reconstrói antes de
declarar `FULL`.

**Rationale**:

- A rotação não pode deixar uma janela em que transações antigas desapareçam da busca.
- A versão na linha permite saber o que ainda precisa ser reindexado sem decifrar nada.
- Restore de banco e key ring são operações separadas; sem validação, tokens podem apontar para uma
  chave ausente ou versão antiga.
- O limite de 3 versões evita explosão de `EXISTS`; acima disso, a busca retorna estado de rebuild.

**Alternativas consideradas**:

- **Só versão ativa**: rejeitada; perde resultados durante a rotação.
- **Reindexar tudo na migration**: rejeitado; bloqueia e não é retomável.
- **Confiar no restore sem validar**: rejeitado; pode produzir busca vazia enganosa.
- **Recalcular HMAC de todas as versões sem limite**: rejeitado por custo/abuso.

## Decisão 5 — Proveniência de categoria e legado explícito

**Decisão**: adicionar `category_source` (`PROVIDER`, `DEFAULT_TAXONOMY`, `USER_RULE`,
`USER_OVERRIDE`), `category_rule_id`, `category_rule_version` e `provider_category_enc` em
`transaction`. Precedência `USER_OVERRIDE > USER_RULE > PROVIDER > DEFAULT_TAXONOMY`. A categoria bruta
do provedor é cifrada e preservada; a correção manual limpa regra/versão; a importação preserva
override/rule; clear category vira `USER_OVERRIDE` com `category_id=null`. A migration marca
`USER_OVERRIDE` somente quando `source=MANUAL` ou `edited_fields` contém `category`; importados não
editados permanecem `null` e a UI mostra “Origem não registrada (histórico)”.

**Rationale**:

- A origem é necessária para explicar a classificação e para a precedência; sem ela, uma regra ou
  override não pode ser revertido com segurança.
- Preservar a categoria bruta do provedor atende `INV-FIN-007` e permite auditoria sem inventar
  dados.
- Marcar legado como `null` é mais correto do que atribuir `PROVIDER`/`DEFAULT_TAXONOMY` sem
  evidência; a UI explicita a lacuna.
- `clearCategory` precisa ser distinto de “campo ausente” na correção, senão o usuário não consegue
  voltar a “sem categoria”.

**Alternativas consideradas**:

- **Default `PROVIDER` para todo legado**: rejeitado por fabricar evidência.
- **Não preservar categoria bruta**: rejeitado; auditoria e explicação ficariam incompletas.
- **Origem só no histórico de correção**: rejeitado; a lista/detalhe precisam da origem atual.
- **Categoria como texto claro**: rejeitado; a categoria bruta pode conter descrição do provedor.

## Decisão 6 — Regras locais determinísticas, sem regex e com versão

**Decisão**: `categorization_rule` com nome/condição cifrados, `matcher_kind`
(`MERCHANT`/`TOKEN`/`PHRASE`), conta/tipo opcionais, prioridade, especificidade, `definition_version`,
ativa/inativa e exclusão lógica. Nenhuma regex. `MERCHANT` usa a frase derivada após prefixos
genéricos; `TOKEN` exige token exato; `PHRASE` exige frase contígua. Ordem:
`priority DESC`, `specificity DESC`, `created_at ASC`, `id ASC`. Regras novas afetam novas
importações; aplicação retroativa exige preview/dry-run. Edição semântica incrementa
`definition_version`; transações já classificadas guardam a versão aplicada e o detalhe avisa se a
regra mudou.

**Rationale**:

- A semântica é explicável e testável; regex abriria complexidade, custo e risco de ReDoS.
- Prioridade + especificidade + antiguidade resolve conflitos de forma determinística.
- Versão evita que a edição de uma regra torne a classificação antiga inexplicável.
- Preview/dry-run e override manual protegem o usuário de reclassificação em massa.

**Alternativas consideradas**:

- **Regex livre**: rejeitada por complexidade/abuso e por não ser necessária ao caso de uso.
- **IA/enrichment externo**: rejeitado pela spec e pela Constituição.
- **Aplicar automaticamente a todo o histórico**: rejeitado; viola explicação/reversão.
- **Regra imutável após o primeiro uso**: rejeitada; impedia ajuste de prioridade/nome; a versão
  resolve sem perder auditabilidade.

## Decisão 7 — Lote persistido com preview exato, stale detection e undo

**Decisão**: `categorization_batch` + `categorization_batch_item` persistem o conjunto exibido, com
`expected_version`, categoria/origem anteriores, resultado por item, `expires_at` de 30 min e
`undo_expires_at` de 24 h. Modos `SIMILAR`, `SELECTION`, `ALL_FILTER`, `RULE`; até 10.000 candidatos.
Preview não altera nada. Apply valida versão de todos os itens; divergência → `BATCH_STALE`, nenhuma
alteração. Depois aplica por registro, grava correção com origem `BATCH` e resultado explícito.
Undo reverte somente itens que ainda estão no valor/versão aplicados; overrides/regras posteriores são
preservados.

**Rationale**:

- Persistir os itens é a única forma de garantir que o conjunto aplicado é exatamente o exibido,
  mesmo com filtros/paginação e dados concorrentes.
- `expected_version` detecta alterações entre preview e apply sem confiar no cliente.
- Aplicação por registro evita bloquear todo o lote por uma falha isolada, mas nunca mascara sucesso
  parcial.
- Undo por item respeita a decisão posterior do usuário.

**Alternativas consideradas**:

- **Preview stateless e reexecutar a consulta no apply**: rejeitada; o conjunto pode mudar e não há
  como provar “exatamente o exibido”.
- **Tudo-ou-nada**: rejeitada por bloquear lotes grandes com uma falha isolada e por não combinar com
  o requisito de resultado por transação.
- **Guardar apenas IDs no cliente**: rejeitada; o servidor precisa validar escopo/estado e o cliente
  não é autoridade.
- **Undo global sem checar alterações posteriores**: rejeitada; sobrescreveria override manual.

## Decisão 8 — Reconciliação: mesmos critérios, apresentação financeira e diferença no backend

**Decisão**: preservar `InternalMatchService.CRITERIA_VERSION` e os parâmetros atuais (contas
distintas, sinais opostos, mesma moeda, tolerância `max(R$ 0,01; 0,5% do maior valor)`, ±3 dias para
transferência/±7 para cartão, lookback 366 dias, score 50/30/20, limiar 80, nome só como desempate).
Adicionar `debit`/`credit` (`InternalMatchLeg`), `differenceAmount` e `differenceDays` ao
`InternalMatchView`. A UI usa esses campos; score/versão vão para “Por que sugerimos?”. Confirmação e
rejeição continuam em `InternalMatchDecisionService`, sem automação.

**Rationale**:

- Alterar critérios nesta feature misturaria a apresentação com regra financeira e quebraria os
  testes de `InternalMatchIT`.
- `differenceAmount` é dinheiro; a autoridade deve ser o backend (`Princípio XI`), não
  `subtractDecimals` no cliente.
- As pernas na resposta eliminam a dependência das 100 transações mais recentes e o estado “não
  disponível” falso.
- A fila em linguagem financeira reduz carga cognitiva sem esconder a decisão.

**Alternativas consideradas**:

- **Recalibrar tolerância/score**: rejeitado; exige nova feature e novos testes de regra financeira.
- **Carregar transações por ID no cliente**: rejeitado; N+1 e ainda depende de múltiplas chamadas.
- **Mostrar score como número principal**: rejeitado; a spec pede linguagem financeira e disclosure.
- **Auto-confirmar por nome/score**: rejeitado pela Constituição e pela spec.

## Decisão 9 — Segurança, leakage residual e limites

**Decisão**: o threat model do ADR-0010 aceita explicitamente o vazamento residual de um índice cego:
igualdade de tokens, frequência, comprimento/padrões de token e correlação entre campos indexados.
Mitigações: HMAC por usuário/contexto/versão, key ring externo, sem texto claro, rate limit, limites
de termos/varredura, logs sanitizados, sem promessa de conhecimento zero. O índice não protege contra
um atacante que controle backend + chaves; protege o dump sem key ring.

**Rationale**:

- É a promessa que o produto pode cumprir, coerente com `docs/security.md` e `INV-FIN-025`.
- O vazamento de frequência é inevitável em índice de igualdade; documentá-lo é requisito da spec.
- A chave por usuário reduz correlação; limites reduzem abuso e inferência por consulta.

**Alternativas consideradas**:

- **Padding/truncamento/ruído**: rejeitados nesta fase por custo/complexidade; a spec aprovou a
  abordagem mais simples (Q1).
- **Zero knowledge**: rejeitado; o backend decifra para operar.
- **Sem índice**: rejeitado; inviabiliza busca global com latência previsível.

## Decisão 10 — Contrato, UI e rollout incremental

**Decisão**: extensões aditivas no OpenAPI; `TransactionPage` ganha `total`/`coverage`; `Transaction`
ganha proveniência; `InternalMatch` ganha pernas/diferença; novas operações de detalhe, histórico,
regras e lotes. A UI mantém a URL como fonte de verdade da busca/filtros, sem busca local silenciosa.
Rollout em etapas: ADR + migrations → dual-write/backfill → busca global (com cobertura) → regras/lotes
→ reconciliação. Flags `delta.search.query-enabled` e `delta.categorization.enabled` permitem rollback
funcional sem migration.

**Rationale**:

- Extensões aditivas preservam consumidores existentes e `openapi:check`.
- A URL preserva deep links/back-forward e permite restaurar a busca.
- O rollout separa risco de índice do risco de automação de categoria.
- Flags e migrações aditivas tornam o rollback operacional simples.

**Alternativas consideradas**:

- **Novo endpoint `/transactions/search`**: rejeitado; duplicaria filtros/paginação e criaria dois
  contratos concorrentes.
- **Substituir a lista por busca apenas no cliente**: rejeitado; não escala e não cumpre a spec.
- **Big-bang de regras/lotes**: rejeitado; aumenta o raio de impacto.

## Riscos de pesquisa e pontos de atenção

- O volume de tokens de prefixo precisa ser medido com 10.000 e 50.000 transações; se necessário,
  reduzir `max-prefix-length` ou limitar prefixos a termos ≥4.
- A extração de merchant é heurística; a UI deve mostrar o critério e a regra, nunca prometer
  “estabelecimento oficial”.
- O legado sem origem é uma lacuna intencional; não preencher com suposição.
- A indexação síncrona aumenta o custo de importação; medir o tempo de batch e considerar inserção
  JDBC em lote (já prevista) sem alterar o pipeline.
- A rotação de índice continua manual; o runbook deve ser atualizado e testado com restore.
- `RISK-001`/`RISK-006` permanecem abertos; a F04 não altera vínculos de reembolso.

## Conclusão

As decisões acima resolvem todos os pontos de pesquisa sem `NEEDS CLARIFICATION`: semântica de busca,
modelo cego e leakage, ciclo de vida/backfill/rotação/restore, precedência, regras, lotes,
reconciliação, contrato e rollout. O desenho preserva os fatos da baseline e as invariantes
financeiras, e deixa a implementação detalhada para `tasks.md`.
