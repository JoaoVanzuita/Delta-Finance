# Implementation Plan: Transações, busca global e categorização rápida

**Branch**: `006-transactions-search-categorization` | **Date**: 2026-11-24 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/006-transactions-search-categorization/spec.md`

**Baseline**: snapshot de 2026-11-22 (`a6eef76310483596b8be504a909191811ec31b50`), com delta de
F01–F03 conferido no HEAD `104fb2f7161160fc4fd2cc1b8de9e05109325545` (2026-11-24). O contrato
corrente tem 65 paths/88 operações e as migrations vão até `V021`.

## Summary

A F04 transforma a lista de transações na área operacional do histórico: busca textual global no
backend, filtros combináveis, correção de categoria no contexto da transação, regras locais
determinísticas, ações em lote com preview/undo e reconciliação como fila de exceções em linguagem
financeira.

A busca é implementada como uma **projeção de tokens HMAC por usuário** (`transaction_search_token`),
sem persistir descrição, merchant ou valor em texto puro. O índice suporta tokens completos e
prefixos, usa a versão da chave de índice existente e é mantido de forma síncrona nos caminhos de
criação, importação, edição e exclusão. Um backfill em lotes, com lease e checkpoint por usuário,
constrói o histórico existente e expõe cobertura `FULL`, `PARTIAL`, `REBUILDING`, `UNKNOWN` ou
`UNAVAILABLE`; a UI nunca apresenta resultado parcial como histórico completo.

Categorização ganha origem explícita (`PROVIDER`, `DEFAULT_TAXONOMY`, `USER_RULE`, `USER_OVERRIDE`),
preservação da categoria bruta do provedor, regras locais determinísticas (sem regex, IA ou serviço
externo) e lotes persistidos com preview, aplicação por registro e undo de 24 horas. A reconciliação
reutiliza `InternalMatchService` e `InternalMatchDecisionService`, preserva critérios/score atuais,
move a diferença monetária para o backend e mantém confirmação/rejeição exclusivamente humanas.

### Baseline IDs e guardrails usados neste plano

| ID | Onde entra |
| --- | --- |
| `INV-005` | §1/§3/§4: evolução de `TransactionQueryService`, `TransactionImportService` e `TransactionCorrectionService`; dedup e idempotência preservados |
| `INV-006` | §2/§3: taxonomia/categorias ativas reutilizadas, sem taxonomia paralela |
| `INV-010` | §5: sugestão/confirmar/rejeitar de `InternalMatchService`/`InternalMatchDecisionService` |
| `INV-022` | §7: `TransactionsPage`, filtros, detalhe, correção e entrada manual |
| `INV-031` | §6: contrato OpenAPI aditivo e `schema.d.ts`; snapshot 64/87, corrente 65/88 |
| `INV-FIN-001` | §3/§4: apenas categoria/origem; valores, sinais e moedas intactos |
| `INV-FIN-003` | §2/§3/§4/§5: transferência/pagamento fora de receita/despesa; `CategoryNatureGuard` |
| `INV-FIN-004` | §4/§5/§8: categoria continua a projeção de relatórios; busca não altera totais |
| `INV-FIN-005`/`RISK-001`/`RISK-006` | §3/§4/§8: vínculo de reembolso/estorno preservado; lacuna não corrigida |
| `INV-FIN-006` | §1/§3/§4: `PENDING`/`SOURCE_REMOVED` visíveis mas fora dos totais; lote não muda status |
| `INV-FIN-007` | §2/§3/§4: `USER_OVERRIDE` prevalece sobre importação, regra e lote |
| `INV-FIN-008` | §1/§3/§4/§8: reindexação/reprocessamento idempotentes |
| `INV-FIN-015` | §1–§5/§8: todas as leituras/mutações escopadas por `user_id` da sessão |
| `INV-FIN-016`/`RISK-005` | §1/§4/§5: moeda explícita, sem conversão/soma |
| `INV-FIN-025`/`INV-FIN-026` | §1/§2/§8: HMAC/AES, sem texto claro, logs sanitizados |
| `FLOW-RECONCILE` | §5: job mensal/fila/janela de 12 meses não reescritos |
| `RISK-004` | §4/§5/§8: `FinalInvoiceIT` e projeção de relatórios como regressão |
| `G4`–`G9` | §6/§8: migrations aditivas, isolamento, dados, OpenAPI, evidência e snapshot datado |

## Technical Context

**Language/Version**: Java 25 + Spring Boot 4.1.2 no servidor; TypeScript 6.0.3 + React 19.3 no
cliente.

**Primary Dependencies**: Spring MVC, Spring Data JPA, Flyway, PostgreSQL, Testcontainers, JUnit 5,
ArchUnit, JdbcTemplate; React Router 8.5, TanStack Query 5.104, Vite 8.3, Tailwind 4.3, Vitest,
Testing Library, axe e Playwright 1.63.

**Storage**: PostgreSQL. Seis migrations aditivas previstas, a partir do próximo número livre
`V022` (`V022`–`V028`): regras de categorização, proveniência de categoria, lotes, índice de
busca/estado de backfill, convergência do lote (versão da regra e motivo auditável) e versão
aplicada por item de lote. Nenhuma
migration aplicada (`V001`–`V021`) será editada. Nenhuma descrição, merchant,
valor ou termo será persistido em texto puro.

**Testing**: `cd server && ./mvnw verify` (incluindo `MigrationIT`, `ModuleBoundaryTest`, `IsolationIT`,
`FinalIsolationIT`, `QueryBudgetIT`, `BackupRestoreIT`, `KeyRotationIT` e novos ITs de busca/regras/
lote); `cd client && npm run verify && npm run format:check && npm run test:e2e && npm run openapi:check`;
harness de screenshots para os estados afetados.

**Target Platform**: aplicação web responsiva self-hosted/LAN, navegadores modernos, desktop, tablet
e mobile, temas claro/escuro.

**Project Type**: aplicação web monorepo com `client/` React e `server/` Spring Boot.

**Performance Goals**:

- busca com até 3 termos: primeira página em até 1 s para 95% dos casos em histórico de 10.000
  transações; alvo operacional de até 50.000 transações por usuário;
- índice com até 5 termos, 64 caracteres por termo, prefixo a partir de 3 caracteres e no máximo 20
  caracteres de prefixo indexado;
- preview de lote com até 10.000 candidatos em até 2 s; acima disso, resposta `BATCH_TOO_LARGE` com
  orientação para refinar;
- backfill em lotes de 500, com lease de 5 min, retomável e observável, sem bloquear a lista;
- nenhuma consulta N+1 na montagem da página; categorias carregadas em lote para o assembler.

**Constraints**: preservar `user_id` da sessão em toda leitura/mutação; não criar texto puro para
busca; não usar IA/enrichment externo; não reescrever importação, fila, scheduler, faturas ou
reconciliação; não recalcular dinheiro no cliente; preservar `PENDING`, `SOURCE_REMOVED`,
transferências, reembolsos, multi-moeda e `INV-FIN-*`; atualizar OpenAPI e `schema.d.ts` juntos;
`G4`–`G9`, `RISK-001`, `RISK-004`, `RISK-005` e `RISK-006`.

**Scale/Scope**: até 50.000 transações por usuário; até 200 regras ativas por usuário; até 10.000
itens por preview de lote; undo de 24 h; preview válido por 30 min; até 2 versões de chave de índice
em consulta durante rotação; 5 termos por busca.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio / gate | Status | Evidência / decisão |
| --- | --- | --- |
| I. Integridade Financeira | PASS | Busca é leitura; correção, lote e regra alteram somente categoria/origem. Valores, sinais, moedas, datas, status e vínculos permanecem intactos. `Money`/`BigDecimal` continuam no backend. |
| II. Não Duplicação Econômica | PASS | Transferência/pagamento de fatura não viram receita/despesa; `CategoryNatureGuard` impede categoria incompatível. Nenhum valor é criado ou duplicado. |
| III. Isolamento por Usuário | PASS | `user_id` vem de `AuthenticatedUser`; token, regra, lote, histórico e reconciliação são escopados. Testes de dois usuários cobrem busca, preview, apply, undo, regras e fila. |
| IV. Proteção Criptográfica e Segredos | PASS | Tokens HMAC-SHA-256 por usuário, contexto e versão de chave; descrição/valor nunca em claro; categoria do provedor e condições de regra cifradas; key ring externo; ADR antes do backfill; vazamento residual documentado. |
| V. Arquitetura Modular | PASS | Mudanças em `transactions` (application/api/domain), `reconciliation` e `shared/crypto`; controllers finos; sem repository em controller; `ModuleBoundaryTest` deve passar. |
| VI. Persistência Imutável e Evolutiva | PASS | `V022`–`V028` aditivas, testadas em banco vazio e migrado; nenhuma migration aplicada é editada; `MigrationIT` cobre constraints, backfill de proveniência, a versão da regra/motivo do lote e a versão aplicada do undo. |
| VII. Contrato OpenAPI | PASS | Extensões aditivas em `GET /transactions`, `TransactionPage`, `Transaction`, `InternalMatch`; novas operações de detalhe, histórico, regras e lotes; `openapi.yaml`, `schema.d.ts` e `openapi:check` juntos. |
| VIII. Reuso e Evolução Incremental | PASS | Reutiliza `TransactionQueryService`, `TransactionCorrectionService`, `TransactionImportService`, `ImportCategoryResolver`, `CategoryService`, `InternalMatchService`, `InternalMatchDecisionService`, `IndexHmacService`, `CryptoService` e `EncryptedValueReader`. Não reescreve importação/fila/faturas. |
| IX. Integração Bancária com Semântica de Atualização | PASS | Nenhuma chamada Pluggy nova; categoria bruta vem do payload já importado. A tela continua distinguindo provedor, Delta e banco. Nenhum dado mock é apresentado como real. |
| X. Automação Explicável, Auditável e Reversível | PASS | Regras determinísticas, prioridade/especificidade/antiguidade, dry-run, preview, desativação/reversão, auditoria sanitizada e override manual acima de tudo. Lote idempotente e reversível. |
| XI. Backend como Autoridade de Cálculo | PASS | Busca, contagem, cobertura, diferença de reconciliação, preview, conflitos e aplicação são decididos no backend. O cliente apenas formata e coleta intenções. |
| XII. UX, Acessibilidade e Baixa Carga Cognitiva | PASS | Busca como campo principal, filtros comuns visíveis, preview antes do lote, score sob “Por que sugerimos?”, uma CTA por contexto, WCAG 2.1 AA, teclado e 44 px. |
| XIII. Testes como Parte da Implementação | PASS | ITs de busca, backfill, rotação, restore, regras, lote, proveniência, isolamento, migração e regressão financeira; testes de componente/E2E/axe/teclado e screenshots. |
| XIV. Observabilidade sem Vazamento | PASS | Logs/métricas do backfill usam contagens, status, duração e IDs internos; nunca termo, descrição, valor, merchant ou token HMAC. Auditoria registra quem/quando/operação/resultado. |
| XV. Documentação, ADRs e Evidência | PASS | ADR-0010 (índice cego), ADR-0011 (precedência/regras/lotes), atualização de `docs/security.md`, runbooks de índice/rotação/restore, contratos e quickstart na mesma entrega. |
| Portão financeiro | PASS | Nenhum total muda por busca; categoria de transferência/pagamento é protegida; `PENDING`/`SOURCE_REMOVED` fora dos totais; reembolso/estorno não perdem vínculo; multi-moeda não é somada; match só altera totais após confirmação; reprocessar é idempotente. |
| Portão de integração bancária | PASS (não afetado) | A F04 não altera credenciais, itemIds, sync, retry, cobertura ou consentimento; a importação existente continua a fonte de dados. |
| Stack e restrições adicionais | PASS | Java/Spring/PostgreSQL/Flyway e React/TypeScript/Vite/Tailwind preservados; sem pagamento, recomendação ou serviço externo. |
| Portões de qualidade | PASS | `./mvnw verify` (357 testes, 0 falhas), `npm run verify`, `format:check`, `test:e2e`, `openapi:check`, screenshots e axe; `InvoiceIT` usa relógio fixo para não depender do calendário real. |

**Constitution Check pós-design**: PASS — o desenho adiciona somente projeções e metadados
auditáveis, mantém o backend como autoridade, não altera valores/status/vínculos financeiros e não
introduz texto puro. Não há violação que exija `Complexity Tracking`.

## Project Structure

### Documentation (this feature)

```text
specs/006-transactions-search-categorization/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── transactions-search.md
│   ├── transactions-page.md
│   ├── categorization.md
│   └── reconciliation.md
├── checklists/
│   └── requirements.md
└── tasks.md              # criado depois por /speckit.tasks
```

### Source Code (repository root)

```text
server/src/main/java/com/deltafinance/
├── transactions/
│   ├── api/
│   │   ├── TransactionController.java          # q, prefix, uncategorized, currency, GET /{id}
│   │   ├── TransactionPageResponse.java        # total, coverage
│   │   ├── CategorizationRuleController.java   # CRUD, preview, revert
│   │   └── CategoryBatchController.java        # preview, items, apply, undo
│   ├── application/
│   │   ├── TransactionSearchQueryService.java  # consulta global, contagem, cobertura
│   │   ├── TransactionSearchIndexService.java  # tokens exatos/prefixo, reindex/delete
│   │   ├── SearchTextNormalizer.java           # NFKC, acentos, tokens, merchant
│   │   ├── SearchIndexBackfillService.java     # lotes, lease, checkpoint
│   │   ├── SearchIndexStateService.java        # cobertura e estado por usuário
│   │   ├── TransactionSearchTokenStore.java    # JDBC batch insert/delete/lookup
│   │   ├── TransactionViewAssembler.java       # view em lote, sem N+1
│   │   ├── LocalCategorizationService.java     # precedência e regras no import
│   │   ├── CategorizationRuleService.java      # CRUD, dry-run, apply, revert
│   │   ├── CategoryBatchService.java           # preview, apply, undo
│   │   ├── CategoryNatureGuard.java            # transferência/pagamento
│   │   └── TransactionCorrectionService.java   # origem, clear category, histórico
│   ├── domain/
│   │   ├── CategorySource.java
│   │   ├── CategorizationRule.java
│   │   ├── CategorizationRuleRepository.java
│   │   ├── CategorizationBatch.java
│   │   ├── CategorizationBatchItem.java
│   │   └── Transaction.java                    # providerCategory, source, rule
│   └── config/
│       ├── SearchProperties.java               # limites, backfill, flags
│       └── SearchBackfillScheduler.java        # @Scheduled, lease/checkpoint
├── reconciliation/
│   ├── application/InternalMatchService.java   # legs, diferença no backend
│   └── application/InternalMatchView.java      # debit/credit/difference
├── shared/crypto/
│   ├── IndexHmacService.java                   # searchToken(user, versão, token)
│   ├── KeyRing.java                            # versões de índice
│   └── KeyRotationJob.java                     # novos campos cifrados
└── categories/application/CategoryService.java # reassociação com proveniência

