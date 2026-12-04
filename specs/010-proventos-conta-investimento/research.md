# Pesquisa · E01 — Proventos de conta de investimento

**Base** · código em `b856ca8` (branch `feature/investment-income-from-account`), [spec](spec.md) clarificada em 04/12/2026.

## Estado atual verificado

| Fato | Evidência |
| --- | --- |
| `income(from,to)` lê `INTEREST` não removidos e manuais e soma o **bruto** (`amount`) da instituição. | `InvestmentQueryService.income` (l. 152–276) |
| `holding.incomeTotal` = `INTEREST` de todo o histórico + manuais de todo o histórico. O resultado estimado soma `incomeTotal`, mas só quando custo e saldo são conhecidos. | `InvestmentQueryService.flows`, `toView` (l. 293–399) |
| `overview.incomeLast12Months` e `incomeSource` reaproveitam `income(today-12m, today)`. | `overview` (l. 95–108) |
| O relatório de aportes já lê o banco em memória: usa `listForReporting`, BRL, ignora `REFUND`/`CHARGEBACK`, exclui transferências internas confirmadas e não trata créditos `INCOME` como aporte. | `InvestmentContributionService.bankFlows` (l. 272–360) |
| `listForReporting` filtra por titular, período, conta, categoria, tipo e status direto no banco, e só depois decifra. | `TransactionQueryService` l. 312; `TransactionRepository.findForReporting` |
| `TransactionType.CREDIT` é distinto de `REFUND`, `CHARGEBACK` e `TRANSFER`. `TransactionStatus` inclui `SOURCE_REMOVED`. `ReconciliationState.MATCHED` marca transferências internas conciliadas. | `transactions/domain` |
| A categoria `rendimentos` é predefinida, de natureza `INCOME`. O ID vem de `CategoryService.predefinedCategoryId(userId, "rendimentos")`. | `CategoryService` l. 50, l. 300 |
| A conta não expõe a conexão na view, mas `AccountQueryService.connectionIdsByAccount` fornece o mapa. | `InvestmentContributionService` l. 103 |
| Patrimônio, snapshots e metas usam de `holdings()` só o saldo; não leem `incomeTotal` nem o resultado estimado. | `WealthService` l. 104, `WealthSnapshotService` l. 189, `GoalProgressService` |
| No contrato atual, `InvestmentIncomeItem.investmentId` é obrigatório e não nulo, e `source` admite só `PROVIDER`/`MANUAL`. | `openapi.yaml` l. 8544 |
| Transações aceitam deep link `?transactionId=`. O `returnTo` só é aceito quando começa com `/budgets`. | `TransactionsPage.tsx` l. 299–301 |
| `invalidateDashboard` não invalida `investments`. Mudar categoria, valor ou marcação da conta deixaria Proventos desatualizado no cache. | `lib/invalidation.ts` |

**Confirmação de ausência (T001)** · Em 04/12/2026, no commit `b856ca8`: `rg -n '"BANK"' server/src/main/java/com/deltafinance/investments` só encontra a origem `BANK` de fluxos de aporte em `InvestmentContributionService`, nenhuma de provento; o enum `source` de `InvestmentIncomeItem` no OpenAPI é `[PROVIDER, MANUAL]`; não há leitura de `rendimentos` em `investments/application` (o descarte em `bankFlows` é por natureza `INCOME`). Reuso previsto: `listForReporting` (INV-005), `CategoryService` (INV-006), `ReconciliationState` (INV-010) e INV-012.

## Decisões

### R1 · Projeção em leitura com um único ponto de agregação

- **Decisão** · Criar `InvestmentIncomeAggregationService` em `investments/application`. Ele monta, por titular e uma vez por requisição, o **livro de proventos resolvido** de todo o histórico: itens da instituição, manuais e de conta, com a deduplicação já aplicada. `income()` filtra o livro pelo período, `overview()` usa `income()` e `holdingsAll()`/`holding()` somam por posição. A regra de pareamento fica em uma classe pura, `BankIncomeMatcher`, sem Spring nem I/O.
- **Por que** · Deduplicar sobre o histórico completo resolve a borda de período (FR-012) sem lógica especial e garante o mesmo resultado em `income`, `overview` e `holdings`. O padrão é o mesmo de `InvestmentContributionService`.
- **Alternativas** · Persistir em `investment_income` com `source = BANK`: violaria FR-003, exigiria backfill e criaria segunda fonte de verdade. Deduplicar só dentro do período: falha na borda (US2-7). Calcular no cliente: viola o princípio XI.

### R2 · Leitura dos créditos elegíveis

- **Decisão** · Seleção:
  1. Contas de `AccountQueryService.list`, com `investmentAccount && currency == BRL && type != CREDIT`.
  2. Para cada conta, `listForReporting(userId, MIN_DATE, today+1, accountId, rendimentosId, CREDIT, null, [POSTED, RECONCILED])`, com `MIN_DATE = 1970-01-01`.
  3. Em memória, descartar `reconciliationState == MATCHED`, moeda da transação diferente de BRL e valor `<= 0`.

  Se `rendimentosId` for nulo, o livro não tem itens de conta.
