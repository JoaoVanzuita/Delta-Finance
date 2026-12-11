# Checklist de review

Use este checklist em todo endpoint, tela ou migração novo. Ele complementa os
testes automatizados e o `verify`.

## Backend — endpoint

- [ ] O controller recebe `AuthenticatedUser` e o serviço usa
      `requireId()`; nenhum ID de usuário vem do corpo/query.
- [ ] Toda consulta financeira é escopada por `user_id`; não existe
      `findById`/`deleteById` sem usuário em repositório financeiro.
- [ ] Há teste de isolamento entre dois titulares (404 para o recurso alheio).
- [ ] Entrada vazia do provedor é tratada como inconclusiva quando a API não
      prova cobertura completa.
- [ ] Valores monetários usam `BigDecimal`/`Money`, com a moeda correta.
- [ ] Valores em moeda estrangeira não entram em totais BRL por acidente.
- [ ] GET não escreve, não gera fatura e não recalcula agregado.
- [ ] Erros retornam `ProblemDetail`, sem stack/SQL/segredo.
- [ ] Mutação crítica tem idempotência e auditoria quando aplicável.
- [ ] Contrato OpenAPI foi atualizado e `npm run openapi:check` passa.
- [ ] Comentário/Javadoc descreve a regra, não um ID de tarefa.

## Backend — dados

- [ ] Migração é versionada, idempotente quando possível e documentada.
- [ ] Campos sensíveis são cifrados com `CryptoContext` correto.
- [ ] Leitura cifrada usa `EncryptedValueReader`; corrupção tem política
      explícita.
- [ ] A migração funciona em banco vazio e em banco já existente.
- [ ] Exclusão/retensão preserva o histórico exigido.

## Frontend

- [ ] `queryKey` vem de `lib/query-keys` (sem array literal).
- [ ] Datas, números e moeda usam `lib/format`; não há `new Intl` fora dele.
- [ ] Formulários usam `normalizeMoneyInput`/`parseMoneyInput`.
- [ ] Valores monetários não passam por `Number` para cálculo financeiro.
- [ ] Todas as rotas protegidas têm tratamento de erro e loading.
- [ ] A tela tem estado vazio, erro e sucesso; não mostra zero artificial.
- [ ] `npm run typecheck`, `npm run lint`, `npm run test` e `npm run build`
      passam.

## UI — princípios (auditoria 2026-12-10, seção 3)

- [ ] Todo número tem rótulo visível (micro-rótulo, 11 a 13 px); ícone não substitui rótulo.
- [ ] Cada linha tem um alvo: tocar na linha faz uma coisa; a segunda ação fica dentro do que abriu.
- [ ] Overlay é o `Sheet` (`Dialog` é só um wrapper dele; folha no celular, painel de até `85dvh` no desktop); lista longa é seção de página.
- [ ] "Adicionar" é a linha de rodapé do `ListSection` (`+` e rótulo); "editar" é a própria linha ou o botão "Editar".
- [ ] Texto explicativo só existe quando muda uma decisão; erro e estado vazio dizem o fato em uma linha.
- [ ] Cor tem papel: verde é entrada, vermelho é estouro ou atraso, âmbar é "precisa de você"; a cor de categoria só identifica partes de um todo.
- [ ] A página usa uma das duas larguras: `narrow` (48rem) ou `wide` (72rem) para Início e Patrimônio.

## Performance

- [ ] Novas leituras quentes têm orçamento de query coberto por
      `QueryBudgetIT` quando aplicável.
- [ ] Não foi introduzido N+1 em listas/dashboards.
- [ ] Paginação usa cursor e não carrega histórico inteiro em memória.

## Segurança e privacidade

- [ ] Nenhum segredo, token, hash ou valor financeiro vai para log/auditoria.
- [ ] Rate limit cobre novos pontos de autenticação/reauth.
- [ ] CORS/CSRF/cookies continuam coerentes com o deployment.
- [ ] Exportação não inclui identificadores externos nem credenciais.

