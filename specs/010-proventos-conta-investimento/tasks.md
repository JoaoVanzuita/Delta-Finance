---
description: "Tarefas de implementação e validação da E01"
---

# Tasks: E01 — Proventos de conta de investimento

**Input** · [Especificação](spec.md), [plano](plan.md), [pesquisa](research.md), [modelo](data-model.md), [API](contracts/api.md), [interface](contracts/interface.md) e [roteiro de validação](quickstart.md).

**Prerequisites** · Branch `feature/investment-income-from-account`, HEAD `b856ca8`. A inspeção de 04/12/2026 confirmou:
- `InvestmentQueryService.income` lê só `INTEREST` e manuais;
- `InvestmentIncomeItem.source` aceita só `PROVIDER`/`MANUAL`, e `investmentId` é obrigatório;
- não há leitura de créditos `rendimentos` em Investimentos (`InvestmentContributionService.bankFlows` os ignora de propósito);
- `returnTo` de Transações aceita só `/budgets`;
- `invalidateDashboard` não invalida `investments`.
- a aba Proventos não tem filtro de período (`investmentIncome()` sem datas; API com 12 meses);
- o formulário manual só aparece no drawer, cuja descrição é “Proventos do período.”;
- o retorno de Transações exibe “Voltar à composição”;
- o stub `client/src/test/investmentsApiStub.ts` recalcula a origem só com instituição e manual e ignora o período;
- `InvestmentIncomeSection.tsx` agrega “Por ativo” no cliente (`addDecimals` na soma, `Number` na ordem e no percentual), o que a constituição XI proíbe; o agrupamento passa a vir da API (`byAsset`);
- os ADRs vão até `docs/adr/0014-recurring.md`.

Baseline: [INV-012 e INV-025](../002-baseline-inventory/baseline/baseline-feature-inventory.md) (`implemented`, renda sem banco), [INV-005, INV-006, INV-010 e INV-011](../002-baseline-inventory/baseline/baseline-feature-inventory.md) (reuso), [INV-FIN-006, 007, 016 e 023](../002-baseline-inventory/baseline/baseline-invariants.md), [G1, G3, G4, G5, G6 e G7](../002-baseline-inventory/baseline/baseline-guardrails.md) e [FLOW-SYNC-CONNECTION](../002-baseline-inventory/baseline/baseline-flows.md) (inalterado). A baseline não tem entrada `not_found` para “proventos de conta”. A ausência é registrada em T001 a partir do código atual.

**Tests** · Cada história começa pelos testes: escreva-os e veja a falha esperada antes de implementar. Os dados são sintéticos (tickers públicos, valores fictícios, descrições genéricas). O Pluggy é sempre simulado por `PluggyStub` (G3). Nenhuma tarefa está concluída.

## Format: `[ID] [P?] [Story] Description`

- Depois do marcador de história vem a área: `[BE]`, `[FE]`, `[UX]`, `[QA]` ou `[DOC]`. Cada linha informa arquivos, requisitos (FR/SC/AC da spec) e dependências diretas.
- `[P]` marca só tarefas que editam arquivos que nenhuma outra tarefa pendente do mesmo lote edita.
- **Mapa de histórias** · As histórias de tarefa seguem o pedido de 04/12/2026 e cobrem as histórias da spec assim:

| História de tarefa | Spec |
| --- | --- |
| US1 | US1-1 e US1-5 (elegibilidade e origem) |
| US2 | US1-2 a US1-4 |
| US3 | US2 e US4-2/US4-3 (backend) |
| US4 | US1-5 e FR-013/FR-014 |
| US5 | US3, US4 e US5 (interface) |
| US6 | FR-016 a FR-019, FR-032 a FR-034, SC-004, SC-006 e SC-008 |

## Path Conventions

Caminhos relativos à raiz.
- **Backend** · `server/src/main/java/com/deltafinance/investments/application/` (abreviado `inv/app/`) e `server/src/test/java/com/deltafinance/{unit/investments,integration}/`. O pacote `unit/investments` é **novo**.
- **Frontend** · `client/src/features/investments/`, `client/src/features/transactions/`, `client/src/lib/` e `client/e2e/`.
- **Contrato** · `specs/001-finance/contracts/openapi.yaml` → `client/src/lib/api/schema.d.ts`.
- **Escopo proibido** · Sem migration (última continua sendo a atual em `db/migration`). Nada muda em `PluggySyncService`, `SyncScheduler`, fila, retry ou importadores, nem no cálculo do Dashboard.

**Aceitação comum às tarefas de interface** · Os asserts ficam escopados à região e ao viewport. Cada fato aparece uma vez entre título, badge, hint e valor. Preservar `aria-label`, sr-only, status de carregamento e foco. Hint só quando muda decisão. O vazio descreve o período em uma frase; o próximo passo é a CTA do contexto, sem repeti-la. Plural real. Sem zero nem “Não informado” para dado inaplicável.

**Asserts negativos comuns** (resumo e aba Proventos) · Texto visível sem `/inventad|não inventa|não é tratada como zero|nada é alterado|total autoritativo|domínio|frescor|evidência|consentimento|snapshot|perímetro|índice|atribuição|quitação|recorte|fallback|backfill|taxonomia/i` e sem `/\((ões|s|ns)\)/`. Texto do próprio titular, como a descrição da transação, não passa por esse filtro.

**Segurança comum às consultas** · Cada nova leitura tem caso A/B: titular da sessão, 404 indistinguível para ID de outro titular, nenhum log com descrição, valor ou ticker, nenhum texto sensível em fixture.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose** · Registrar a ausência atual e preparar fixtures sintéticas reutilizáveis.

- [X] T001 [DOC] Registrar em `specs/010-proventos-conta-investimento/research.md` (seção “Estado atual verificado”) a confirmação de ausência no HEAD da implementação:
  - `rg -n '"BANK"' server/src/main/java/com/deltafinance/investments` não encontra origem `BANK` de provento;
  - o enum `source` do `InvestmentIncomeItem` é `[PROVIDER, MANUAL]` no OpenAPI;
  - nenhuma leitura de `rendimentos` em `investments/application`, além do descarte em `bankFlows`.

  Registrar também data, commit e o reuso de `listForReporting` (INV-005), `CategoryService` (INV-006), `InternalMatch`/`ReconciliationState` (INV-010) e INV-012. Ref. FR-001, FR-003. Dep. nenhuma.