- **Por que** · Os filtros que mais reduzem o volume (conta, categoria, tipo e status) rodam no banco antes de decifrar. `CREDIT` já exclui `REFUND`, `CHARGEBACK` e `TRANSFER`. `SOURCE_REMOVED` e `PENDING` ficam fora pelos status. A categoria lida é a efetiva, então a correção do titular prevalece (FR-002).
- **Alternativas** · Uma chamada só, sem `accountId`, filtrando em memória: lê créditos de contas não marcadas sem necessidade. Nova query no repositório de transações: o módulo de investimentos não pode depender de repositório de outro módulo (princípio V).

### R3 · Extração do ticker

- **Decisão** · Normalizar a descrição: maiúsculas, sem acento. Aplicar `(?<![A-Z0-9])([A-Z]{4}\d{1,2})F?(?![A-Z0-9])`, removendo o sufixo fracionário `F`. Contar os códigos **distintos**: com 1, o item fica com `code`; com 0 ou mais de 1, fica sem código (FR-006). O código da posição passa pela mesma normalização, aplicada a `code_enc` decifrado em memória.
- **Por que** · Cobre os padrões B3 de ações, units, FIIs e BDRs com 2 dígitos, como `FFFF11` e `PETR4F`, e evita falsos positivos dentro de palavras.
- **Alternativas** · Lista fixa de tickers: desatualiza. Casar o nome da posição: ambíguo e caro de decifrar.

### R4 · Atribuição à posição (posição encerrada e ambiguidade)

- **Decisão** · Indexar as posições do titular, **inclusive encerradas**, pelo código normalizado. A busca segue esta ordem:
  1. Candidatas na conexão da conta (`connectionIdsByAccount`).
  2. Se houver mais de uma, preferir as ativas.
  3. Se ainda houver mais de uma, o item fica sem posição.
  4. Sem candidata na mesma conexão, aplicar o mesmo critério às demais conexões.

  O item sem posição tem `investmentId = null` e não entra em `holding.incomeTotal`.
- **Por que** · É comum o provento cair depois da venda total, então ignorar posições encerradas descartaria rendimento legítimo. Na dúvida, não atribuir evita somar no resultado da posição errada.
- **Alternativas** · Escolher a posição mais recente: atribuição silenciosa e não explicável (princípio X).

### R5 · Tipo do provento de conta

- **Decisão** · O tipo segue a primeira regra que casar:
  1. `JCP` como token, ou “JUROS SOBRE CAPITAL”, na descrição normalizada → `JCP`.
  2. Código terminado em `11` → `RENT`.
  3. Terminado em `3`, `4`, `5` ou `6` → `DIVIDEND`.
  4. Qualquer outro caso → `OTHER`.

  São valores do enum já existente de `incomeType`.
- **Por que** · É a regra da spec (FR-007), e o tipo serve só para exibição. Units e ETFs terminados em 11 aparecem como “Aluguel de FII”, o que já está registrado como premissa.

### R6 · Deduplicação um-para-um (JCP líquido × bruto e proventos iguais no mesmo dia)

- **Decisão** · O `BankIncomeMatcher` recebe as referências (instituição e manual) e os itens de conta já atribuídos:
  1. **Pares possíveis** · Mesma `investmentId`, `|Δdias| <= 5` e valor do crédito a até R$ 0,01 de algum valor da referência:
     - `netAmount` da instituição, quando houver;
     - bruto (`amount` da instituição ou valor do manual);
     - 85% do bruto (`HALF_EVEN`, 2 casas), só quando a referência é JCP. Isso vale para manual com `incomeType = JCP`, para instituição cuja descrição tenha `JCP` e também quando o próprio crédito é `JCP`.
  2. **Ordenação dos pares** · `Δdias` crescente, depois data do crédito crescente, `transactionId` do crédito e chave estável da referência (`id` do provider transaction ou do manual).
  3. **Seleção gulosa** · Percorrer a lista ordenada e aceitar o par quando a referência e o crédito ainda estão livres.
  4. **Supressão** · Os créditos pareados saem do livro. A referência fica, e o valor somado continua sendo o atual: bruto para a instituição, informado para o manual.
- **Por que** · Um `INTEREST` de JCP chega sem `netAmount` e não tem subtipo; o crédito bancário já identifica o JCP. Daí a regra também valer quando o próprio crédito é JCP. Dois proventos iguais no mesmo dia geram pares de distância 0; o desempate por `transactionId` torna a supressão determinística, e cada crédito é suprimido uma vez (US2-3). Manter o bruto da instituição preserva a coexistência atual (FR-011). Hoje o total já soma o bruto.
- **Alternativas** · Emparelhamento ótimo (húngaro): sem ganho observável para janelas de 5 dias com poucos itens, e o resultado guloso por distância mínima é explicável. Trocar o bruto da instituição pelo líquido: mudaria totais já exibidos, fora de escopo.
- **Registro para a spec** · FR-008(c) foi alinhada em 04/12/2026: o par é JCP pelo manual, pela descrição da instituição ou pelo próprio crédito. O resultado observável é o de US2-5.

