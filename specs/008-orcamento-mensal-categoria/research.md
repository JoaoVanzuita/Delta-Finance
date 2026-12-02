# F06 · Pesquisa e decisões

Inspeção de 29/11/2026 na revisão `611c2cea94fef820e00804182975ebdfda4e7780`, branch Git `feature/roadmap-f06-budgets`. Os nomes de serviços, rotas e tabelas descritos como propostas nos artefatos da F06 são decisões de projeto.

## 1. Abrir budgets para a configuração de limites

A busca da F00 distingue orçamento de consultas, jobs de sincronização e previsão do mês de fatura. A seção 3 da validação de reuso classifica orçamento financeiro como ausente. INV-045, INV-047 e INV-048 delimitam, respectivamente, orçamento, compromissos programados e projeção de gastos. [Inventário](../002-baseline-inventory/baseline/baseline-feature-inventory.md) · [Busca](../002-baseline-inventory/baseline/evidence/inventory/search-budget-recurrence.md) · [Conclusão](../002-baseline-inventory/baseline/evidence/inventory/search-conclusion.md) · [Validação, §3](../002-baseline-inventory/baseline/evidence/reuse-validation.md) · [Guardrails](../002-baseline-inventory/baseline/baseline-guardrails.md)

Busca repetida na árvore de produto, inclusive migrations, tipos, rotas, testes e contrato:

```sh
rg -il 'or[cç]amento|budget|spending.?limit|limite.{0,15}(gasto|categoria|mensal)|monthly.?limit|category.?limit' server/src client/src client/e2e client/screenshots specs/001-finance/contracts
```

Resultado: `QueryBudgetIT` e `QueryCountingDataSourceConfig` medem consultas SQL. `FinalFinancialRulesIT` limita reembolsos ao valor da compra. A inspeção dos pacotes, rotas e tabelas confirma ausência de limite mensal configurável. Limite de crédito pertence ao cartão e meta de patrimônio mede acumulação. Reutilizar qualquer um desses cadastros confundiria a grandeza e o período. A F06 introduz apenas o domínio de configuração mensal. A leitura de despesas continua em reporting.

## 2. Corrigir a apuração que já alimenta o Dashboard

`DashboardController` atende `GET /api/v1/dashboard/summary`. `ReportingService.summary` resolve filtros, chama `ReportEntryAssembler` e `ReportCategoryAggregator`, e agrega saldo, pendências, investimento e próxima fatura. Invocar o endpoint inteiro para cada categoria repetiria essas leituras e ainda perderia a composição. Oferecer em reporting um serviço de aplicação com resultado por período, chamado diretamente por budgets e pelos consumidores de despesas do Dashboard.

| Evidência no código atual | Decisão e alternativa avaliada |
| --- | --- |
| `ReportEntryAssembler.entries/isTransactionIncluded` recebe estados efetivos, remove movimentos e descarta o motivo. Filtra categoria antes de alocar reduções. | Expor ao cálculo fatos efetivos e também candidatos excluídos, por titular e período, via `TransactionQueryService`. Classificar uma vez, reter decisão e só depois selecionar a categoria de exibição. Uma consulta da lista F04 com filtros equivalentes perderia itens de fatura e ajustes divididos. |
| `ReportCategoryAggregator.categoriesOf` zera categorias negativas e reduz as positivas em ordem decrescente. `DrillDownService` pagina entradas por data e ID de origem. | Materializar **em memória** uma linha por contribuição atribuída, com identidade estável inclusive quando uma origem se divide. Somar essas mesmas linhas no resumo e no detalhe. Repetir apenas o cálculo dos totais manteria a divergência 50 − 30 da especificação. |
| `remainingReduction` carrega pai e créditos anteriores. A linha recebe a categoria gravada no crédito. Dados legados podem manter a categoria antiga ou um pai indisponível. | Resolver compra e vínculos em lote, aplicar elegibilidade atual e teto acumulado em ordem determinística, herdando a categoria efetiva da compra em cada leitura. Evita regravar transações e preserva o crédito para inspeção. |
| `InvoiceReportingService.unlinkedItems/installmentItems` entrega ocorrência, efeito e total anterior. `InvestmentContributionService.bankFlows` distingue aportes, resgates e liquidações inclusive sem match. O filtro atual do relatório identifica créditos de investimento e pode deixar passar o débito. | Reutilizar a classificação de movimentos do módulo dono e os efeitos de fatura. Expor decisões por identificadores do titular em lote. Subtrair o indicador agregado de investimentos impediria explicar a origem e poderia deduzir duas vezes. |

`InvoicePaymentService.add` pode salvar um pagamento confirmado sem transação vinculada. O módulo invoices já distingue o débito manual independente do pagamento representado por uma transação em `ManualInvoicePaymentDebitAdapter`. Expor essa identidade na leitura para que a exclusão por pagamento parcial ou integral seja localizável até nesse caso.