## F02 — Revisão da jornada de instituições conectadas

- [ ] Uma única CTA primária por contexto (Contas, Cartões, Dashboard vazio,
      página central e cada etapa do wizard).
- [ ] Nenhum formulário concorrente de Item ID na página central.
- [ ] Copy principal usa “instituição”, “conexão”, “conta”, “cartão”, “código da
      conexão”; termos técnicos só em ajuda.
- [ ] Client Secret write-only, limpo após salvar/fechar; nada em URL/storage.
- [ ] Item ID sempre mascarado; nenhum `itemId`, `accountId` ou `Connect Token`
      como texto principal.
- [ ] Importação inicial não bloqueia navegação; estados pendente/parcial/vazio
      não mostram zero artificial.
- [ ] Contagens de contas e cartões separadas; `accountCount` rotulado como
      “contas e cartões importados”.
- [ ] Três dimensões temporais rotuladas corretamente; provedor nunca é
      “atualização da instituição”.
- [ ] Limite do conector com usada/total/data; `ITEM_UNAVAILABLE` libera vaga.
- [ ] Desativar vs excluir com consequências distintas; exclusão exige
      confirmação deliberada e informa retenção de notas como metadados.
- [ ] Foco, teclado, axe, contraste, alvos de 44 px e responsividade nos estados.
- [ ] OpenAPI e `schema.d.ts` sincronizados; nenhum endpoint de descoberta.
- [ ] Migrations imutáveis: `V021` aditiva; `MigrationIT` verde.
- [ ] Evidências sanitizadas.

## F04 — Busca, categorização e lotes

- [ ] Nenhum texto claro de busca: `transaction_search_token` contém apenas
      IDs, `field_source`, `token_kind`, `token_hmac` (32 bytes), `key_version` e
      `created_at`; não há descrição, termo, merchant, valor, prefixo legível nem
      `LIKE` em texto claro.
- [ ] HMAC inclui `user_id`, domínio e versão da chave; `IndexHmacService` é o
      único caminho de geração e a consulta nunca cruza titulares.
- [ ] Cobertura honesta: `FULL` só com `COMPLETED` na versão ativa e
      `processed_count == total_count` atual; `PARTIAL`/`REBUILDING`/`UNKNOWN`/
      `UNAVAILABLE` têm estado explícito e não viram lista vazia.
- [ ] `indexedCount`/`totalCount` contam transações, nunca tokens; a UI não
      recalcula cobertura nem faz fallback silencioso para busca local.
- [ ] `USER_OVERRIDE` é preservado por importação, regra, lote, undo e
      `clearCategory` (inclusive `category_id = null`), sem reaplicar categoria.
- [ ] Preview de lote persiste exatamente o conjunto exibido, com
      `expected_version`; apply não alcança itens fora do preview e divergência
      retorna `BATCH_STALE` sem alterar nada.
- [ ] Apply/undo são idempotentes e por registro; undo respeita a janela de 24 h,
      não sobrescreve override/regra posterior e marca
      `REVERTED`/`PARTIAL_REVERTED`/`UNDO_SKIPPED` corretamente.
- [ ] Regra é determinística: prioridade, especificidade, antiguidade e `id`;
      sem regex, IA ou serviço externo; `definition_version` só muda em edição
      semântica. Sugestão (`suggested*`) é somente leitura.
- [ ] Avaliação de regra exige categoria ativa e `CategoryNatureGuard`; regra
      sem tipo não transforma transferência/pagamento de fatura em receita/despesa.
- [ ] Aplicação retroativa de regra grava `USER_RULE` com regra/versão; undo
      restaura origem/regra/versão e `revert` restaura a classificação anterior.
- [ ] Overrides só entram no lote com `includeProtected=true` explícito e
      identificação individual; o padrão continua protegido.
