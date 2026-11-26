# QA evidence — F04

**Data**: 2026-11-24 (convergência concluída em 2026-11-25)
**Branch**: `006-transactions-search-categorization`

## 1. Backend — testes executados

| Suíte | Resultado |
| --- | --- |
| `MigrationIT` | 14 testes, 0 falhas (V026–V028 incluídas) |
| `TransactionSearchIT` | 18 testes, 0 falhas (inclui índice indisponível, `SEARCH_TOO_BROAD`, `uncategorized`/`currency` sem `q`, apóstrofo e faixa de valor) |
| `SearchIndexBackfillIT` | 5 testes, 0 falhas (interrupções/retomadas, pausa por flag, descrição ilegível e descrição sem tokens) |
| `SearchIndexRotationIT` | 3 testes, 0 falhas (rotação real multi-lote e correção durante transição) |
| `TransactionCategoryProvenanceIT` | 7 testes, 0 falhas (inclui proteção de natureza na gestão de categorias) |
| `CategorizationRuleIT` | 18 testes, 0 falhas (inclui regra inativa, natureza, apply→revert, reaplicação idempotente, regra-sobre-regra, override, token inválido, limite de ativas e flag desligada) |
| `CategorizationBatchIT` | 20 testes, 0 falhas (inclui `ALL_FILTER`, similar, override explícito, exclusões, itens paginados, idempotência, limite, multi-moeda, falha parcial, expiração e versão aplicada) |
| `InternalMatchIT` | 19 testes, 0 falhas (inclui dois pares confirmados sobrepostos) |
| `ContractSurfaceIT` | 2 testes, 0 falhas |
| `ModuleBoundaryTest` | 8 testes, 0 falhas |
| `FinalFinancialRulesIT` | 3 testes, 0 falhas |
| `SecretHandlingIT` | 5 testes, 0 falhas |
| `ManualEntriesIT` | 10 testes, 0 falhas |
| `TransactionCorrectionIT` | 4 testes, 0 falhas (inclui motivo, repetição idempotente, flag e reversão pelo histórico) |
| `QueryBudgetIT` | 4 testes, 0 falhas |
| `BackupRestoreIT` | 2 testes, 0 falhas (dump/restore e reconstrução do índice restaurado) |
| `KeyRotationIT` | 1 teste, 0 falhas (inclui `provider_category`, regra e motivo) |
| `InvoiceIT` | 29 testes, 0 falhas (relógio fixo em 25/10/2026) |
| `ImportIntegrityIT` | 8 testes, 0 falhas (inclui indexação imediata, descrição vazia e proveniência de reembolso) |
| `IsolationIT` / `FinalIsolationIT` / `ExportIT` / `IdempotencyIT` / `TransferCategoryIT` | 0 falhas na execução combinada |

`./mvnw verify` completo: **388 testes, 0 falhas, 0 erros, 1 skipped** (`BUILD SUCCESS`). As quatro
falhas antes registradas em `InvoiceIT` (`KF-001`–`KF-003` e
`duplicataAssumeOPagamentoQuandoAOrigemDeixaDeValer`) eram dependentes do relógio real e foram
corrigidas no próprio teste, fixando o `Clock` em 25/10/2026 para acompanhar as fixtures datadas de
outubro/2026; nenhuma mudança de produção foi necessária. `SearchPerformanceIT` é opt-in
(`-Df04.perf=true`) e ficou skipped no gate normal.

## 2. Frontend

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | limpo |
| `npm run lint` | 0 erros (3 warnings preexistentes de fast-refresh) |
| `npm run test` | 72 arquivos / 393 testes, 0 falhas |
| `npm run test:e2e` | 138 execuções, 0 falhas |
| `npm run build` | sucesso |
| `npm run openapi:lint` | contrato válido (1 warning de paths ambíguos introduzido pela F04; aceito e documentado em T159) |
| `npm run openapi:types` | `schema.d.ts` regenerado e sincronizado |
| `npm run screenshots` | 322 capturas na suíte completa; 24 recapturas afetadas após a Phase 10, 0 falhas; 43 capturas de transações/reconciliação/regras recapturadas na Phase 14, 0 falhas |
| `npm run format:check` | limpo |

Novos testes de componente: `TransactionRow` (data e alvo de 44 px), `CategorizationRulesPage`
(lista, teste, conflitos, desativação e axe), `BatchPreviewDialog` (override explícito),
`RuleFormDialog` (estado inativo) e `TransactionDetailDrawer` (semelhantes/criar regra, motivo e
rótulos de origem).