client/src/
├── features/transactions/
│   ├── pages/TransactionsPage.tsx              # busca global, filtros, seleção, estados
│   ├── components/
│   │   ├── TransactionRow.tsx                  # linha + checkbox + edição rápida
│   │   ├── TransactionDetailDrawer.tsx         # origem, provedor, histórico
│   │   ├── CategoryQuickEdit.tsx               # correção sem navegar
│   │   ├── BatchToolbar.tsx
│   │   ├── BatchPreviewDialog.tsx
│   │   └── CorrectionDialog.tsx
│   ├── filters.ts                              # q, prefix, uncategorized, currency
│   └── __tests__/
├── features/categorization/
│   ├── pages/CategorizationRulesPage.tsx       # /categories/rules
│   ├── components/RuleFormDialog.tsx
│   ├── components/RulePreviewDialog.tsx
│   └── __tests__/
├── features/reconciliation/pages/ReconciliationPage.tsx
├── lib/api/domains/transactions.ts
├── lib/api/domains/categorization.ts
├── lib/query-keys.ts
├── lib/invalidation.ts
└── app/router.tsx                              # rota /categories/rules

server/src/test/java/com/deltafinance/
├── integration/TransactionSearchIT.java
├── integration/SearchIndexBackfillIT.java
├── integration/SearchIndexRotationIT.java
├── integration/TransactionCategoryProvenanceIT.java
├── integration/CategorizationRuleIT.java
├── integration/CategorizationBatchIT.java
├── integration/InternalMatchIT.java             # estendido
├── integration/IsolationIT.java                 # estendido
├── integration/FinalIsolationIT.java            # estendido
├── integration/QueryBudgetIT.java               # busca
├── integration/MigrationIT.java                 # V022–V028
├── integration/BackupRestoreIT.java             # índice após restore
└── integration/KeyRotationIT.java               # novos campos cifrados