O plano preserva consultas de renda, filtros, buckets e valores contábeis da API existente. A composição de despesa recebe os campos que identificam o efeito no gasto. Testes existentes de `FinalFinancialRulesIT`, `FinalInvoiceIT` e do Dashboard são a base dos novos pares de regressão. [Relatórios](../../server/src/main/java/com/deltafinance/reporting/application) · [Transações](../../server/src/main/java/com/deltafinance/transactions/application/TransactionQueryService.java) · [Faturas](../../server/src/main/java/com/deltafinance/invoices/application/InvoiceReportingService.java) · [Investimentos](../../server/src/main/java/com/deltafinance/investments/application/InvestmentContributionService.java)

## 3. Proteger limites e validar a associação com categoria

A árvore Flyway termina em `V032__card_bill_read_status.sql`. Reservar V033 e verificar novamente a sequência no merge. V001 já fornece `category_user_id_uk (user_id,id)`. V024 mostra uma FK composta com exclusão restrita. Categoria predefinida tem ID do titular. `CategoryService.requireActiveCategory` verifica estado, mas o limite exige também `EXPENSE` e proteção contra corrida com inativação. `listExisting` permite ler o histórico sem criar predefinidas. O geral usa alvo próprio e chave única mesmo com categoria nula. Uma chave única comum com NULL distinto aceitaria gerais duplicados.

`Money` normaliza em duas casas por HALF_EVEN. Validar a entrada textual antes dessa etapa evita aceitar 0,009 como um centavo. Usar coluna cifrada com UUID estável no AAD, catálogo da rotação, exportação pessoal e exclusão antes da categoria no processo de tombstone. Somente o valor do limite precisa de nova cifragem. Persistir um saldo consumido duplicaria a resposta a cada reclassificação. [Money](../../server/src/main/java/com/deltafinance/shared/money/Money.java) · [Crypto](../../server/src/main/java/com/deltafinance/shared/crypto) · [Categorias](../../server/src/main/java/com/deltafinance/categories/application/CategoryService.java) · [Migrations](../../server/src/main/resources/db/migration)

## 4. Qualificar a leitura do mês com o que pode ser demonstrado

`ConnectionQualityService` e `ConnectionProductQuality` separam disponibilidade do produto, importação e datas. `ConnectionCoverageNormalizer` informa NOT_APPLICABLE para a disponibilidade de transações na lista de recursos do provedor. V032 registra a última leitura de Bills por cartão. Nenhum desses carimbos prova que todas as transações de novembro foram lidas. `TransactionImportService.importRange` recebe uma data inicial e acompanha completude de páginas. Uma janela solicitada ou um job bem-sucedido também não prova completude histórica. `balanceQuality` do Dashboard qualifica saldo.

**Decisão para o MVP.** Ler apenas evidência local, fontes do titular e fatos datados do mês. Aplicar a matriz de cobertura do [modelo](data-model.md). Um livro exclusivamente manual lido integralmente permite zero conhecido. Para uma fonte importada sem evidência suficiente da competência, declarar a limitação, mesmo com última importação recente. Uma confirmação futura de intervalos pelo importador pode melhorar a qualificação sem alterar o cálculo. Descartadas a consulta à Pluggy ao abrir a página e a criação de um histórico de cobertura por inferência. [Qualidade](../../server/src/main/java/com/deltafinance/connections/application/ConnectionQualityService.java) · [Importação](../../server/src/main/java/com/deltafinance/transactions/application/TransactionImportService.java)

## 5. Leitura mensal única e edição no contexto

Usar um GET agregado de orçamento para mês, geral e categorias. Carregar a composição sob demanda. Escolha de categoria reutiliza o catálogo do titular. No cliente, o cache de consulta em memória acompanha o mês e a sessão. No servidor, calcular em lote por requisição. Uma tabela de somatórios, Redis ou jobs de recálculo aumentariam o custo de invalidar meses anteriores, inclusive quando o vínculo de um crédito muda.

A navegação atual organiza destinos por grupo. Inserir Orçamento em Planejamento. `entryHref` hoje abre a lista da conta ou a fatura. Planejar destino exato da transação ou item e restauração de foco. `DashboardCategoryDrawer` expressa participação nas despesas, enquanto o orçamento mede utilização do limite. Separar os denominadores no texto e validar o texto visível por região. [Navegação](../../client/src/components/layout/navigation.ts) · [Origem do lançamento](../../client/src/features/dashboard/entry-link.ts) · [Decisões de interface](contracts/interface.md)

## 6. Reverificação no checkout de implementação

Em 30/11/2026, na revisão `611c2cea94fef820e00804182975ebdfda4e7780`, a busca
foi repetida com o mesmo comando da seção 1 e complementada por inspeção de
`server/src/main/resources/db/migration`, `server/src/main/java`, `client/src`,
`client/e2e`, `client/screenshots` e `specs/001-finance/contracts/openapi.yaml`.
Resultado: apenas `FinalFinancialRulesIT`, `QueryBudgetIT` e
`QueryCountingDataSourceConfig` citam orçamento/limite; não existia tabela,
rota, tipo, tela ou contrato de limite mensal. A árvore Flyway terminava em
`V032`, confirmando `V033` livre. A decisão de introduzir `budgets` e manter
`reporting` como autoridade de consumo permanece válida frente a INV-045
`not_found`, INV-047/048 e aos guardrails G8/G9.