E2E: `categorization.spec.ts` ampliado para criação/edição/desativação de regra, conflito no preview,
lote com preview/undo e axe. `transactions.spec.ts` atualizado para o campo de motivo.

## 3. Performance (T112)

Execução: `cd server && ./mvnw -q -Df04.perf=true -Dtest=SearchPerformanceIT test`.

Histórico sintético de **10.000 transações**, 20.000 tokens exatos, categoria/conta reais cifradas:

| Medição | Resultado | Alvo |
| --- | --- | --- |
| Busca com 2 termos, primeira página (média de 10 execuções) | **30,2 ms** | ≤ 1 s (SC-002) |
| Busca, p95 | **51,4 ms** | ≤ 1 s (SC-002) |
| `count(*)` SQL da busca | **9 ms** | — |
| Preview `ALL_FILTER` de 10.000 candidatos | **1.868 ms** | ≤ 2 s |
| Preview `RULE` de 10.000 candidatos | **1.550 ms** | ≤ 2 s |
| Rate limit | 30/min, `Retry-After` coberto por teste funcional | SC-019 |
| `query-timeout` / `SEARCH_TOO_BROAD` | cobertos por `TransactionSearchIT` | SC-019 |

## 4. Auditoria de escopo e segurança (T091)

- Nenhuma funcionalidade de F05–F08, IA remota, enriquecimento pago ou busca externa foi adicionada.
- `transaction_search_token` não possui coluna de termo/descrição/valor/texto; `token_hmac` tem 32
  bytes e `field_source`/`token_kind` são checks.
- `categorization_rule.name_enc`/`matcher_value_enc`, `transaction.provider_category_enc` e
  `transaction_correction.reason_enc` são cifrados; `SecretHandlingIT` confirma ausência de texto.
- `externalIdMasked` contém no máximo os últimos 4 caracteres; o ID integral não é retornado.
- FK `(user_id, transaction_id)` em tokens usa `ON DELETE CASCADE`; exclusão de transação/conta/
  conexão remove tokens. A F04 não introduz retenção própria de transações.
- Migrations aditivas `V022`–`V028`; `V001`–`V021` não foram editadas.
- OpenAPI e `schema.d.ts` foram atualizados juntos; `ContractSurfaceIT` confirma a superfície.
- Fixtures, logs e capturas usam dados sintéticos; nenhum valor/descrição real foi inserido.

## 5. Convergência — tarefas concluídas

- **T093**: regra na importação exige categoria ativa e `CategoryNatureGuard`; regra sem tipo não
  transforma transferência/pagamento de fatura em receita/despesa.
- **T094**: lote `RULE` grava `USER_RULE` com regra/versão; undo restaura origem/regra/versão;
  `revert` restaura a classificação anterior e publica evento.
- **T095**: `Idempotency-Key` cobre preview/apply/undo de lote e CRUD/preview/revert de regra;
  correção repetida é no-op de sucesso sem duplicar histórico.
- **T096**: capturas de busca/parcial/vazio/erro, proveniência, lote, regras e reconciliação nos
  viewports afetados.
- **T097/T098**: `ALL_FILTER` respeita `q`/`uncategorized`/moeda/faixa; seleção é limpa ao mudar
  filtros; `uncategorized` e `currency` funcionam sem termo.
- **T099/T100/T101**: preview completo com lista paginada/grupos/retry; ação de semelhantes e
  criação de regra a partir da correção.
- **T102/T103**: nome da regra no detalhe/histórico, rótulos de origem e motivo opcional cifrado.
- **T104/T105/T106/T107**: conflitos no dry-run, inclusão explícita de overrides, estado ativo
  preservado, data/alvo de 44 px na linha.