- [X] T002 [QA] Criar `server/src/test/java/com/deltafinance/integration/InvestmentBankIncomeIT.java` só com o fixture, sem asserts de comportamento, seguindo o padrão de `InvestmentContributionIT`: `PLUGGY.addAccount`, `addTransaction` e marcação via `PUT /api/v1/accounts/{id}/investment`.

  O fixture cria dois titulares, A e B, cada um com integração e item próprios:
  - conta de corretora sintética marcada como investimento;
  - cinco créditos `rendimentos` em 16/11/2026 (BBBB11, DDDD11, EEEE11, CCCC11, AAAA11), com valores fictícios cuja soma o teste conhece;
  - posições com esses códigos.

  Os dados reais não entram em fixture (G6/G10). Ref. SC-001, SC-004. Dep. T001.

**Checkpoint** · Ausência registrada e fixture compilando.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose** · Contrato e ponto único de agregação sem mudar o comportamento atual. Toda história depende desta fase.

- [X] T003 [BE] Ampliar `inv/app/InvestmentIncomeView.java`:
  - `Item` ganha `UUID transactionId` e `PossibleDuplicate possibleDuplicate`;
  - novo record `PossibleDuplicate(UUID transactionId, LocalDate date, String amount)`;
  - `investmentId` passa a aceitar nulo;
  - `InvestmentIncomeView` ganha `List<Asset> byAsset`, com o record `Asset(UUID investmentId, String investmentName, String code, String amount, int count, String sharePercent)`.

  Preencher com `null` (e `byAsset` vazio) nas construções de `inv/app/InvestmentQueryService.java` e mapear em `server/src/main/java/com/deltafinance/investments/api/InvestmentIncomeResponse.java`. Sem mudança de valores. Validação: `InvestmentIncomeIT` e `InvestmentDashboardIT` verdes sem edição. Ref. FR-017, FR-023, FR-035, [api.md](contracts/api.md). Dep. nenhuma.

- [X] T004 [BE] [DOC] Atualizar o contrato e regenerar os tipos **na mesma tarefa**. Em `specs/001-finance/contracts/openapi.yaml`:
  - enums `InvestmentIncome.source` e `InvestmentOverview.incomeSource` = `[PROVIDER, MANUAL, BANK, MIXED, UNAVAILABLE]`;
  - `InvestmentIncomeItem.source` = `[PROVIDER, MANUAL, BANK]`;
  - `required` sem `investmentId`; `investmentId: [string, "null"]`;
  - novos `transactionId: [string, "null"]` (“Preenchido somente quando source = BANK”) e `possibleDuplicate` (`null` ou `$ref InvestmentIncomePossibleDuplicate`, “Somente em MANUAL”);
  - novo schema `InvestmentIncomePossibleDuplicate` com `required [transactionId, date, amount]`;
  - `InvestmentIncome.byAsset` obrigatório, array de `InvestmentIncomeAsset` (`investmentId`, `investmentName` e `code` anuláveis; `amount`, `count` e `sharePercent` obrigatórios).

  Depois, `cd client && npm run openapi:types`. Validação: `npm run openapi:check` limpo, `ContractSurfaceIT` verde (a superfície de rotas não muda). Ref. FR-016 a FR-019, FR-023, G7. Dep. T003.

- [X] T005 [BE] Criar `inv/app/ResolvedIncomeLedger.java`, um record imutável com a lista de itens e as projeções `forPeriod(from,to)`, `byAsset(from,to)` e `totalByInvestment()`. `byAsset` agrupa por `investmentId`, depois por `code` e, sem os dois, em um grupo único; soma em `BigDecimal`; `sharePercent` com 1 casa `HALF_EVEN` (“0.0” com total zero); ordem por valor decrescente, nome e código. Teste em `server/src/test/java/com/deltafinance/unit/investments/ResolvedIncomeLedgerTest.java` (escrito antes): agrupamento por posição, por código e grupo sem código; `sharePercent` 1 casa `HALF_EVEN` (ex.: 1/3 → “33.3”, 2/3 → “66.7”); total zero → “0.0”; empate de valor ordenado por nome e depois código; soma dos grupos = total. Criar também `inv/app/InvestmentIncomeAggregationService.java`, que monta o livro de todo o histórico com as fontes **atuais**: `INTEREST` não removidos (bruto) e manuais de todo o histórico via `InvestmentIncomeService`. Sem banco ainda. Ref. FR-003, FR-023, R1, constituição XI. Dep. T003.

- [X] T006 [BE] Fazer `InvestmentQueryService.income` e `overview` consumirem `ledger.forPeriod`; `income` preenche `byAsset` com `ledger.byAsset`. A regra da origem de topo vira uma função única: uma origem → a própria; duas ou mais → `MIXED`; nenhuma → `UNAVAILABLE`. Arquivo `inv/app/InvestmentQueryService.java`. Regressão INV-012: `InvestmentDashboardIT.listaProventosPorMesEItem` e `InvestmentIncomeIT` verdes, sem alterar os asserts existentes. Único acréscimo, em `InvestmentDashboardIT.listaProventosPorMesEItem`: `byAsset` com soma igual ao total e contagens iguais a `items.length`. Ref. FR-013, FR-016, FR-023, constituição XI. Dep. T005.

- [X] T007 [BE] Fazer `holdingsAll` e `holding` usarem `ledger.totalByInvestment()` em `incomeTotal`. `flows()` deixa de somar `INTEREST` e mantém `BUY`, `SELL` e `AMORTIZATION`. Arquivo `inv/app/InvestmentQueryService.java`. Regressão: `InvestmentDashboardIT.derivaCustoDasComprasQuandoProvedorNaoInformaCusto` e `resumePosicoesAlocacaoECobertura` verdes, e `WealthIT` verde (patrimônio usa só o saldo). Ref. FR-013. Dep. T006.

**Checkpoint** · API com o contrato novo, mesmos números de antes. Agregação única pronta.

---

## Phase 3: User Story 1 — Crédito de rendimento aparece com origem BANK (Priority: P1) 🎯 MVP

**Goal** · Créditos elegíveis da conta de investimento entram em `/investments/income` como `BANK`, com `transactionId` e `editable = false`.

**Independent Test** · Com o fixture de T002, `GET /investments/income?from=2026-11-01&to=2026-11-30` como A retorna cinco itens `BANK`, total igual à soma do fixture e `source = BANK`. Como B, nenhum item de A.

### Tests for User Story 1

- [X] T008 [P] [US1] [QA] Criar `server/src/test/java/com/deltafinance/unit/investments/BankIncomeEligibilityTest.java`. Elegível só quando todas as condições valem: conta `investmentAccount`, BRL e não `CREDIT`; transação `CREDIT`; status `POSTED`/`RECONCILED`; categoria = `rendimentos`; `reconciliationState ≠ MATCHED`; moeda BRL; valor > 0.

  Um caso negativo por condição:
  - conta não marcada;
  - outra categoria `INCOME`;
  - `PENDING`;
  - `SOURCE_REMOVED`;
  - `REFUND`;
  - `CHARGEBACK`;
  - `TRANSFER`;
  - `MATCHED`;
  - conta USD e transação USD;
  - valor 0.

  Ref. FR-001, FR-002, INV-FIN-006, INV-FIN-016. Dep. T002.