- [ ] Idempotência cobre preview/apply/undo de lote e CRUD/preview/revert de
      regra; repetir a mesma chave devolve a mesma resposta.
- [ ] Conflito de regra exibe a regra vencedora real e a contagem de candidatos
      vencidos; a regra-alvo não é apresentada como vencedora quando perde.
- [ ] Aplicação de regra mostra aplicados/falhas por transação e permite repetir
      apenas os falhos.
- [ ] Motivo opcional de correção é cifrado (`reason_enc`), exibido no histórico
      e nunca aparece em log/erro/exportação; entra no `KeyRotationJob`.
- [ ] `externalIdMasked` expõe no máximo os últimos 4 caracteres; o ID integral
      não aparece em API, URL, log ou screenshot.
- [ ] Sem N+1: categorias/regras da página são carregadas em lote e
      `QueryBudgetIT` cobre a busca; paginação usa cursor.
- [ ] Limites aplicados no backend: 5 termos, 2–64 caracteres, prefixo 3–20,
      varredura de valor até 20.000, rate limit 30/min e timeout de 5 s.
- [ ] `provider_category_enc`, `categorization_rule.name_enc`,
      `matcher_value_enc` e `transaction_correction.reason_enc` são cifrados e
      entram no `KeyRotationJob`; nome, condição, motivo, termo, descrição, valor
      e HMAC não vão para log/erro/exportação.
- [ ] Contrato e schema sincronizados: `openapi.yaml`, `schema.d.ts`,
      `npm run openapi:check`, `TransactionPage.total/coverage` e os novos
      endpoints de detalhe/histórico/regras/lotes.
- [ ] Isolamento A/B cobre busca, detalhe, preview, apply, undo, regras e
      histórico; recurso alheio responde 404 sem revelar existência.
- [ ] Migrations `V022`–`V028` aditivas, `MigrationIT` verde e nenhuma migration
      aplicada editada. Screenshots/evidências sanitizadas.
- [ ] Performance medida e registrada para busca de 10.000 transações, preview
      de 10.000 candidatos, rate limit e limites de varredura/timeout.

## F06 — Orçamento mensal por categoria

- [x] Leitura e escrita usam o titular da sessão; categoria, limite, cursor e
      origem alheios retornam 404 indistinguível (`BudgetIT`,
      `FinalIsolationIT`, `OwnershipGuardTest`).
- [x] PUT/DELETE exigem `Budget-Precondition`; replay, ausência, conflito de
      versão, recriação e 204 repetido estão cobertos por `BudgetIT` e
      `BudgetConcurrencyIT`.
- [x] O valor é cifrado com UUID estável no AAD, entra na rotação
      (`KeyRotationIT`), na exportação e na exclusão da conta (`ExportIT`).
- [x] Gasto usa a mesma projeção do Dashboard; abatimentos, teto local, teto do
      período, redistribuição e excedente são cobertos por
      `SpendingAllocationTest`, `BudgetEntriesIT` e `FinalDashboardIT`.
- [x] Elegibilidade e exclusões são cobertas por `SpendingEligibilityTest`,
      `BudgetEntriesIT` e `BudgetRecalculationIT`.
- [x] Limite geral é independente dos individuais, não é copiado entre meses e
      sobrevive à remoção de limites individuais (`BudgetHistoryIT`).
- [x] `Spending-Revision`/`SPENDING_VIEW_CHANGED` protegem abertura e
      continuação; cursor é opaco, vinculado ao titular, filtros e revisão.
- [x] `npm run openapi:check` passa com `openapi.yaml` e `schema.d.ts`
      sincronizados.
- [x] `QueryBudgetIT` mede 46 consultas com 1 categoria e 48 com 50 categorias;
      Dashboard com 50 categorias mede 70 consultas, abaixo do teto de 80.
- [x] E2E de orçamento cobre desktop/celular, editor, drawer, exclusões,
      histórico, links de origem e axe; capturas de resumo, erro e drawer foram
      geradas nos dois viewports.