- **T108–T111**: testes de página/E2E/IT, backfill com 3 interrupções, restore e rotação.
- **T112**: benchmark reproduzível e números registrados acima.
- **T113**: `transaction_correction.reason` incluído no `KeyRotationJob` e coberto por `KeyRotationIT`.
- **T114**: conflitos de regra registram a regra vencedora real e `winnerCount` por candidato.
- **T115**: `RulePreviewDialog` mostra aplicados/falhas e repete apenas os falhos.
- **T116**: categoria anterior (`previousCategoryName`) exposta e exibida no preview de lote.
- **T117**: `ALL_FILTER`/`SIMILAR` validam `type`/`status`/`origin` e faixa de valor com erro estável.
- **T118**: `CategorizationRulesPage` tem estado de erro e retry para a lista.
- **T119**: preview `RULE` sem N+1 (`matchingRules` com regras/categorias pré-carregadas); 1.550 ms para 10.000.
- **T120–T129**: indisponibilidade do índice (`DEGRADED` sem tokens → `UNAVAILABLE` e 503), limite
  `BATCH_TOO_LARGE` nos quatro modos, multi-moeda agrupada sem soma, falha parcial com retry,
  `PENDING`/`SOURCE_REMOVED` na busca com badge, indexação imediata da importação, expiração de
  preview/undo, resposta obsoleta de busca, `SEARCH_TOO_BROAD` e `plan.md` alinhado a `V022`–`V028`.

## 6. Limitações registradas

1. `./mvnw verify` está verde (388 testes, 0 falhas). As antigas falhas de `InvoiceIT` eram
   dependentes do relógio real: com as fixtures de outubro/2026 e o calendário de novembro/2026, a
   fatura do ciclo já estava vencida e a janela diária não cobria as compras. O teste agora fixa o
   `Clock` em 25/10/2026; nenhum comportamento de produção foi alterado.
2. `npm run openapi:check` passou com `schema.d.ts` staged durante a verificação (a feature inteira
   ainda está no working tree). `openapi:lint`, `openapi:types` e `ContractSurfaceIT` também passam;
   o contrato é válido e o warning de paths ambíguos fica documentado como aceito.
3. O warning de paths ambíguos (`/transactions/{id}/category-history` vs
   `/transactions/category-batches/{id}`) foi introduzido pela F04. O runtime Spring resolve a rota
   estática antes da variável e não há colisão prática; o warning fica documentado como aceito até
   uma futura reorganização do contrato.

## 7. Convergence Phase 12 (2026-11-25)

- **T130**: regra incrementa `definition_version` em mudança de `matcher_value`/`priority`; preview
  anterior retorna `BATCH_STALE` (`CategorizationRuleIT`).
- **T131**: lote `mode=RULE` pode ser desfeito pelo endpoint de lote, restaurando categoria/origem/
  regra/versão e sem marcar a transação como override manual (`CategorizationRuleIT`).
- **T132**: desativação/reassociação de categoria incrementa `transaction.version`, invalidando
  previews obsoletos com `BATCH_STALE` (`CategorizationBatchIT`).
- **T133**: `BatchPreviewDialog` usa o resultado do apply/undo e invalida a lista de itens; exibe
  `APPLIED`/`REVERTED` e o resultado da reversão (`BatchPreviewDialog.test.tsx` e E2E de categorização).
- **T134**: prévia `SIMILAR` retorna/exibe critério determinístico de semelhança e origem/categoria
  afetadas (`CategorizationBatchIT` e `BatchPreviewDialog.test.tsx`).
- **T135**: período, conta, categoria e tipo ficaram visíveis fora do drawer, com chips e testes de
  componente/E2E (`Transactions.test.tsx`).
- **T136**: detalhe exibe prioridade, condição correspondida, versão atual, aviso de regra alterada e
  regra no histórico; sugestões redundantes são suprimidas no backend
  (`CategorizationRuleIT` e `TransactionDetailDrawer.test.tsx`).
- **T137**: `page` na URL restaura a janela de paginação via `useInfiniteQuery`
  (`Transactions.test.tsx`).
- **T138**: `ALL_FILTER` com termo consulta a cobertura e devolve `coverage` na prévia; a UI sinaliza
  busca parcial (`CategorizationBatchIT`).
- **T139**: `q` com `delta.search.query-enabled=false` retorna 503 estável em vez de lista sem busca
  (`TransactionSearchIT`).
- **T140**: falha do `GET /transactions/{id}` no detalhe exibe alerta com retry
  (`TransactionDetailDrawer.test.tsx`).
- **T141**: histórico de categoria carrega categorias/regras em lote; orçamento coberto por
  `QueryBudgetIT` (5 testes).
- **T142**: desligar `delta.search.backfill.enabled` marca `PAUSED` sem depender de shutdown
  (`SearchIndexBackfillIT`, 4 testes após a Phase 13).

**Gates executados:** `cd server && ./mvnw verify` — 364 testes, 0 falhas, 1 skipped; `cd client &&
npm run verify` — 383 testes, 0 falhas, build e contrato limpos; `npm run format:check` limpo;
`npm run test:e2e` — 138 execuções, 0 falhas.