- [X] T009 [US1] [QA] Em `InvestmentBankIncomeIT.java`, adicionar:
  - (a) os cinco créditos como `BANK`, com `transactionId` não nulo, `id` nulo, `editable=false` e `possibleDuplicate` nulo; total = soma do fixture; `byMonth` `2026-11` com contagem 5; `byAsset` com cinco grupos de contagem 1 e soma igual ao total; `source=BANK`;
  - (b) exclusões, criando um crédito por caso negativo de T008 e verificando que nenhum aparece;
  - (c) correção de valor via `PATCH /api/v1/transactions/{id}` refletida (INV-FIN-007);
  - (d) titular B sem itens de A, mesmo com tickers iguais;
  - (e) o filtro de período exclui créditos fora do intervalo;
  - (f) um crédito `PENDING` não aparece e, depois de efetivado para `POSTED` pelo fluxo existente do stub, aparece na leitura seguinte;
  - (g) com o `PluggyStub` falhando na próxima sincronização, os itens `BANK` continuam na leitura com os mesmos valores (Edge Case “Instituição indisponível”).

  Ref. FR-001 a FR-003, FR-032, SC-001, SC-003, SC-004, Edge Cases. Dep. T008.

### Implementation for User Story 1

- [X] T010 [US1] [BE] Criar `inv/app/BankIncomeEligibility.java`: predicado puro sobre `AccountView` + `TransactionView` com as regras de T008. Ref. FR-001. Dep. T008.
- [X] T011 [US1] [BE] Em `InvestmentIncomeAggregationService.java`, ler os créditos:
  1. contas de `AccountQueryService.list(userId)` com `investmentAccount`, BRL e `type ≠ CREDIT`;
  2. `rendimentosId = CategoryService.predefinedCategoryId(userId, "rendimentos")` (nulo → sem itens);
  3. por conta, `TransactionQueryService.listForReporting(userId, 1970-01-01, today+1, accountId, rendimentosId, CREDIT, null, [POSTED, RECONCILED])`;
  4. filtrar com `BankIncomeEligibility`;
  5. criar itens `BANK` (`editable=false`, `transactionId`, valor efetivo, `incomeType` provisório `OTHER`, `investmentId` nulo).

  Nenhum log com descrição, valor ou ticker. Não tocar em `PluggySyncService` nem nos importadores (G1/G3, INV-FIN-023). Validação: T008 e T009 verdes. Ref. FR-001 a FR-003, FR-017, FR-033, FR-034. Dep. T010, T007.
- [X] T012 [US1] [QA] Em `server/src/test/java/com/deltafinance/integration/InvestmentIncomeIT.java`, adicionar `PATCH` e `DELETE` de provento manual (`/api/v1/investments/income/{id}`) usando o `transactionId` de um item `BANK` do próprio titular e de outro titular: ambos → 404 `ProblemDetail`, sem efeito. Os testes existentes ficam verdes sem edição (regressão INV-012). Ref. FR-018. Dep. T011.

**Checkpoint** · MVP backend: o titular vê os créditos como proventos `BANK`.

---

## Phase 4: User Story 2 — Atribuição à posição por ticker e tipo (Priority: P1)

**Goal** · Cada crédito ganha código, posição (preferindo a mesma conexão) e tipo.

**Independent Test** · Com o fixture de T002, os cinco itens trazem `code` e `investmentId` corretos e `incomeType = RENT`. Um crédito sem ticker aparece com `investmentId` e `code` nulos e entra no total.

### Tests for User Story 2

- [X] T013 [P] [US2] [QA] Criar `server/src/test/java/com/deltafinance/unit/investments/BankIncomeClassifierTest.java`:
  - **Extração** · “Rendimento AAAA11”→`AAAA11`; “jcp itsa4”→`ITSA4`; “PETR4F”→`PETR4`; “AAAA11 e CCCC11”→nulo; “TED recebida”→nulo; “XAAAA11X”→nulo.
  - **Tipo** · “JCP AAAA11”→`JCP`; “Juros sobre capital ITSA4”→`JCP`; `…11`→`RENT`; `…3/4/5/6`→`DIVIDEND`; sem código→`OTHER`.
  - **Atribuição** · Mesma conexão vence outra conexão; duas posições fora da conexão → nulo; na mesma conexão, ativa vence encerrada; só encerrada → atribui; sem posição → nulo com código preservado.

  Ref. FR-004 a FR-007, R3 a R5. Dep. T011.
- [X] T014 [US2] [QA] Em `InvestmentBankIncomeIT.java`, adicionar:
  - (a) os cinco itens com `code` e `investmentId` das posições do fixture e `incomeType=RENT`;
  - (b) AAAA11 também em outra conexão de A: atribuído à mesma conexão da conta;
  - (c) crédito sem ticker: `investmentId=null`, `code=null`, incluído no total;
  - (d) ticker sem posição: `code` preservado e `investmentId=null`;
  - (e) a posição de B com o mesmo ticker nunca recebe crédito de A;
  - (f) `byAsset` com um grupo por código para os sem posição, um grupo sem código, ordem por valor e `sharePercent` com 1 casa ([quickstart IT-1b](quickstart.md)).

  Ref. FR-005, FR-006, FR-023, FR-032, US1-2 a US1-4. Dep. T013.

### Implementation for User Story 2

- [X] T015 [US2] [BE] Criar `inv/app/BankIncomeClassifier.java`, puro:
  - normalização (maiúsculas, sem acento);
  - regex `(?<![A-Z0-9])([A-Z]{4}\d{1,2})F?(?![A-Z0-9])` com contagem de códigos distintos;
  - tipo na ordem `JCP` → `11` → `3/4/5/6` → `OTHER`;
  - escolha da posição pela ordem de R4.

  Ref. FR-004 a FR-007. Dep. T013.
- [X] T016 [US2] [BE] Em `InvestmentIncomeAggregationService.java`:
  1. indexar as posições do titular, inclusive encerradas, pelo código decifrado de `code_enc` em memória (`EncryptedValueReader`, sem persistir);
  2. obter a conexão por `AccountQueryService.connectionIdsByAccount`;
  3. aplicar `BankIncomeClassifier`;
  4. preencher `investmentId`, `investmentName`, `code` e `type` da posição, ou o código extraído quando não houver posição.

  Validação: T013 e T014 verdes. Ref. FR-004 a FR-007. Dep. T015.

**Checkpoint** · Itens `BANK` atribuídos e tipados.

---