client/e2e/
├── transactions-search.spec.ts
├── categorization.spec.ts
├── reconciliation.spec.ts
└── a11y-app.spec.ts
```

**Structure Decision**: manter o monorepo e o módulo `transactions` como dono de busca, regras e
lotes; `reconciliation` continua dono das decisões de movimento interno. Não criar um módulo novo
para evitar ciclo `transactions ↔ categorization`. O frontend mantém `transactions` como feature
operacional e adiciona `categorization` apenas para a página de regras, acessível a partir de
Categorias, sem novo destino de navegação.

## Detailed Design

### 1. Busca global e índice cego

#### 1.1 Schema

Nova projeção `transaction_search_token` (sem entidade JPA; escrita/leitura por JDBC em lote):

| Campo | Tipo | Regra |
| --- | --- | --- |
| `id` | uuid | PK |
| `user_id` | uuid | NOT NULL; `user_id` da sessão, nunca do payload |
| `transaction_id` | uuid | NOT NULL |
| `field_source` | varchar(16) | `EFFECTIVE` ou `SOURCE` |
| `token_kind` | varchar(8) | `EXACT` ou `PREFIX` |
| `token_hmac` | bytea | HMAC-SHA-256 do token normalizado sob segredo |
| `key_version` | integer | Versão da chave de índice usada no HMAC |
| `created_at` | timestamptz | Criação da linha |

Constraints/indexes:

- `unique (user_id, transaction_id, field_source, token_kind, token_hmac, key_version)`;
- FK `(user_id, transaction_id)` → `transaction(user_id, id) ON DELETE CASCADE`;
- índice de consulta `(user_id, key_version, token_kind, token_hmac, transaction_id)`;
- índice de manutenção `(user_id, transaction_id)`.

Nova tabela `transaction_search_index_state`, uma linha por usuário:

| Campo | Tipo | Regra |
| --- | --- | --- |
| `user_id` | uuid | PK |
| `status` | varchar(16) | `PENDING`, `RUNNING`, `PAUSED`, `COMPLETED`, `REBUILDING`, `DEGRADED`, `FAILED` |
| `key_version` | integer | Versão alvo do backfill |
| `cursor_created_at` | timestamptz | Checkpoint |
| `cursor_id` | uuid | Checkpoint |
| `processed_count` | bigint | Linhas indexadas |
| `total_count` | bigint | Snapshot para progresso |
| `lease_owner` | varchar(64) | Worker |
| `lease_until` | timestamptz | Lease de 5 min |
| `last_error_code` | varchar(64) | Código sanitizado |
| `started_at`, `completed_at`, `updated_at` | timestamptz | Operação |
| `version` | bigint | Optimistic lock |

#### 1.2 Normalização e tokens

`SearchTextNormalizer` é a única fonte de normalização:

1. NFKC, `Locale.ROOT`, minúsculas, remoção de acentos (`Normalizer` + `\p{M}`), pontuação e
   separadores convertidos em espaço, espaços colapsados.
2. Tokens alfanuméricos de 2 a 64 caracteres. Tokens de 1 caractere são recusados na consulta com
   `SEARCH_TERM_TOO_SHORT`; não são indexados para reduzir ruído.
3. `EXACT`: token completo.
4. `PREFIX`: prefixos de 3 até `min(20, comprimento do token)`, sem incluir o token completo (esse já
   é `EXACT`).
5. `merchant` é derivado da descrição normalizada, sem campo em texto puro: remove prefixos genéricos
   (`pix`, `ted`, `doc`, `compra`, `pagamento`, `enviado`, `recebido`, `débito`, `crédito`, `cartão`,
   `fatura`, `transferência`) e usa a frase restante; é usado apenas por regras, não por uma coluna
   nova.
6. Descrição efetiva é sempre indexada. Descrição original só é indexada quando difere da efetiva e
   está disponível ao usuário.

HMAC:

```text
domain = "transaction-search"
value  = user_id + "\u001f" + token_normalizado
key    = chave de índice da versão armazenada
```

A identidade do usuário no valor impede correlação entre titulares. `IndexHmacService` ganha
`searchToken(UUID userId, int keyVersion, String token)` e expõe as versões de índice disponíveis.
O `key_version` fica em cada linha para permitir rotação e consulta multi-versão.

#### 1.3 Consulta

`GET /api/v1/transactions` ganha `q`, `prefix` (default `true`), `uncategorized` e `currency`.
`q` é dividido em até 5 termos; cada termo tem 2–64 caracteres e a consulta total até 200 caracteres.
Termos são combinados com AND. `prefix=true` usa `EXACT` do termo e `PREFIX` do mesmo HMAC; `prefix=false`
usa somente `EXACT`.

O `TransactionSearchQueryService`:

1. valida `user_id`, termos, filtros e moeda;
2. monta `EXISTS` por termo/versão sobre `transaction_search_token`, sempre com `t.user_id = :userId`;
3. aplica filtros estruturados no `transaction` (período, conta, categoria/`uncategorized`, tipo,
   status, origem, moeda);
4. ordena por `posted_on DESC, id DESC` e pagina por cursor;
5. retorna `total` e `coverage` junto da página;
6. para `minAmount`/`maxAmount`, varre candidatos em blocos, decifra `amount_effective` e mantém
   `hasMore`/`nextCursor`; a varredura tem teto configurável (padrão 20.000) e retorna
   `SEARCH_TOO_BROAD` acima dele;
7. não usa `LIKE` em texto claro, não carrega todo o histórico em memória e não faz N+1 de categoria:
   `TransactionViewAssembler` carrega categorias e regras da página em lote.

`TransactionPageResponse` ganha:

| Campo | Tipo | Semântica |
| --- | --- | --- |
| `total` | integer? | Contagem de resultados; `null` fora de busca |
| `coverage` | objeto? | `{status, indexedCount, totalCount}`; `null` fora de busca |

`coverage.status`:

- `FULL`: backfill concluído na versão ativa, sem tokens antigos pendentes e com a contagem final de
  transações igual ao total atual; usuário sem transações também é `FULL` com `indexedCount=0` e
  `totalCount=0`;
- `PARTIAL`: backfill pendente/em andamento/pausado/degradado ou `processed_count < total_count`;
- `REBUILDING`: nova versão de chave em reindexação;
- `UNKNOWN`: usuário com transações e sem estado de índice conhecido; não afirmar cobertura;
- `UNAVAILABLE`: índice falhou e não há tokens utilizáveis; a lista mostra erro acionável, não vazio.

`indexedCount`/`totalCount` são contagens de transações, nunca de tokens HMAC. O `totalCount` é
recalculado no início de cada lote; se novas transações chegarem durante o backfill, a cobertura
permanece `PARTIAL` até uma verificação final que confirme `processed_count == total_count` atual.

A UI só usa “todo o histórico” quando `FULL`; caso contrário mostra “busca parcial” com contagem
indexada/total e nunca cai silenciosamente para busca local.

#### 1.4 Ciclo de vida do índice

| Evento | Ação |
| --- | --- |
| Criação manual | `reindex` síncrono na mesma transação, após salvar |
| Importação nova/atualizada com descrição efetiva ou original alterada | `reindex` síncrono após salvar; sem alteração de nenhuma das descrições, não reescreve |
| Correção de descrição | `reindex` após salvar a correção |
| Remoção na origem | Tokens mantidos; a linha continua pesquisável no histórico |
| Restauração na origem | `reindex` idempotente após salvar; a descrição não mudou, mas o caminho atualiza o índice e garante consistência |
| Exclusão manual/definitiva | `deleteByTransaction` na mesma transação; FK cascade cobre exclusões em massa |
| Conexão excluída | FK cascade em `transaction` remove tokens |
| Rotação de chave de índice | Backfill reindexa; consulta usa versões ativas + anteriores |
| Restore de backup | Verifica `key_version`/estado; reindexa se incompatível; cobertura parcial até concluir |
| Falha de indexação | A mutação financeira falha e pode ser repetida (sync tem retry); estado não fica silenciosamente inconsistente |

O índice é atualizado por chamadas explícitas de `TransactionSearchIndexService` em
`TransactionImportService`, `ManualTransactionService` e `TransactionCorrectionService`, e por
`deleteByTransaction` na exclusão. Não há trigger de banco: o PostgreSQL não tem as chaves nem o
texto claro.

#### 1.5 Backfill

`SearchIndexBackfillService` + `SearchBackfillScheduler` (`@Scheduled`, propriedade
`delta.search.backfill.enabled`, default `true`):

1. garante uma linha `transaction_search_index_state` para cada usuário existente;
2. seleciona um usuário elegível com `FOR UPDATE SKIP LOCKED` e lease de 5 min;
3. processa até 500 transações por lote, ordenadas por `(created_at, id)`;
4. para cada linha, apaga tokens da versão alvo e insere `EXACT`/`PREFIX` das descrições efetiva e
   original (quando diferentes);
5. atualiza `cursor_created_at`, `cursor_id`, `processed_count` e libera o lease;
6. antes de marcar `COMPLETED`, recalcula `total_count` com a contagem atual de transações; se
   `processed_count` não cobrir o total, continua em `RUNNING`/`PARTIAL`; ao esgotar, marca
   `COMPLETED` e registra `total_count`/`completed_at`;
7. em shutdown ou com `delta.search.backfill.enabled=false`, para após o lote e marca `PAUSED` quando
   há checkpoint pendente; em falha, mantém checkpoint e `FAILED`/`DEGRADED` com código. A retomada
   ocorre reabilitando a flag ou reiniciando o scheduler; não há endpoint HTTP de cancelamento;
8. ao detectar nova versão de chave, muda para `REBUILDING`, reindexa e só então limpa tokens da
   versão antiga; a busca funciona com as duas versões durante a transição;
9. nunca loga termo, descrição, valor ou token; métricas `delta.search.backfill.*` usam contagens e
   status.

Propriedades iniciais: `batch-size=500`, `lease=5m`, `max-batches-per-tick=4`,
`max-amount-scan=20000`, `max-terms=5`, `max-term-length=64`, `min-term-length=2`,
`max-prefix-length=20`, `max-index-versions=3`, `query-timeout=5s`, `rate-limit=30/min`.

O rate limit é em memória por instância, janela fixa de 60 s e 30 consultas/usuário, com
`Retry-After`; a instalação self-hosted é single-instance. Consultas aplicam `query-timeout=5s`
(statement timeout no backend); ao exceder, retornam `SEARCH_TIMEOUT` sem varredura ilimitada.

### 2. Proveniência de categoria

`Transaction` ganha:

| Campo | Tipo | Semântica |
| --- | --- | --- |
| `category_source` | varchar(24), nullable | `PROVIDER`, `DEFAULT_TAXONOMY`, `USER_RULE`, `USER_OVERRIDE`; `null` = legado não registrado |
| `category_rule_id` | uuid, nullable | Regra que definiu a categoria |
| `category_rule_version` | integer, nullable | Versão semântica da regra aplicada |
| `provider_category_enc` | bytea, nullable | Categoria bruta do provedor, cifrada; preservada para auditoria |

Precedência:

```text
USER_OVERRIDE > USER_RULE > PROVIDER > DEFAULT_TAXONOMY
```

Regras:

- Categoria manual/override grava `USER_OVERRIDE`, limpa `category_rule_id/version` e preserva
  `provider_category_enc`.
- Regra grava `USER_RULE` e a versão aplicada; não marca `edited_fields` (não é override manual).
- Importação nova resolve provedor/default e depois regra; importação existente preserva
  `USER_OVERRIDE`/`USER_RULE` e não reaplica regra silenciosamente.
- Se o usuário limpar a categoria (`clearCategory`), `category_id=null`, `category_source=USER_OVERRIDE`,
  `edited_fields` contém `category`; a reimportação não reintroduz categoria. O caminho de update do
  `TransactionImportService` deve deixar de reaplicar `categoryId` quando `hasEdited("category")` for
  verdadeiro, inclusive para `null`.
- Reembolso/estorno que herda categoria copia origem/regra/versão do original quando não há override
  no reembolso.
- `CategoryService.deactivate` (com destino ou sem destino) grava `USER_OVERRIDE`, limpa
  `category_rule_id/version` e preserva `provider_category_enc`; sem destino, `category_id=null` e
  `edited_fields` contém `category`.
- Backfills de taxonomia (`SalaryCategoryBackfillService`, `CardPaymentCategoryBackfillService`)
  gravam `DEFAULT_TAXONOMY` e não marcam override.
- Legado: a migration preenche `USER_OVERRIDE` para `source=MANUAL` ou `edited_fields` com `category`;
  importados não editados permanecem `null` e a UI mostra “Origem não registrada (histórico)”.
  Nenhuma origem é inventada. A exceção está registrada no ADR-0011 e no data model.

`TransactionView` ganha `categorySource`, `categoryRuleId`, `categoryRuleName`, `categoryRuleVersion`,
`providerCategory`, `descriptionSource`, `amountSource`, `sourceCurrency`, `externalIdMasked`,
`suggestedCategoryId`, `suggestedCategoryName`, `suggestionReason`, `suggestionRuleId` e
`suggestionRuleVersion`. O detalhe mostra categoria efetiva, origem, regra/prioridade/condição,
categoria do provedor, descrição/valor/moeda de origem e efetivos, ID externo mascarado (últimos 4) e se
há override. `suggested*` é somente leitura: vem da regra local que venceria, não é aplicada e fica
`null` quando não há sugestão. A lista não exibe selo de origem em toda linha.

`transaction_correction` ganha `origin` (`USER_OVERRIDE`, `USER_RULE`, `BATCH`, `BATCH_UNDO`,
`RULE_REVERT`, `SYSTEM_BACKFILL`), `old_category_id`, `new_category_id`,
`category_source_before`, `category_source_after`, `category_rule_id`, `categorization_batch_id`.
`new_value_enc` passa a ser nullable para permitir “sem categoria”; para os demais campos, o
comportamento atual é preservado.

### 3. Regras locais

Nova tabela `categorization_rule`:

| Campo | Tipo | Regra |
| --- | --- | --- |
| `id` | uuid | PK |
| `user_id` | uuid | NOT NULL |
| `name_enc` | bytea | Nome visível cifrado, 1–120 caracteres |
| `matcher_kind` | varchar(16), nullable | `MERCHANT`, `TOKEN`, `PHRASE` |
| `matcher_value_enc` | bytea, nullable | Condição cifrada |
| `category_id` | uuid | Categoria de destino |
| `account_id` | uuid, nullable | Condição de conta |
| `transaction_type` | varchar(16), nullable | Condição de tipo/direção |
| `priority` | integer | 0–1000, maior vence |
| `definition_version` | integer | Incrementa em edição semântica |
| `active` | boolean | Ativa/inativa |
| `deleted_at` | timestamptz, nullable | Exclusão lógica |
| `created_at`, `updated_at`, `version` | — | Auditoria/optimistic lock |

Constraints: `unique (user_id, id)`; FK usuário, categoria `(user_id, category_id)` e conta
`(user_id, account_id)`; `check` de `matcher_kind`, `transaction_type`, `priority`; pelo menos uma
condição (matcher, conta ou tipo); `deleted_at is null or active=false`.

Matchers:

- `TOKEN`: token normalizado exato aparece na descrição efetiva.
- `PHRASE`: frase normalizada contígua aparece na descrição.
- `MERCHANT`: frase normalizada derivada de merchant (após prefixos genéricos) contém a condição
  como tokens contíguos.
- Nunca expressão regular; nada de IA ou serviço externo.

“Transações semelhantes” (`SIMILAR`) usa a mesma semântica de frase: merchant derivado normalizado
contíguo (ou, se ausente, a descrição efetiva normalizada contígua) + mesma conta + mesmo tipo/direção.
Tokens HMAC do índice servem apenas como pré-filtro; depois de decifrar os candidatos, a frase é
confirmada antes de entrar no preview. Isso evita que tokens soltos ampliem o conjunto.

Conflito: ordenar por `priority DESC`, `specificity DESC` (número de condições preenchidas),
`created_at ASC`, `id ASC`; a interface mostra a regra vencedora e o motivo. Edição semântica incrementa
`definition_version`; transações já classificadas mantêm a versão antiga e o detalhe avisa quando a
regra mudou depois da classificação.

Fluxo:

1. `CategorizationRuleService` CRUD com nome/condição cifrados; categoria ativa e compatível com a
   natureza da transação.
2. `LocalCategorizationService` é chamado na importação depois de resolver provedor/default e antes de
   persistir; retorna `CategoryResolution(categoryId, source, ruleId, ruleVersion)`.
3. Regra não reclassifica `USER_OVERRIDE`; não reaplica retroativamente sem preview.
4. `POST /categorization-rules/{id}/preview` gera lote `RULE` com contagem, amostra, conflitos e
   protegidos; `POST /categorization-batches/{id}/apply` aplica.
5. Desativar impede novas aplicações; reverter afeta somente `USER_RULE` daquela regra e versão, sem
   tocar overrides posteriores.
6. Excluir é lógico; a classificação existente e o histórico permanecem explicáveis.

### 4. Ações em lote

Tabelas `categorization_batch` e `categorization_batch_item` (detalhes no data model), com estados:

```text
PREVIEW → APPLIED | PARTIAL | STALE | EXPIRED
APPLIED | PARTIAL → REVERTED | PARTIAL_REVERTED
```

- `POST /transactions/category-batches/preview` aceita `mode=SIMILAR|SELECTION|ALL_FILTER|RULE`, alvo
  de categoria e filtros/IDs/regra. O backend calcula o conjunto e persiste os itens com
  `expected_version`, categoria/origem anteriores e `result=PENDING`/`SKIPPED_PROTECTED`.
- Preview tem `expires_at` de 30 min, conta candidatos/protegidos/moedas/status e oferece amostra e
  lista paginada; não altera nenhuma transação.
- `POST /transactions/category-batches/{id}/apply` valida expiração, status e a versão de todos os
  itens; divergência → `409 BATCH_STALE`, nenhuma alteração. Depois aplica por registro, grava
  `transaction_correction` com `origin=BATCH`, publica `TransactionFinancialChangedEvent` e marca
  `APPLIED`/`PARTIAL`.
- `POST /transactions/category-batches/{id}/undo` até 24 h: reverte somente itens cujo valor/versão
  atual ainda é o aplicado e cuja origem não foi alterada por override/regra posterior; grava
  `BATCH_UNDO` e marca `REVERTED`/`PARTIAL_REVERTED`.
- Lote acima de 10.000 candidatos → `BATCH_TOO_LARGE`; categoria incompatível com transferência/
  pagamento → `CATEGORY_NATURE_CONFLICT`; categoria inativa → `CATEGORY_INACTIVE`.
- Idempotência via `Idempotency-Key`; `batch_id` é estável; aplicar duas vezes retorna o mesmo
  resultado, não duplica correções.
- Nenhum lote altera valor, descrição, data, status, moeda, vínculo, fatura ou reconciliação.

### 5. Reconciliação

`InternalMatchView` ganha de forma aditiva:

| Campo | Tipo | Semântica |
| --- | --- | --- |
| `debit` | `InternalMatchLeg` | Perna de saída com id, descrição, conta, data, valor, moeda, status |
| `credit` | `InternalMatchLeg` | Perna de entrada |
| `differenceAmount` | string? | `abs(debit) - credit`, arredondado no backend; `null` se moedas diferentes |
| `differenceDays` | integer | Diferença absoluta de dias |

`InternalMatchService` carrega as pernas em lote e monta as views; não faz N+1. A UI usa
`differenceAmount`/`differenceDays` e não calcula dinheiro. `score`, `criteriaVersion` e `reason`
permanecem no DTO, mas a tela principal mostra apenas a frase financeira e a diferença; score/versão
ficam em “Por que sugerimos?”. Critérios, tolerância, janelas, score e limiar atuais não são
recalibrados.

`ReconciliationPage` deixa de carregar as 100 transações mais recentes: usa as pernas da sugestão e
`GET /transactions/{id}` para abrir o drawer. `InternalMatchDecisionService` continua sendo o único
caminho de confirmação/rejeição; nenhuma confirmação automática. A confirmação recarrega as duas pernas
pelo `user_id`, exige que ambas existam e tenham a mesma moeda e retorna `MATCH_INCOMPATIBLE` sem
alterar estado quando isso não ocorrer. Rejeitados continuam fora das novas sugestões; a fila mostra só
pendentes. Se uma sincronização posterior invalidar um par confirmado, a reavaliação registra auditoria
sanitizada com motivo antes de mudar o estado; não há reversão silenciosa. Confirmação publica os
eventos existentes e mantém transferência/pagamento fora de receita/despesa.

### 6. API e OpenAPI

| Operação | Mudança |
| --- | --- |
| `GET /api/v1/transactions` | `q`, `prefix`, `uncategorized`, `currency`; `total`/`coverage` na página |
| `GET /api/v1/transactions/{id}` | Nova leitura autorizada, reutiliza `TransactionQueryService.get` |
| `PATCH /api/v1/transactions/{id}` | `clearCategory`; resposta com proveniência; sem alterar outros campos |
| `GET /api/v1/transactions/{id}/category-history` | Histórico de categoria/origem para reverter |
| `POST /api/v1/transactions/category-batches/preview` | Cria preview persistido |
| `GET /api/v1/transactions/category-batches/{id}` | Estado/resumo do lote |
| `GET /api/v1/transactions/category-batches/{id}/items` | Lista paginada do conjunto |
| `POST /api/v1/transactions/category-batches/{id}/apply` | Aplica com idempotência |
| `POST /api/v1/transactions/category-batches/{id}/undo` | Desfaz dentro de 24 h |
| `GET/POST/PATCH/DELETE /api/v1/categorization-rules` | CRUD lógico, categoria/condições cifradas |
| `POST /api/v1/categorization-rules/{id}/preview` | Dry-run + lote RULE |
| `POST /api/v1/categorization-rules/{id}/revert` | Reversão auditada |
| `GET /api/v1/internal-matches` | Pernas e diferença aditivas; filtros/estados atuais |

Erros novos usam `ProblemDetail` com códigos estáveis: `SEARCH_TERM_TOO_SHORT`,
`SEARCH_TERM_TOO_LONG`, `SEARCH_TOO_MANY_TERMS`, `SEARCH_TOO_BROAD`, `SEARCH_INVALID_FILTER`,
`SEARCH_RATE_LIMITED`, `SEARCH_TIMEOUT`, `SEARCH_INDEX_UNAVAILABLE`, `BATCH_TOO_LARGE`, `BATCH_EXPIRED`, `BATCH_STALE`,
`BATCH_ALREADY_APPLIED`, `BATCH_UNDO_EXPIRED`, `BATCH_UNDO_CONFLICT`, `CATEGORY_NATURE_CONFLICT`,
`CATEGORY_INACTIVE`, `RULE_NO_CONDITION`, `RULE_INVALID_MATCHER`, `RULE_CATEGORY_INACTIVE`.

`specs/001-finance/contracts/openapi.yaml` será atualizado, `client/src/lib/api/schema.d.ts`
regenerado e `npm run openapi:check` mantido limpo. Os contratos detalhados estão em
[`contracts/`](./contracts/).

### 7. Frontend

#### 7.1 Transações

- `TransactionsPage` remove a busca local e passa a usar `q` na URL, com debounce de 300 ms e
  `replace: true` para não criar uma entrada de histórico por tecla; filtros continuam com
  back/forward.
- Barra principal: campo de busca com contagem/cobertura, filtros comuns visíveis (período, conta,
  categoria, tipo) e botão “Filtros” para faixa/origem/status/moeda/“sem categoria”.
- Resultado: grupos por data, descrição/estabelecimento, categoria+ícone, data, conta/cartão e valor
  com sinal. Estado vazio distingue “nenhum resultado para o termo”, “histórico vazio” e “índice
  indisponível”; resultado parcial mostra “busca parcial” com `indexedCount/totalCount`.
- Checkbox por linha + “Selecionar todos os N resultados” abre o preview do lote, nunca altera
  diretamente.
- Detalhe: origem, status técnico, descrição original/efetiva, valor original/efetivo, moeda, ID
  externo mascarado (últimos 4), reconciliação, categoria sugerida/motivo e origem da classificação.
  A sugestão é somente leitura e não é aplicada automaticamente. Não exibir “Importada” em toda linha.
- Correção de categoria: select inline no detalhe/linha; salvar publica a correção e invalida a lista.
- Diálogo de correção mantém descrição/data/valor/notas; depois de salvar oferece “Aplicar a
  transações semelhantes” e “Criar regra”, sem aplicar nada automaticamente.
- `BatchPreviewDialog`: quantidade, amostra, lista completa paginada, protegidos, moedas, status,
  ações Confirmar/Cancelar; após aplicar, toast com “Desfazer” dentro da janela.
- `CategoryQuickEdit` e `BatchToolbar` são componentes acessíveis, com labels, foco e alvos de 44 px.

#### 7.2 Regras

- Nova rota `/categories/rules`, acessível por link em Categorias; nenhum destino novo no menu.
- Lista com nome, categoria, condição, prioridade, estado e última alteração; criar/editar em dialog.
- Formulário: nome, categoria, matcher (merchant/token/frase), valor, conta/tipo opcionais,
  prioridade e ativo. Sem regex.
- “Testar em transações” abre preview com quantidade/amostra/conflitos/protegidos; “Aplicar” usa o
  lote; “Desativar”/“Reativar” e “Reverter” ficam na própria regra.
- Detalhe da transação mostra regra/prioridade/condição e aviso se a regra mudou desde a aplicação.

#### 7.3 Reconciliação

- Fila de pendentes; cada item mostra “Saída de X na Conta A ↔ entrada de X na Conta B”, diferença
  de valor/dias e motivo curto. “Por que sugerimos?” recolhe score/versão/critérios.
- Confirmar/Rejeitar continuam explícitos; link abre o drawer da transação via `GET /transactions/{id}`.
- Sem `subtractDecimals` no cliente; a diferença vem do backend. Sem score em destaque.
- Estados de carregamento, vazio, erro, perna ausente e moeda diferente são explícitos.

#### 7.4 Chaves e invalidação

Adicionar em `queryKeys`:

- `transactionSearch(filters)`, `transactionDetail(id)`, `transactionCategoryHistory(id)`,
  `categorizationRules`, `categorizationRule(id)`, `categorizationBatch(id)`,
  `categorizationBatchItems(id)`.

`invalidateTransactionViews` passa a invalidar busca/detalhe/histórico/lotes; mutações de regra
invalidam `transactions`, `categories` e dashboard; confirmação/rejeição continua usando
`invalidateReconciliationViews`. Nenhum total é recalculado no cliente.

### 8. Documentação e operação

- `docs/adr/0010-transaction-search-blind-index.md`: decisão, HMAC por usuário, tokens exatos/prefixo,
  versões, vazamento residual, backfill, rotação, restore, alternativas e consequências. **Deve ser
  aceito antes de iniciar o backfill.**
- `docs/adr/0011-categorization-precedence-and-batches.md`: proveniência, precedência, regras,
  dry-run, lote, undo, legado e alternativas.
- `docs/security.md`: incluir `transaction_search_token` na classe HMAC, remover a frase “busca
  textual livre não faz parte do MVP”, documentar vazamento residual e limites; não prometer
  conhecimento zero.
- `docs/runbooks/search-index.md`: status SQL, iniciar/pausar/retomar, rebuild por versão, rotação,
  restore, falhas e limites.
- `docs/runbooks/key-rotation.md`: seção 6 passa a incluir `transaction_search_token`; rotação de
  dados inclui `transaction.provider_category`, `categorization_rule.name` e
  `categorization_rule.matcher_value`.
- `docs/runbooks/restore.md`: após restore, validar key ring, `search_index_state.key_version` e
  cobertura; reconstruir se necessário.
- `docs/operations.md`: documentar as propriedades `delta.search.*` e `delta.categorization.*`.
- `docs/review-checklist.md`: adicionar checagens de token, cobertura, proveniência, preview e undo.

## Migration Plan

Nenhuma migration é editada. A ordem proposta (números finais reservados no início da implementação):

| Migration | Conteúdo | Compatibilidade |
| --- | --- | --- |
| `V022__categorization_rules.sql` | `categorization_rule`, constraints, índices | Aditiva; tabela vazia |
| `V023__transaction_category_provenance.sql` | colunas de origem/provedor/regra/versão em `transaction`; backfill de `USER_OVERRIDE` para manual/editado; FKs | Aditiva; legado fica `null` quando não demonstrável |
| `V024__categorization_batches.sql` | `categorization_batch`, `categorization_batch_item`; colunas de origem/categoria/lote em `transaction_correction`; `new_value_enc` nullable para clear | Aditiva; correções antigas preservadas |
| `V025__transaction_search_index.sql` | `transaction_search_token`, `transaction_search_index_state`, índices | Aditiva; backfill fora da migration |
| `V026__categorization_convergence.sql` | `rule_definition_version` no lote, `previous_rule_version` no item e `reason_enc` na correção | Aditiva; colunas opcionais, sem alterar dados existentes |
| `V027__categorization_batch_applied_version.sql` | `applied_version` no item de lote, para detectar alterações posteriores no undo | Aditiva; coluna opcional, itens antigos permanecem `null` |
| `V028__transaction_search_key_fingerprint.sql` | `key_fingerprint` no estado do índice, para detectar restore com material de chave diferente | Aditiva; coluna opcional preenchida pelo backfill |

Regras:

- `MigrationIT` roda em banco vazio e em banco já migrado; cada migration tem rollback documental
  (não destrutivo) e não altera dados financeiros.
- `V026` é opcional e aditiva: a versão da regra permite detectar preview obsoleto e restaurar a
  proveniência exata no undo; o motivo da correção é cifrado e auditável.
- `V027` é opcional e aditiva: `applied_version` permite que o undo detecte qualquer alteração
  posterior na transação, inclusive edições que mantêm a mesma categoria/origem; itens aplicados
  antes da migration permanecem `null` e usam a verificação anterior.
- A migration de proveniência não inventa `PROVIDER`/`DEFAULT_TAXONOMY` para legado; apenas marca
  override demonstrável.
- O backfill de busca nunca roda dentro da migration; ele começa após o ADR-0010 aceito e após a
  aplicação subir com o índice vazio.
- `KeyRotationJob` é estendido para os novos campos cifrados; `KeyRotationIT` cobre.

## Rollout e Rollback

### Rollout

1. **Preparação**: ADR-0010/0011 aceitos; migrations aplicadas; `MigrationIT` e `ModuleBoundaryTest`
   verdes.
2. **Índice escuro**: backend grava tokens para novas transações; backfill roda em background;
   `GET /transactions` ainda pode ser liberado com cobertura `PARTIAL`, mas a UI mostra o estado.
3. **Busca global**: habilitar `q` na UI quando a cobertura estiver `FULL` (ou liberar com
   `PARTIAL` explicitamente rotulado). `delta.search.query-enabled=false` é o rollback funcional.
4. **Categorização**: habilitar correção inline e regras; depois lotes. `delta.categorization.enabled`
   permite desligar as operações sem migration.
5. **Reconciliação**: nova apresentação entra junto da busca; decisões continuam explícitas.
6. **Operação**: monitorar `delta.search.backfill.*`, taxa de `SEARCH_TOO_BROAD`, latência, falhas de
   indexação e cobertura por usuário.

### Rollback

- Desligar `delta.search.query-enabled` e `delta.categorization.enabled`; a lista continua funcionando
  sem busca global e sem prometer busca local.
- Parar o backfill; o estado/checkpoint permanece para retomada.
- Nenhuma migration é revertida destrutivamente; tabelas/colunas aditivas permanecem e podem ser
  ignoradas por versões anteriores.
- Tokens podem ser apagados e reconstruídos; não são fonte financeira.
- Regras/lotes desativados; correções já aplicadas permanecem auditadas e podem ser revertidas pelo
  histórico.
- Em restore de backup, a cobertura é reavaliada e o índice é reconstruído antes de a UI declarar
  `FULL`.

## Risks and Mitigations

| ID | Risco | Impacto | Mitigação | Status |
| --- | --- | --- | --- | --- |
| `RISK-F04-01` | Vazamento residual do índice cego (igualdade/frequência/padrões de token) | Inferência sobre descrições | HMAC por usuário/contexto/versão, limites, threat model/ADR, sem promessa de conhecimento zero; vazamento aceito explicitamente | open, aceito no ADR |
| `RISK-F04-02` | Volume de tokens de prefixo e latência em buscas amplas | Custo de storage/consulta | Prefixo mínimo 3/máximo 20, 5 termos, teto de varredura, índices, rate limit e `SEARCH_TOO_BROAD` | open |
| `RISK-F04-03` | Backfill parcial/atrasado apresentado como completo | Usuário não encontra transação e perde confiança | `coverage` explícita, UI “busca parcial”, checkpoint/lease, métricas e retomada | open |
| `RISK-F04-04` | Regra local com falso positivo ou conflito inesperado | Categoria errada em massa | Matcher determinístico sem regex, preview, proteção de override, prioridade/especificidade, desativação/reversão | open |
| `RISK-F04-05` | Preview de lote obsoleto ou aplicação parcial silenciosa | Categoria divergente do conjunto exibido | `expected_version`, `BATCH_STALE` sem alteração, resultado por item, idempotência e undo | open |
| `RISK-F04-06` | Proveniência legada desconhecida | UI não consegue afirmar `PROVIDER`/`DEFAULT_TAXONOMY` para histórico | `null` explícito, “Origem não registrada”, backfill só de override demonstrável; ADR-0011 | open, aceito |
| `RISK-F04-07` | Falha de indexação bloquear escrita financeira | Importação/correção falha | Escrita e índice na mesma transação; sync tem retry/backfill; estado de erro visível; teste de falha | open |
| `RISK-F04-08` | Rotação/restore deixar tokens de versão antiga/ausente | Busca incompleta após operação | Consulta multi-versão, `REBUILDING`, verificação no restore, runbook e teste de interrupção | open |
| `RISK-004` | Filtro/categoria alterar total↔drill-down | Total não reconcilia | Categoria continua a projeção de `ReportingService`; `FinalInvoiceIT` como regressão; busca não altera relatórios | open, baseline |
| `RISK-005` | Multi-moeda ocultar motivo | Agregado ambíguo | Preview agrupa moeda, sem conversão; filtro/currency explícito; `INV-FIN-016` | open, baseline |
| `RISK-001`/`RISK-006` | Reembolso anterior à compra | Despesa superestimada | F04 não altera vínculo/valor; regressão de que categoria/lote não mexe em `related_transaction_id` | open, fora de escopo |

## Test Plan

### Backend

- `TransactionSearchIT`: resultado fora da primeira página; acentos/caixa; múltiplos termos AND;
  prefixo; termos curtos/especiais; paginação/cursor sem duplicata; contagem; filtros combinados;
  faixa de valor; `uncategorized`; moeda; cobertura parcial; usuário A/B.
- `SearchIndexBackfillIT`: interrupção/retomada em 3 ciclos; checkpoint/lease; idempotência; nova
  transação durante backfill; restauração de transação removida reindexando sem duplicar; falha
  isolada; cobertura `FULL`/`PARTIAL`.
- `SearchIndexRotationIT`: duas versões de chave, consulta durante transição, limpeza de tokens
  antigos, `REBUILDING` e indisponibilidade segura.
- `TransactionCategoryProvenanceIT`: `PROVIDER`, `DEFAULT_TAXONOMY`, `USER_RULE`, `USER_OVERRIDE`;
  categoria bruta preservada; clear category; reimportação preserva override; legado `null`.
- `CategorizationRuleIT`: prioridade, especificidade, antiguidade, conflito determinístico, dry-run,
  categoria inativa, tipo/natureza incompatível, desativação, reversão, isolamento.
- `CategorizationBatchIT`: preview não altera; amostra/contagem; protegidos; `BATCH_STALE`;
  aplicação por registro; falha parcial sem falso sucesso; undo 24 h; undo não reverte override
  posterior; lote acima do limite; multi-moeda.
- `InternalMatchIT` (estender): pernas antigas fora das 100 mais recentes; `differenceAmount`/
  `differenceDays`; moedas diferentes; critérios/score preservados; confirmação/rejeição; rejeitado
  não volta; confirmação mantém transferência fora de receita/despesa.
- `IsolationIT`/`FinalIsolationIT`: busca, detalhe, preview, apply, undo, regras, histórico e
  reconciliação entre dois usuários; 404/403 sem vazamento.
- `QueryBudgetIT`: busca com 50 resultados não faz N+1 de categoria; contagem/página dentro do
  orçamento; sem varredura ilimitada.
- `MigrationIT`: `V022`–`V028` em banco vazio e já migrado; constraints; backfill de proveniência, versão da regra/motivo e versão aplicada do undo.
- `BackupRestoreIT`: restore com key ring compatível/incompatível; cobertura e rebuild.
- `KeyRotationIT`: novos campos cifrados; rotação de chave de dados; runbook de índice.
- `FinalFinancialRulesIT`/`InvoiceIT`: regressão de `INV-FIN-003`/`005`/`006`/`007`/`016`;
  falhas preexistentes `KF-001`–`KF-003` não são regressão.
- `SecretHandlingIT`/`ExportIT`: termos, descrições, valores e tokens não aparecem em logs/erros/
  exportação.
- `ModuleBoundaryTest`: `transactions` → `categories`/`shared`; `reconciliation` → `transactions`;
  sem ciclos.

### Frontend

- `Transactions.test.tsx`: busca global retorna transação não carregada; URL/back-forward; debounce;
  contagem/cobertura; filtros comuns; `sem categoria`; estado vazio/parcial/erro; seleção e batch.
- Novos testes de `CategoryQuickEdit`, `BatchPreviewDialog`, `BatchToolbar`, `CategoryHistory` e
  `CategorizationRulesPage`: preview, cancelar, aplicar, undo, conflito, desativar/reverter, teclado,
  axe.
- `ReconciliationPage.test.tsx`: frase financeira, `differenceAmount`/`differenceDays`, “Por que
  sugerimos?”, pernas antigas, confirmar/rejeitar, moeda diferente, axe.
- `AppShell`/router: `/categories/rules` acessível, link em Categorias, sem novo destino de menu.
- E2E: `transactions-search.spec.ts`, `categorization.spec.ts`, `reconciliation.spec.ts`;
  `a11y-app.spec.ts` inclui as novas telas; mocks de API atualizados.
- Screenshots: busca com resultados/parcial/vazio, detalhe com origem, batch preview, regra preview,
  reconciliação; viewports 1440/1024/390, claro/escuro, sem dados reais.

### Gates

```bash
cd server && ./mvnw verify
cd client && npm run verify && npm run format:check
cd client && npm run test:e2e
cd client && npm run openapi:check
cd client && npm run screenshots -- --grep "10-transactions|20-reconciliation|30-categories"
```

## Complexity Tracking

Nenhuma violação constitucional ou exceção estrutural. A projeção de tokens, as regras e os lotes
são novos mecanismos exigidos pela spec (segurança, explicabilidade e reversibilidade), não
abstrações especulativas. Não há entrada nesta seção.

## Definition of Done

- [ ] ADR-0010 e ADR-0011 aceitos antes do backfill.
- [ ] `V022`–`V028` aditivas, `MigrationIT` verde e nenhuma migration antiga editada.
- [ ] Busca global com `q`/filtros/contagem/cobertura, sem texto puro e sem busca local silenciosa.
- [ ] Índice atualizado em criação/importação/edição/exclusão; source removal/restore coerentes.
- [ ] Backfill cancelável/retomável/observável; rotação/restore documentados e testados.
- [ ] Categoria com origem, provedor preservado, override prevalecendo e legado explícito.
- [ ] Regras determinísticas com dry-run, preview, prioridade, desativação e reversão.
- [ ] Lotes com preview, aplicação por registro, stale detection, idempotência e undo.
- [ ] Reconciliação em linguagem financeira, diferença no backend, score sob disclosure, decisão
  explícita e pernas antigas resolvidas.
- [ ] OpenAPI/`schema.d.ts` sincronizados; `openapi:check` limpo.
- [ ] Testes de isolamento, migração, segurança, acessibilidade, E2E e regressão financeira verdes
  (exceto `KF-001`–`KF-003` preexistentes).
- [ ] `docs/security.md`, runbooks, review checklist, contratos e quickstart atualizados.