## 8. Convergence Phase 13 (2026-11-25)

- **T143**: `CategoryMovementGuard` impede mudança de `kind` e reassociação de desativação que
  transformariam transferência/pagamento de fatura em receita/despesa
  (`TransactionCategoryProvenanceIT`).
- **T144**: rotação real do índice continua do checkpoint, limpa `completed_at` e conclui histórico
  maior que um lote; `SearchIndexRotationIT` cobre estado antigo `COMPLETED` e múltiplos lotes.
- **T145**: reindexação apaga tokens de todas as versões; correção de descrição durante rotação não
  casa mais com o texto anterior (`SearchIndexRotationIT`).
- **T146**: reaplicar regra já efetivada é no-op protegido e não duplica `transaction_correction`
  (`CategorizationRuleIT`).
- **T147**: reversão de regra restaura a regra/override anterior exato a partir do item de lote;
  testada regra-sobre-regra e override explícito (`CategorizationRuleIT`).
- **T148**: a página de Transações não afirma cobertura completa quando `coverage` é parcial; o
  texto é neutro e coberto por `Transactions.test.tsx`.
- **T149**: criação de regra respeita `active=false`; limite de 200 conta apenas ativas
  (`CategorizationRuleIT` e `RuleFormDialog.test.tsx`).
- **T150**: seleção “todos os N” reflete checkboxes, exclusões explícitas, limpeza em mudança de
  filtro/back-forward e contagem com faixa de valor
  (`Transactions.test.tsx`, `CategorizationBatchIT`, `excludedTransactionIds` no contrato).
- **T151**: paginação profunda busca todas as páginas intermediárias até `page=N`
  (`Transactions.test.tsx`).
- **T152**: fragmentos de 1 caractere gerados por apóstrofo/hífen/barra são descartados quando há
  termo válido (`SearchQueryParserTest` e `TransactionSearchIT`).
- **T153**: busca valida `minAmount <= maxAmount` e moeda ISO-4217 com erro 422 estável
  (`SearchQueryParserTest` e `TransactionSearchIT`).
- **T154**: `SearchBackfillScheduler` chama `runTick` também com a flag desligada e marca `PAUSED`
  (`SearchIndexBackfillIT`).
- **T155**: descrição vazia/ilegível sem tokens reporta falha sanitizada em vez de resetar o backfill
  para sempre (`SearchIndexBackfillIT`).
- **T156**: flags de rollback bloqueiam novas correções de categoria, regras e lotes; reversão pelo
  histórico continua disponível (`CategorizationRuleIT`, `CategorizationBatchIT`,
  `TransactionCorrectionIT`).
- **T157**: `BackupRestoreIT` reconstrói índice restaurado com `key_version` incompatível e só então
  declara `FULL` (`BackupRestoreIT`).
- **T158**: códigos de proteção de lote/regra são exibidos como rótulos humanos
  (`BatchPreviewDialog.test.tsx`).
- **T159**: contrato atualizado para 75 paths/102 operações, `excludedTransactionIds` documentado e
  warning de paths ambíguos registrado como aceito; `schema.d.ts` regenerado.

**Gates executados:** `cd server && ./mvnw verify` — 379 testes, 0 falhas, 1 skipped; `cd client &&
npm run verify` — 71 arquivos/387 testes, 0 falhas, build e contrato válidos; `npm run format:check`
limpo; `npm run test:e2e` — 138 execuções, 0 falhas; `npm run screenshots` — 322 capturas, 0
falhas; `npm run openapi:check` retorna 0 com o único warning de paths ambíguos documentado.

## 9. Convergence Phase 14 (2026-11-25)

- **T160**: prévia/aplicação `mode=RULE` nunca inclui `USER_OVERRIDE`, mesmo com
  `includeProtected=true`; apply recusa lote RULE que tente reclassificar override
  (`CategorizationRuleIT`).
- **T161**: descrição legível sem tokens (vazia, pontuação ou caracteres curtos) grava marcador HMAC
  opaco, remove tokens antigos e conta na cobertura; importação/backfill não falham nem entram em
  loop (`TransactionSearchIndexServiceTest`, `SearchIndexBackfillIT`).
- **T162**: confirmação de correspondência recusa perna que já participa de outro par confirmado com
  `MATCH_INCOMPATIBLE` sem alterar estado (`InternalMatchIT`).