## Phase 5: User Story 3 — Deduplicação contra provedor e manual (Priority: P1)

**Goal** · Instituição e manual suprimem o crédito compatível, um para um. Manual divergente fica marcado.

**Independent Test** · Um `INTEREST` compatível no stub (CCCC11) e um manual compatível (BBBB11) suprimem os créditos correspondentes. Um manual divergente (EEEE11) recebe `possibleDuplicate`. O total conta cada pagamento uma vez.

### Tests for User Story 3

- [X] T017 [P] [US3] [QA] Criar `server/src/test/java/com/deltafinance/unit/investments/BankIncomeMatcherTest.java`:
  - **Referências** · líquido; bruto; 85% do bruto para JCP (manual `JCP`, descrição da instituição com JCP, crédito JCP). Bruto R$ 100,00 casa com crédito R$ 85,00; não casa sem JCP.
  - **Tolerâncias** · diferença 0,01 casa e 0,02 não; Δ 5 dias casa e Δ 6 não.
  - **Um para um** · Dois créditos iguais no mesmo dia × 1 referência → suprime só o de menor `transactionId`. Dois × dois → ambos suprimidos.
  - **Desempate** · Menor Δ, depois data mais antiga.
  - **Escopo** · Item sem posição nunca suprimido. Instituição × manual equivalentes: os dois mantidos (FR-011).
  - **`possibleDuplicate`** · Só em MANUAL sem par, apontando o crédito mais próximo.
  - **Determinismo** · Mesmo resultado em duas execuções com entrada embaralhada.

  Ref. FR-008 a FR-012, FR-035, R6, R7. Dep. T016.
- [X] T018 [US3] [QA] Em `InvestmentBankIncomeIT.java`, adicionar:
  - (a) `INTEREST` compatível para CCCC11 via `PLUGGY` e nova sincronização pelo fluxo existente (FLOW-SYNC-CONNECTION, sem alterá-lo): 4 `BANK` + 1 `PROVIDER`, `source=MIXED`, total sem duplicidade;
  - (b) manual compatível para BBBB11: só MANUAL;
  - (c) manual de R$ 45,00 para EEEE11, divergente: MANUAL com `possibleDuplicate` (`transactionId`, data e valor do crédito) e o `BANK` mantido;
  - (d) manual JCP bruto × crédito “JCP” líquido: só MANUAL;
  - (e) `INTEREST` em 30/11 × crédito em 02/12, consultando dezembro: o crédito não aparece;
  - (f) excluir o manual da letra (b): o `BANK` volta;
  - (g) regressão de `INTEREST` + manual equivalentes: os dois aparecem.

  Ref. FR-008 a FR-012, FR-035, US2-1 a US2-7, US4-2, US4-3. Dep. T017.

### Implementation for User Story 3

- [X] T019 [US3] [BE] Criar `inv/app/BankIncomeMatcher.java`, puro. Recebe referências (`key`, `investmentId`, `date`, `gross`, `net`, `isJcp`) e candidatos `BANK`. Monta os pares possíveis (85% com `HALF_EVEN`, 2 casas; tolerância 0,01; |Δ| ≤ 5), ordena por `Δ`, data do crédito, `transactionId` e `key`, e faz seleção gulosa um para um. Devolve `suppressed` e `possibleDuplicate`. Ref. FR-008 a FR-010, FR-035. Dep. T017.
- [X] T020 [US3] [BE] Em `InvestmentIncomeAggregationService.java`:
  - montar as referências de todo o histórico, decifrando `net_amount` e `description` de `INTEREST` só para `isJcp`, e usando `incomeType` do manual;
  - aplicar o matcher, remover os `suppressed` e preencher `possibleDuplicate` nos manuais;
  - não alterar valor nem presença dos itens de instituição e manual.

  Validação: T017 e T018 verdes. Ref. FR-008 a FR-012, FR-035. Dep. T019.

**Checkpoint** · Nenhuma dupla contagem entre as três origens.

---

## Phase 6: User Story 4 — Totais, overview e “Proventos considerados” (Priority: P1)

**Goal** · `incomeLast12Months`, `holding.incomeTotal` e o resultado estimado refletem o livro resolvido, e o Dashboard continua igual.

**Independent Test** · Com um custo conhecido na posição AAAA11, `estimatedProfit` aumenta exatamente pelo crédito `BANK` atribuído. Os números do Dashboard ficam iguais com e sem a feature.

- [X] T021 [US4] [QA] Em `InvestmentBankIncomeIT.java`, adicionar:
  - (a) `overview.incomeLast12Months` = total de `income(today−12m, today)` e `incomeSource` coerente;
  - (b) `holding.incomeTotal` e `GET /holdings/{id}`: “Proventos considerados” inclui só os `BANK` atribuídos e não suprimidos; o sem posição não entra em nenhuma posição;
  - (c) com custo informado via `PATCH /api/v1/investments/holdings/{id}/cost-basis`, `estimatedProfit = saldo + incomeTotal + proceeds − custo`;
  - (d) a lista `/holdings` tem o mesmo `incomeTotal` que o detalhe;
  - (e) recategorizar um crédito via `PATCH /api/v1/transactions/{id}` e desmarcar a conta via `PUT /api/v1/accounts/{id}/investment` removem o efeito na leitura seguinte (F04, INV-006).

  Ref. FR-002, FR-013, US1-5, US3-2, US3-3. Dep. T020.
- [X] T022 [US4] [QA] Em `server/src/test/java/com/deltafinance/integration/InvestmentDashboardIT.java`, novo teste de regressão. Com o mesmo fixture de créditos `rendimentos` em conta marcada, as receitas de `GET /api/v1/dashboard/summary` ficam iguais às calculadas sem a leitura de Investimentos. Além disso, todo `transactionId` de item `BANK` de `/investments/income` aparece entre as receitas de `GET /api/v1/reports/entries?from={from}&to={to}&direction=INCOME&limit=50`, mesmo período, sem `view` nem outros filtros, percorrendo todas as páginas pelo `cursor` até o fim, o que mantém verdadeiro o tooltip “Também entra nas receitas do Dashboard.” (a elegibilidade nova não diverge de `ReportEntryAssembler.isTransactionIncluded`). Os testes existentes ficam verdes sem edição. Ref. FR-014, FR-022, INV-011, INV-FIN-004. Dep. T020.
- [X] T023 [US4] [QA] Em `InvestmentBankIncomeIT.java`, teste de volume com 1.000 créditos em 24 meses: registrar a duração de `/investments/income` e `/investments/overview` e comparar com o fixture sem créditos. Limite de aceite: até 2× o tempo base e sem consulta por item. Ref. SC-007, R14. Dep. T021.

**Checkpoint** · Totais consistentes e Dashboard sem mudança.