### R7 · Possível duplicidade (FR-035)

- **Decisão** · Depois do pareamento, cada **manual** sem par recebe `possibleDuplicate = {transactionId, date, amount}`. Esse é o crédito de conta exibido mais próximo, com a mesma `investmentId` e `|Δdias| <= 5`; o desempate segue a regra de R6. Itens da instituição e de conta recebem `null`.
- **Por que** · A decisão fica no backend (princípio XI). O cliente só formata o tooltip com o valor e a data recebidos.

### R8 · Aviso no formulário manual (FR-025)

- **Decisão** · Com posição e data preenchidas, o formulário consulta o endpoint existente `GET /investments/income?from=data-5&to=data+5`. Ele mostra o aviso quando houver item `BANK` com a mesma `investmentId`, escolhendo o de menor distância de data. A consulta usa debounce e a chave `investmentIncome` com o período.
- **Por que** · O endpoint já devolve os itens decididos pelo backend, sem rota nova, e funciona fora do período aberto na seção. O cliente não compara valores; só seleciona o item pela posição.
- **Alternativas** · Filtrar a lista já carregada: falha quando a data está fora do período exibido. Nova rota de “checagem”: contrato extra sem ganho.

### R9 · Contrato

- **Decisão** · Mudanças aditivas descritas em [contracts/api.md](contracts/api.md):
  - `BANK` nos três enums de origem;
  - `InvestmentIncomeItem.investmentId` passa a aceitar nulo;
  - novos campos `transactionId` e `possibleDuplicate` no item;
  - novo `byAsset` na resposta, para que o agrupamento por ativo saia do cliente (constituição XI). Hoje `InvestmentIncomeSection` soma valores com `addDecimals` e calcula ordem e percentual com `Number`.
- **Por que** · Crédito sem posição precisa de `investmentId = null` (FR-023). O cliente gerado passa a tratar o nulo. Ampliar o enum é aditivo para o cliente gerado, porque é o único consumidor.

### R10 · Dupla contagem com o Dashboard e outros consumidores

- **Decisão** · Não mexer no cálculo do Dashboard (FR-014) nem no relatório de aportes, que já ignora créditos `INCOME` (FR-015, follow-up). Patrimônio, snapshots e metas não consomem renda (verificado). O único efeito novo é dentro de Investimentos.
- **Prova** · Um IT compara o resumo do Dashboard antes e depois da feature com o mesmo fixture: receitas iguais. Outro IT confere que `WealthSnapshot` não muda.

### R11 · Mudança de categorização (F04) e cache do cliente

- **Decisão** · A leitura em tempo de consulta reflete na hora a recategorização manual, a regra aplicada em lote, a correção de valor e a marcação ou desmarcação da conta. No cliente, `invalidateDashboard` passa a invalidar `queryKeys.investments`. `invalidateTransactionViews`, `invalidateAccountViews` e `invalidateCategoryViews` já chamam essa função, e por elas o efeito chega às mutações de transação, conta e regra.
- **Por que** · Sem isso, o item continuaria em Proventos até o reload, contrariando US3-2 e US3-3.

### R12 · Retorno de Transações

- **Decisão** · Aceitar `returnTo` igual a `/investments` ou começando com `/investments?`, além de `/budgets`. O link usa `/transactions?transactionId={id}&returnTo=%2Finvestments%3Ftab%3Dincome`, com o valor codificado; sem codificar, `tab=income` viraria parâmetro de `/transactions`. O rótulo do retorno depende da origem: “Voltar à composição” para Orçamentos (atual) e “Voltar para Investimentos” (novo).
- **Por que** · Atende SC-005 sem rota nova; a lista branca evita open redirect, e o rótulo atual é específico de Orçamentos.

### R13 · Observabilidade e privacidade

- **Decisão** · Nenhum log novo com descrição, valor ou ticker. Se houver diagnóstico, só contadores (`bankItems`, `suppressed`, `unattributed`) em nível DEBUG, sem identificadores. Fixtures sintéticas, valores fictícios e tickers públicos.

### R14 · Desempenho

- **Decisão** · O custo extra é uma leitura por conta marcada, filtrada por categoria e tipo, mais o pareamento sobre `n` créditos × `m` referências agrupados por posição. As posições já são decifradas em `holdingsAll`, e o índice por código reaproveita essa decifragem. Um IT de volume, com 1.000 créditos e 24 meses, mede o tempo de `/investments/income` e `/investments/overview` antes e depois (SC-007).
- **Ressalva** · `WealthService` chama `holdings()`. A agregação de renda roda ali sem uso, porque patrimônio só lê saldo. Aceito nesta feature. Se o IT de volume mostrar regressão, a agregação pode ser preguiçosa, opção já prevista na estrutura.