- **T163**: `LocalCategorizationServiceTest` cobre prioridade, especificidade, antiguidade e
  repetibilidade; `CategoryBatchView.Conflict` expõe `specificity`/`winnerReason` e a UI exibe o
  desempate (`CategorizationRuleIT`, `RulePreviewDialog.test.tsx`).
- **T164**: formulário preserva `matcherKind=null` em regras conta/tipo e não envia matcher vazio
  (`RuleFormDialog.test.tsx`).
- **T165**: lista completa permanece presa ao lote aplicado/desfeito, mesmo quando a prévia é
  recriada (`BatchPreviewDialog.test.tsx`, `RulePreviewDialog.test.tsx`).
- **T166**: reembolso importado vinculado em lote herda categoria e proveniência do original
  (`ImportIntegrityIT`).
- **T167**: `V027` adiciona `applied_version`; o undo ignora transações alteradas depois do lote,
  registrando `TRANSACTION_CHANGED` (`MigrationIT`, `CategorizationBatchIT`).
- **T168**: filtros/correção exibem a moeda efetiva ou rótulo neutro em vez de “R$” fixo
  (`Transactions.test.tsx`, `CorrectionDialog.test.tsx`).
- **T169**: `TOKEN` exige um único token normalizado de 2–64 caracteres; frase e 1 caractere são
  recusados com `RULE_INVALID_MATCHER` (`CategorizationRuleIT`).
- **T170**: prévia de regra mostra categoria de destino e categoria/origem anteriores
  (`RulePreviewDialog.test.tsx`).
- **T171**: limite de 200 regras ativas vale também na reativação/edição, com `RULE_TOO_MANY`
  (`CategorizationRuleIT`).
- **T172**: rótulo acessível da busca deixa de prometer “todas as transações” quando a cobertura é
  parcial (`Transactions.test.tsx`).

**Gates executados:** `cd server && ./mvnw verify` — **388 testes, 0 falhas, 1 skipped**;
`cd client && npm run test` — **72 arquivos/393 testes, 0 falhas**; `npm run test:e2e` — **138
execuções, 0 falhas**; `npm run screenshots -- --grep "22-transactions|25-reconciliation|30-categories"`
— **43 capturas, 0 falhas**; `npm run openapi:check` — 0, com o warning de paths ambíguos aceito;
`npm run format:check` — limpo. `SearchPerformanceIT` permanece opt-in.

## 10. Convergence Phase 15 (2026-11-25)

- **T173**: `CategoryNatureGuard`/`CategoryMovementGuard` passam a reconhecer par interno confirmado
  (`reconciliationState=MATCHED`), categoria de transferência existente e pagamento de fatura em
  correção, regra, lote, lançamento manual e mudança/desassociação de categoria; `InternalMatchIT`
  prova a recusa de despesa em perna confirmada e `CategorizationRuleIT` cobre regra sem tipo.
- **T174**: regras só são avaliadas em transações novas; reimportar uma transação existente preserva
  `PROVIDER`/`DEFAULT_TAXONOMY` até preview RULE explícito (`CategorizationRuleIT`).
- **T175**: `TransactionImportService` grava transação e índice na mesma transação por item
  (`TransactionTemplate`), evitando transação visível sem tokens.
- **T176**: ciphertext ilegível de descrição efetiva/fonte não apaga mais tokens; preserva o índice e
  registra `DEGRADED` (`TransactionSearchIndexServiceTest`).
- **T177**: estado `COMPLETED` com tokens faltantes volta a `DEGRADED` e é reconstruído pelo backfill
  (`SearchIndexBackfillIT`).
- **T178**: cursor de faixa de valor usa a ordem unsigned do PostgreSQL; teste unitário cobre UUIDs
  com bit alto e datas iguais (`TransactionSearchCursorTest`).
- **T179**: apply RULE invalida preview quando qualquer regra é criada/editada depois dele
  (`CategorizationRuleIT`).
- **T180**: `V028` adiciona `key_fingerprint`; restore com mesmo `key_version` e material diferente
  retorna `PARTIAL` e reindexa antes de `FULL` (`SearchIndexRotationIT`, `MigrationIT`).
- **T181**: backfills de salário/fatura ignoram `USER_RULE`/`USER_OVERRIDE`.
- **T182**: desativar regra com categoria inativa funciona; reativar valida categoria
  (`CategorizationRuleIT`).
- **T183**: falhas por item preservam o código estável (`CATEGORY_NATURE_CONFLICT`, `SOURCE_REMOVED`
  etc.) e não são mais convertidas em `BATCH_ITEM_FAILED` (`CategorizationBatchIT`).