---

## Phase 7: User Story 5 — Interface, rótulos, ações e textos (Priority: P2)

**Goal** · Mostrar a origem de cada provento, dar acesso ao lançamento, usar a origem na decisão de registrar e remover os avisos gerais.

**Independent Test** · Na aba Proventos, um item `BANK` mostra “Conta de investimento” e só a ação “Abrir lançamento”, que abre a transação; “Voltar para Investimentos” retorna à aba Proventos. O formulário manual avisa quando já há crédito. O vazio fala só do período, uma vez.

**Fatos do código que as tarefas respeitam** · A aba não tem filtro de período (a API devolve 12 meses). O formulário só aparece no drawer de `InvestmentsPage`, cuja descrição visível é “Proventos do período.”. O retorno de Transações diz “Voltar à composição”. O stub do cliente não conhece `BANK`. Ver [interface.md](contracts/interface.md).

- [X] T024 [P] [US5] [FE] Em `client/src/features/investments/labels.ts`, adicionar:
  - `INCOME_SOURCE_LABELS` = {PROVIDER: “Instituição”, MANUAL: “Manual”, BANK: “Conta de investimento”};
  - `summarySourceLabel(source)`: uma origem → o rótulo dela; `MIXED` → “Mais de uma origem”; `UNAVAILABLE` → nulo.

  Testes no novo `client/src/features/investments/__tests__/labels.test.ts` (não em `visuals.test.ts`, que testa `investmentVisual`): presença dos três rótulos, “Mais de uma origem” e nulo em `UNAVAILABLE`. Ref. FR-020, FR-027. Dep. T004.
- [X] T025 [P] [US5] [QA] Em `client/src/test/investmentsApiStub.ts`, ampliar o stub sem mudar o comportamento dos testes atuais:
  - **Origem** · `currentIncome()` separa itens por `source`, não por `editable`, e calcula `source` com `BANK` (uma origem → a própria; duas ou mais → `MIXED`; nenhuma → `UNAVAILABLE`).
  - **Período** · `GET /investments/income` filtra por `from` e `to` quando enviados e os devolve na resposta.
  - **Campos** · Itens com `transactionId` e `possibleDuplicate` (nulos por padrão). A resposta traz `byAsset` (no stub, dado fixo de teste ou agrupamento simples; a regra de produção fica no servidor).
  - **Fixture de tela preenchida** · Exportar `FILLED_INCOME` e `FILLED_OVERVIEW` com o conjunto mínimo de [interface.md §6](contracts/interface.md): PROVIDER; MANUAL com e sem `possibleDuplicate`; BANK atribuído; BANK sem posição com código e outro sem código na mesma data; dois meses; uma posição com dois lançamentos; nome de posição com cerca de 60 caracteres; `byAsset` coerente com os itens; `incomeSource = MIXED`.

  Dados sintéticos, sem descrição ou valor real. Validação: testes atuais de `client/src/features/investments/__tests__/` verdes sem edição. Ref. FR-016, FR-017, FR-035, SC-006. Dep. T004.
- [X] T026 [P] [US5] [FE] [UX] Em `client/src/features/investments/components/InvestmentSummary.tsx`, card “Proventos recebidos (12 meses)”:
  - **sai** `incomeSourceLabel` e o hint “Inclui {…}. Não são receita do Dashboard.”; **entra** o hint `summarySourceLabel`;
  - **sai** “Não informado”; **entra** “—”, sem hint, em `UNAVAILABLE`.

  Testes em `client/src/features/investments/__tests__/InvestmentsDashboard.test.tsx`, com `FILLED_OVERVIEW` e o fixture atual:
  - presença de “Instituição”, “Conta de investimento”, “Mais de uma origem” e “—”;
  - ausência de “Não são receita do Dashboard”, “Inclui”, “Não informado”, “origem não informada” e “proventos informados pela instituição”;
  - **substituir** o assert atual `/Nenhum provento no período/i` (l. 162) pelo vazio “Nenhum provento entre … e ….”, com ausência de “Nenhum provento no período”;
  - **substituir** o assert `queryByText('Manual')` no resumo (l. 40), que passa a ser rótulo válido, por ausência dos textos removidos;
  - os asserts negativos comuns no resumo.

  Ref. FR-027, FR-029, FR-036, SC-006. Dep. T024, T025.
- [X] T027 [P] [US5] [FE] [UX] Em `client/src/features/investments/components/InvestmentIncomeSection.tsx`, cabeçalho e vazio:
  - **Legenda** · **Sai** `· instituição/manual/instituição e manual/origem não informada`; **entra** só “{início} a {fim}”.
  - **Parágrafo** · **Sai** “Proventos não entram nas receitas do Dashboard; compõem o resultado estimado quando há custo conhecido.”
  - **Vazio** · **Sai** “Nenhum provento no período.”; **entra** “Nenhum provento entre {início} e {fim}.”. Sem itens, o valor “R$ 0,00” e a legenda ficam ocultos; o sobretítulo e “Registrar provento” continuam.

  Testes em `client/src/features/investments/__tests__/InvestmentIncome.test.tsx`:
  - presença da legenda só com o período (com `FILLED_INCOME`) e do vazio do período;
  - ausência de nomes de origem na legenda, do parágrafo removido, de “origem não informada”, de “Dashboard” no cabeçalho e no vazio, de “conta”/“categoria” e “amplie o período” no vazio, de “R$ 0,00” e da legenda no vazio, e de “Registrar provento” dentro do texto do vazio;
  - o período aparece uma única vez no vazio;
  - os asserts negativos comuns.

  Ref. FR-024, FR-028, FR-029, FR-036, US5-3. Dep. T024, T025.