- [x] Exceção registrada para o aceite com cinco participantes
      (SC-001/SC-004): dispensado neste ambiente; roteiro e evidência
      alternativa em `specs/008-orcamento-mensal-categoria/quickstart.md`.

## F07 — Lançamentos recorrentes

- [x] Leitura, busca, resumo, cursor, prévia e comandos usam o titular da
      sessão; IDs alheios respondem 404 indistinguível (`Recurring*ContractIT`).
- [x] Escritas exigem CSRF; respostas usam `no-store`.
- [x] Prever, associar e desfazer não alteram saldo, extrato, fatura nem
      orçamento (`RecurringRealizedIT`, `RecurringCardIT`).
- [x] Um vínculo ativo por ocorrência e por lançamento sob disputa
      (`RecurringMatchConcurrencyIT`).
- [x] Nome e quantias cifrados, com rotação, exportação, exclusão de titular e
      expurgo no descarte (`KeyRotationIT`, `ExportIT`, `RecurringPrivacyIT`).
- [x] Copy, axe e larguras de 320 a 1280 px nas telas da F07.
- [ ] Compreensão da prévia com cinco pessoas (SC-002).
- [ ] Planos de consulta em extrato denso.
- [ ] Smoke integrado com API e banco reais pela interface.

## F17 — Rendimento dos investimentos

- [x] Leitura e escrita usam o titular da sessão; IDs de posição, conta e conexão alheios
      retornam 404 indistinguível (`InvestmentReturnIT`, `InvestmentPerimeterSuggestionIT`).
- [x] Migração V038 aditiva, única por titular, com FK em cascata; banco vazio e upgrade da
      V037 cobertos por `MigrationIT`.
- [x] Rótulo e taxa cifrados com o UUID persistido no AAD, incluídos em exportação,
      exclusão e rotação (`ExportIT`, `AccountLifecycleIT`, `KeyRotationIT`).
- [x] Upsert concorrente mantém uma linha e um UUID vencedor; repetição e alteração são
      cobertas por `InvestmentPreferenceIT`.
- [x] Auditoria `INVESTMENT_PREFERENCE_UPDATED` sem rótulo ou taxa em claro.
- [x] GET `/investments/returns` não escreve, aceita no máximo 36 meses e rejeita mês
      futuro, intervalo invertido e classe desconhecida com 422.
- [x] Dietz calculado no servidor com `BigDecimal`; o cliente só formata e mascara.
- [x] Zero conhecido (`0.000000`) e indisponível (`null`) são distintos; base inválida não
      vira 0,00%.
- [x] Posição estrangeira fica fora do BRL; deduplicação compara moeda e a moeda de origem
      não é descartada (`InvestmentReturnIncomeIT`).
- [x] Paridade ao centavo entre Proventos e Rendimento no mesmo recorte BRL.
- [x] Crédito BRL sem posição entra no total e recebe `CLASS_UNATTRIBUTED` no filtro.
- [x] Captura de snapshot preserva posições encerradas e indisponíveis como itens
      excluídos, sem alterar totais (`WealthSnapshotIT`).
- [x] `queryKey`, datas, moeda e máscara usam `lib/query-keys`, `lib/format` e
      `useValueVisibility`; sem cálculo financeiro no cliente.
- [x] Aba Rendimento tem estados de carregamento, erro, vazio, parcial, indisponível e
      sessão expirada (erro da consulta).
- [x] Tabela equivalente ao gráfico, navegação por teclado e axe em 320–1280 px.
- [x] Série longa medida: 14 consultas e 18 ms; 36 meses aceitos, 37 rejeitados.
- [x] OpenAPI e `schema.d.ts` sincronizados; `npm run openapi:check` verde.
- [x] `./mvnw verify`, `npm run verify` e e2e de investimentos/patrimônio verdes.