- **T184**: `SOURCE_REMOVED` é excluído do preview/apply (`CategorizationBatchIT`).
- **T185**: contrato e diálogos expõem `affectedFields` e `natures`.
- **T186**: explicação de conflito é calculada contra os competidores do mesmo candidato.
- **T187**: limites `max-prefix-length`, `min-term-length` e `max-term-length` alimentam normalizador,
  índice e consulta (`SearchTextNormalizerTest`).
- **T188**: métricas `delta.search.backfill.*` (lotes, falhas, duração e cobertura) via Micrometer
  (`SearchMetricsTest`).
- **T189**: filtro de categoria remove “sem categoria” e vice-versa (`TransactionFiltersDrawer.test.tsx`).
- **T190**: “Carregar mais” usa push e Back restaura a página anterior (`Transactions.test.tsx`).
- **T191**: `CategoryQuickEdit` remonta quando a categoria efetiva muda após reversão
  (`CategoryQuickEdit.test.tsx`).
- **T192**: fila de reconciliação pagina, exibe diferença de dias em multi-moeda e anuncia a decisão.
- **T193**: confirmação de correspondência serializa pernas com `pg_advisory_xact_lock`.
- **T194**: erro de busca tem retry e `Retry-After`; vazio é coverage-aware e não mostra zero durante
  carregamento.
- **T195**: contrato/documentação alinhados (`total`, `V022`–`V028`, fingerprint).
- **T196**: `/categories/rules` e drawers/dialogs entraram nas rotas de auditoria axe/responsiva.
- **T197**: teste HTTP de 429+`Retry-After`, `PARTIAL` intermediário do backfill e evidência de
  restore/fingerprint.

**Gates executados:** `cd server && ./mvnw verify` — **396 testes, 0 falhas, 0 erros, 1 skipped**
(`BUILD SUCCESS`; Spotless/Checkstyle/SpotBugs limpos); `cd client && npm run verify` — **73
arquivos/396 testes**, typecheck, lint, build e contrato limpos; `npm run format:check` limpo;
`npm run test:e2e` — **140 execuções, 0 falhas**; `npm run openapi:check` limpo, com o warning de
paths ambíguos já aceito. O `SearchPerformanceIT` permanece opt-in.

## 11. Convergence Phase 16 (2026-11-25)

- **T198**: `CategoryNatureGuard` reconhece categoria `TRANSFER` atual e `provider_category` canônico,
  bloqueia `clearCategory`, troca para `OTHER` e desativação sem destino quando a categoria é o único
  marcador; o lote marca a transação como protegida e a regra de importação mantém a classificação
  de transferência. Coberto em `TransactionCategoryProvenanceIT` e `CategorizationRuleIT`.
- **T199**: `CategoryBatchService.apply` aplica cada item em transação própria, persiste o resultado
  do item fora da transação falha e retorna `PARTIAL`; falha de persistência forçada em um item não
  reverte os demais (`CategorizationBatchIT`).
- **T200**: `InternalMatchDecisionService.confirm` revalida contas, sinais, moeda, janela e tolerância
  antes de confirmar; sugestão alterada depois da criação retorna `MATCH_INCOMPATIBLE` sem mudar
  estados (`InternalMatchIT`).
- **T201**: preview `ALL_FILTER` com `q` passa pelo `SearchRateLimiter`; segunda consulta com limite
  reduzido retorna 429 + `Retry-After` (`CategorizationBatchIT`).
- **T202**: `docs/operations.md`, `quickstart.md` e `qa-evidence.md` alinhados a `V022`–`V028`,
  baseline `V028` e idempotência de lotes/regras.
- **T203**: rótulo acessível da busca é neutro enquanto a cobertura é desconhecida; novo caso em
  `Transactions.test.tsx`.
- **T204**: erro do drawer de transação da reconciliação tem “Tentar novamente” e refetch; novo caso
  em `ReconciliationPage.test.tsx`.

**Gates executados:** `cd server && ./mvnw verify` — **401 testes, 0 falhas, 0 erros, 1 skipped**
(`BUILD SUCCESS`); `cd client && npm run verify` — **73 arquivos/397 testes**, typecheck, lint, build
e contrato limpos; `npm run format:check` limpo; `npm run test:e2e` — **140 execuções, 0 falhas**;
`npm run openapi:check` limpo, com o warning de paths ambíguos já aceito. O `SearchPerformanceIT`
permanece opt-in.