- [X] T028 [US5] [FE] [UX] Em `InvestmentIncomeSection.tsx`, linhas da tabela desktop e da lista mobile:
  - **Origem** · Coluna e linha secundária com `INCOME_SOURCE_LABELS`. **Sai** o ternário `PROVIDER ? 'Instituição' : 'Manual'`.
  - **Tooltip** · Em `BANK`, “Também entra nas receitas do Dashboard.”, acessível por foco (`aria-describedby`). Nada em `PROVIDER`/`MANUAL`.
  - **Ação** · Em `BANK`, o link “Abrir lançamento” para `/transactions?transactionId={id}&returnTo=%2Finvestments%3Ftab%3Dincome`, montado com `URLSearchParams`, com `aria-label` “Abrir lançamento de {código ou ‘posição não identificada’} de {DD/MM/AAAA}”. Sem “Editar”/“Excluir”.
  - **Mobile** · **Sai** “Sem ações”; a área de ações fica oculta quando não há ação.
  - **Sem posição** · `investmentId` nulo exibe “Posição não identificada” + código.
  - **Por ativo** · **Sai** a agregação no cliente (o `Map` com `addDecimals`, a ordenação com `Number` e o percentual com `Number`). **Entra** a renderização de `income.byAsset` na ordem recebida, com `amount`, `count` e `sharePercent` da API (`Number(sharePercent)` só como argumento de `formatPercent`, sem nenhuma conta); grupo com `investmentId` nulo exibe “Posição não identificada” + código, se houver. Mantém `plural()` em “lançamento”/“lançamentos”.
  - **Key** · `transactionId` para BANK, `id` para MANUAL, chave composta para PROVIDER; dois BANK sem posição na mesma data não colidem.

  Testes em `InvestmentIncome.test.tsx`, com `FILLED_INCOME`:
  - presença de “Conta de investimento”, do tooltip, do link com `href` codificado e `aria-label`, de “Posição não identificada” + código e de “2 lançamentos”;
  - “Por ativo” exibe a ordem, os valores e os percentuais de `byAsset` mesmo quando divergem de uma soma dos itens (prova de que o cliente não recalcula);
  - ausência de “Editar”/“Excluir” e do tooltip de Dashboard nas linhas `PROVIDER`/`MANUAL`, e de “Sem ações”;
  - nenhum aviso de chave duplicada no console;
  - teclado: Tab chega ao link e ao tooltip;
  - axe sem violações.

  Ref. FR-020 a FR-023, FR-031, FR-036, US3-1, US3-4, US3-5, constituição XI. Dep. T027.
- [X] T029 [US5] [FE] [UX] Em `InvestmentIncomeSection.tsx`, selo “Possível duplicidade” em `MANUAL` com `possibleDuplicate`. Tooltip “Há crédito de R$ {valor} em {DD/MM} na conta de investimento.”, com valor e data formatados a partir da API e sem aritmética. Nome acessível = selo + tooltip.

  Testes em `InvestmentIncome.test.tsx`, com `FILLED_INCOME`:
  - presença do selo e do tooltip com valor e data;
  - ausência do selo em `BANK`/`PROVIDER` e em `MANUAL` com `possibleDuplicate` nulo;
  - nenhuma frase extra no lugar da frase cortada na clarificação (“Se for o mesmo provento…”).

  Ref. FR-035, US4-3. Dep. T028.
- [X] T030 [US5] [FE] [UX] Formulário manual, em `client/src/features/investments/components/InvestmentIncomeForm.tsx` e `client/src/features/investments/pages/InvestmentsPage.tsx`:
  - **sai** a descrição do drawer “Proventos do período.” (`InvestmentsPage.tsx`, prop `description` do `Drawer`);
  - **sai** a descrição do modo não embutido “Use quando a instituição não informar dividendos, JCP, aluguel de FII ou cupons.”;
  - **entra** o aviso `role="status"`. Com posição e data preenchidas, consultar `investmentsApi.investmentIncome(data−5, data+5)` (`client/src/lib/api/domains/investments.ts`) com chave própria `['investments', 'income', from, to]`, que não sobrescreve `queryKeys.investmentIncome`, e debounce de 300 ms. Havendo item `BANK` com o mesmo `investmentId`, mostrar “Já há crédito de R$ {valor} em {DD/MM} na conta de investimento para esta posição. Se for o mesmo provento, não é preciso registrá-lo.” com o link “Abrir lançamento”. O item escolhido é o de menor distância de data, e o aviso não bloqueia o envio.

  Testes em `InvestmentIncome.test.tsx`, usando o filtro de período do stub (T025):
  - presença do aviso e do link quando há crédito na janela;
  - ausência do aviso com crédito fora da janela e após trocar a posição;
  - ausência de “Proventos do período.”, da descrição removida, do ticker no aviso e de “corrija o lançamento”;
  - a lista da aba continua com os itens do período padrão depois de abrir o formulário (cache intacto);
  - foco e envio por teclado preservados.

  Ref. FR-025, FR-026, FR-036, US4-1, US4-4. Dep. T029.
- [X] T031 [P] [US5] [FE] Em `client/src/features/transactions/pages/TransactionsPage.tsx`, o `returnTo` passa a aceitar `/budgets…` (atual), `/investments` e `/investments?…`; os demais valores são ignorados. O rótulo do retorno depende da origem: “Voltar à composição” para Orçamentos (mantido) e “Voltar para Investimentos” (novo).

  Testes em `client/src/features/transactions/__tests__/Transactions.test.tsx`:
  - `returnTo=%2Finvestments%3Ftab%3Dincome` mostra “Voltar para Investimentos” com `href` `/investments?tab=income`, e não mostra “Voltar à composição”;
  - `returnTo=/budgets/…` mantém “Voltar à composição”;
  - `https://…`, `//…`, `/investments-x` e `/outra` são ignorados (“Voltar para transações”).

  Ref. FR-021, FR-036, SC-005. Dep. nenhuma.
- [X] T032 [P] [US5] [FE] Em `client/src/lib/invalidation.ts`, `invalidateDashboard` passa a invalidar `queryKeys.investments`. Assim, as mudanças de transação, conta e categoria (F04, INV-006) atualizam Proventos e a consulta de janela do formulário. Teste em `client/src/lib/__tests__/invalidation.test.ts`: alterar transação e alterar conta invalidam `investments`. Ref. FR-002, US3-2, US3-3, R11. Dep. nenhuma.
- [X] T033 [US5] [QA] [UX] Em `client/src/features/investments/__tests__/NoAdvice.test.tsx`, com `FILLED_INCOME`, a ausência de aconselhamento é garantida pelas ações disponíveis:
  - as únicas ações por item são “Abrir lançamento” em `BANK` e “Editar”/“Excluir” em `MANUAL`;
  - nenhum controle ou texto com `/comprar|vender|recomend|sugest|aloca|resgat/i` **dentro do painel da aba Proventos e do diálogo do formulário** (fora deles, a aba “Alocação” é legítima);
  - axe sem violações.

  Não ampliar o teste existente “explica a importação automática sem prometer cotação”, que fixa um texto explicativo fora desta feature; ele vira follow-up em T039. Ref. constituição (sem recomendação), FR-030. Dep. T030.
- [X] T034 [US5] [QA] Em `client/e2e/investments.spec.ts`:
  - **Stubs** · Em `installStub`, aplicar as mesmas regras de T025 (origem com `BANK`, filtro por `from`/`to`, `transactionId`, `possibleDuplicate`) e usar o fixture de tela preenchida. Para Transações, stubar o que a página precisa para renderizar o lançamento: contas, categorias, lista de transações com o item e `GET /transactions/{id}`, conferindo as chamadas reais de `TransactionsPage` antes de escrever o stub.
  - **Novo teste** · Item `BANK` → “Abrir lançamento” → detalhe da transação certa → “Voltar para Investimentos” → `/investments?tab=income` com a aba Proventos selecionada.
  - **Teste do vazio** · Renomear `explica ausência de proventos sem inventar dados` para “mostra o período quando não há proventos” e trocar o assert para “Nenhum provento entre … e ….”, com ausência de “Nenhum provento no período” e de “amplie o período”. Não ampliar o assert existente de “Cobertura de investimentos não informada” (follow-up em T039).
  - **Acessibilidade e evidência visual** · axe e teclado na aba Proventos; screenshots em 375, 768 e 1280 px com o fixture preenchido.

  Ref. FR-021, FR-029, FR-036, SC-005, SC-008. Dep. T030, T031.

**Checkpoint** · A origem leva ao lançamento, o registro manual previne duplicidade e os avisos gerais saíram.

---

## Phase 8: User Story 6 — Contrato, isolamento, documentação e gates (Priority: P2)

**Goal** · Provar as invariantes do contrato, o isolamento, a ausência de vazamento e a não regressão de fluxos, e documentar.

- [X] T035 [P] [US6] [QA] Em `InvestmentBankIncomeIT.java`, as invariantes de [api.md](contracts/api.md) sobre o fixture misto:
  1. `BANK` ⇒ `transactionId` presente, `id` nulo, `editable=false` e `possibleDuplicate` nulo;
  2. não `BANK` ⇒ `transactionId` nulo;
  3. `possibleDuplicate` ⇒ `MANUAL`;
  4. `total` = soma de `items` = soma de `byAsset.amount`, e as somas de `byMonth.count` e de `byAsset.count` = `items.length`;
  5. `transactionId` único.

  Ref. FR-016, FR-017, FR-019. Dep. T023 (mesmo arquivo).
- [X] T036 [P] [US6] [QA] Em `server/src/test/java/com/deltafinance/integration/IsolationIT.java`, caso A/B com tickers e valores iguais:
  - `/income`, `/overview`, `/holdings` e `/holdings/{id}` de B não refletem créditos de A;
  - o `transactionId` de A não aparece para B;
  - `PATCH`/`DELETE /api/v1/investments/income/{transactionIdDeA}` como B → 404 indistinguível;
  - `GET /transactions/{transactionIdDeA}` como B → 404.

  Ref. FR-032, SC-004, G5, constituição III. Dep. T020.
- [X] T037 [US6] [QA] Rodar `ContractSurfaceIT`. A superfície de rotas fica idêntica, sem rota nova; registrar o resultado na descrição da entrega. Revisar o diff de `server/src/main/java/com/deltafinance/investments`: nenhum `log.` recebe descrição, valor ou ticker (`SecretHandlingIT` verde). `git diff --stat` sem `db/migration`, `PluggySyncService`, `SyncScheduler`, `connections/` ou `reporting/`. Ref. FR-019, FR-033, FR-034, G1, G3, G4, G6, INV-FIN-023. Dep. T035, T036.
- [X] T038 [P] [US6] [DOC] Criar `docs/adr/0015-proventos-conta-investimento.md` no formato de `0013`/`0014` (Status, Contexto, Decisão, Alternativas consideradas, Consequências e verificação). Registrar:
  - projeção em tempo de leitura, sem tabela, migration nem `INTEREST` sintético (R1); a transação segue como única fonte;
  - precedência de instituição e manual sobre o crédito de conta e pareamento um para um, com desempate determinístico (R6);
  - heurísticas de ticker e JCP pela descrição, decifrada só em memória, e atribuição preferindo a mesma conexão (R3 a R5);
  - tolerância de R$ 0,01, janela de 5 dias e 85% do bruto para JCP, com os limites conhecidos;
  - `byAsset` calculado no servidor (constituição XI);
  - caixa ocioso dos aportes adiado (FR-015).

  Alternativas: persistir proventos de conta; gerar `INTEREST` sintético; deduplicar no cliente. Sem dado real (G6). Ref. constituição XV, FR-003, FR-008 a FR-012, FR-015. Dep. T020.

- [X] T039 [P] [US6] [DOC] Atualizar `docs/screens.md`, seção “Investimentos (`/investments`)”:
  - **sai** do item “Proventos” a frase “O texto deixa explícito que proventos não entram automaticamente no Dashboard.”;
  - origens de provento: “Instituição”, “Manual” e “Conta de investimento”;
  - ação “Abrir lançamento”;
  - selo de possível duplicidade;
  - vazio do período, sem filtro de período na aba;
  - retorno “Voltar para Investimentos” a partir de Transações;
  - regra de deduplicação, em uma frase, com link para a spec.

  Atualizar `docs/features.md` §14 “Investimentos”: proventos de três origens (instituição, manual e créditos `rendimentos` de conta marcada como investimento), item `BANK` somente leitura com `transactionId`, precedência de instituição e manual, `possibleDuplicate` e `byAsset` em `GET /api/v1/investments/income`; link para o ADR-0015.

  Registrar em `docs/roadmap/plano-implementacao-delta-finance.md` os follow-ups, **não implementados na E01**:
  - incluir proventos de conta no caixa ocioso do relatório de aportes, com a mesma deduplicação;
  - revisar textos explicativos fora desta feature que testes fixam: “posições importadas do Meu Pluggy” (`NoAdvice.test.tsx`), “Cobertura de investimentos não informada” (`e2e/investments.spec.ts`) e o rodapé “O resultado estimado não é rendimento realizado…” do resumo;
  - avaliar filtro de período na aba Proventos. Ref. FR-015, constituição XV. Dep. T030, T038.

**Checkpoint** · Contrato, isolamento e documentação conferidos.

---

## Phase 9: Polish & Cross-Cutting Concerns

- [X] T040 [QA] Gates em árvore limpa:
  - `cd server && ./mvnw verify` com falhas restritas a `KF-001`, `KF-002` e `KF-003` ([baseline-qa](../002-baseline-inventory/baseline/baseline-qa.md)); nenhuma falha nova;
  - `cd client && npm run verify && npm run format:check`;
  - `npx playwright test e2e/investments.spec.ts`;
  - `npm run openapi:check`, sem diff em `schema.d.ts`.

  Ref. SC-008. Dep. T001–T039.
- [ ] T041 [QA] Verificação na instalação real ([quickstart §6](quickstart.md)): `GET /api/v1/investments/income?from&to` no mês dos créditos observados, com os itens `BANK` e total igual ao do extrato (a aba não tem filtro de período); na aba Proventos, os itens “Conta de investimento” correspondentes, “Abrir lançamento” em cada um e “Voltar para Investimentos” de volta à aba. Registrar só a data da verificação, a contagem e OK/NOK, sem tickers, valores, totais, descrições ou screenshot com dados reais (G6/G10). Ref. SC-001. Dep. T040.
- [X] T042 [DOC] Aplicar `docs/review-checklist.md` aos endpoints `/investments/income`, `/overview` e `/holdings` e às telas alteradas, e anexar o resultado à descrição da entrega. Ref. constituição (portões). Dep. T040.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (T001–T002)** → **Foundational (T003–T007)** → US1 → US2 → US3 → US4. As quatro primeiras histórias editam o mesmo serviço de agregação, então seguem em sequência.
- **US5** depende de T004 (tipos gerados). T025 (stub e fixture de tela preenchida) vem antes de T026–T030. Os testes de componente usam o stub e podem começar logo após T004 e T025; o E2E (T034) também usa stub. T031 e T032 não têm dependência.
- **US6** depende de US3, porque T035 e T036 precisam do livro completo.
- **Polish** depende de tudo.

### Within Each User Story

Testes → regra pura → integração no serviço → regressão. `InvestmentQueryService.java` é editado só em T003, T006 e T007, em sequência. `InvestmentIncomeAggregationService.java` é editado em T005, T011, T016 e T020, em sequência. `InvestmentIncomeSection.tsx` é editado em T027, T028 e T029, e `InvestmentIncome.test.tsx` em T027 a T030, sempre em sequência. `investmentsApiStub.ts` é editado só em T025; `InvestmentsDashboard.test.tsx` só em T026; `InvestmentsPage.tsx` só em T030. `InvestmentDashboardIT.java` é editado em T006 e T022, em sequência.

### Parallel Opportunities

| Lote | Tarefas paralelas | Por que é seguro |
| --- | --- | --- |
| Após T007 | T008 | Arquivo de teste novo. |
| Após T011 | T013 | Arquivo de teste novo. |
| Após T016 | T017 | Arquivo de teste novo. |
| Após T004 | T024, T025, T031, T032 | `labels.ts` + `labels.test.ts`, `investmentsApiStub.ts`, `TransactionsPage.tsx` + `Transactions.test.tsx` e `invalidation.ts` são arquivos distintos. |
| Após T024 e T025 | T026 ‖ T027 | `InvestmentSummary.tsx` + `InvestmentsDashboard.test.tsx` × `InvestmentIncomeSection.tsx` + `InvestmentIncome.test.tsx`. Ambas só leem o stub. |
| Após T020 | T035 ‖ T036 | `InvestmentBankIncomeIT.java` × `IsolationIT.java`. T035 só roda depois de T021 a T023 terem terminado no mesmo arquivo. |
| Após T020 | T038 | Arquivo novo em `docs/adr/`. |
| Após T030 e T038 | T039 | Só documentação; T039 cita o ADR. |

## Implementation Strategy

1. **MVP** · Setup + Foundational + US1 (T001–T012). Os créditos aparecem como `BANK`, sem posição nem tipo.
2. **Incremento 2** · US2 + US3 (T013–T020): atribuição e deduplicação. A partir daqui, os totais são confiáveis para exibição.
3. **Incremento 3** · US4 (T021–T023): totais da posição e prova de Dashboard inalterado.
4. **Incremento 4** · US5 (T024–T034): interface e copy.
5. **Fechamento** · US6 + Polish (T035–T042).

## Coverage Audit

| Requisito / AC | Tarefas |
| --- | --- |
| FR-001 a FR-003 (elegibilidade, valor efetivo, sem persistir) | T008–T011, T021(e), T037 |
| Edge Cases: pendente que efetiva, instituição indisponível, posição encerrada | T009(f), T009(g), T013 |
| FR-004 a FR-007 (ticker, posição, tipo) | T013–T016 |
| FR-008 a FR-012 (deduplicação, JCP, um para um, borda) | T017–T020 |
| FR-013 (totais) | T006, T007, T021 |
| FR-014 (Dashboard inalterado) e tooltip verdadeiro (FR-022) | T022 |
| FR-015 (caixa ocioso fora) | T038, T039 (follow-up) |
| FR-016 a FR-019 (contrato) | T003, T004, T012, T035, T037 |
| FR-020 a FR-024 (origem, ação, tooltip, retorno, sem posição, cabeçalho) | T024, T027, T028, T031 |
| FR-023 e constituição XI (`byAsset` no servidor) | T003–T006, T009(a), T014(f), T028, T035 |
| Constituição XV (ADR e docs) | T038, T039 |
| FR-025, FR-026 (formulário e descrição do drawer) | T030 |
| FR-027 a FR-029 (resumo, parágrafo, vazio) | T026, T027, T034 |
| FR-030, FR-031, FR-036 (copy, acessibilidade) | T025–T031, T033, T034 |
| FR-032 a FR-034 (isolamento, logs, sync intocado) | T009(d), T014(e), T036, T037 |
| FR-035 (possível duplicidade) | T017–T020, T029 |
| SC-001 | T009, T041 |
| SC-002 | T017, T018, T021 |
| SC-003 | T008, T009 |
| SC-004 | T009, T036 |
| SC-005 | T028, T031, T034 |
| SC-006 | T025–T031, T033 |
| SC-007 | T023 |
| SC-008 | T034, T040 |
| Riscos do plano: JCP, dois iguais no dia, ticker ausente, conta não marcada, categoria diferente, pendente, estorno, transferência interna | T017, T018(d), T013, T014(c), T008, T009(b) |
| Regressões pedidas: `InvestmentIncomeIT`, `InvestmentDashboardIT`, `ContractSurfaceIT` | T012, T006, T007, T022, T004, T037 |

**Resultado da auditoria**

- **Requisitos sem tarefa** · Nenhum.
- **Tarefas sem requisito** · Nenhuma. T001 e T002 sustentam FR-001 e SC-001/SC-004. T025 sustenta SC-006 (fixture de tela preenchida). T038 cumpre o princípio XV. T042 cumpre o portão da constituição.
- **Dependências circulares** · Nenhuma. O grafo é linear nas edições do serviço e de `InvestmentIncomeSection.tsx`.
- **Tarefas grandes** · T028 concentra a linha da tabela e a lista mobile. São a mesma estrutura de item em um único arquivo, e dividir criaria edições concorrentes. T034 reúne os ajustes de E2E em um só arquivo. As demais tarefas mudam uma unidade lógica cada.
- **Paralelismo inseguro** · Nenhum `[P]` compartilha arquivo com tarefa pendente do mesmo lote. A troca do assert antigo do vazio fica em T026, dona de `InvestmentsDashboard.test.tsx`, e não em T027. T035 e T036 são paralelas só depois de T021–T023, que editam `InvestmentBankIncomeIT.java`.
