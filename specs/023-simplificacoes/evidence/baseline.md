# Linha de base — Simplificações antes da F21

Coleta em 08/12/2026, antes da implementação, por inspeção do código em `feature/simplificacao-conveniencia` (F20 concluída). Contagens de passos referem-se ao caminho mais curto para concluir a tarefa na interface atual.

## Superfícies com composição própria

| Área | Componente | Linhas | Consumido em |
| --- | --- | --- | --- |
| Detalhe da transação | `TransactionDetailDrawer.tsx` | 423 | `TransactionsPage` |
| Prévia de lote | `BatchPreviewDialog.tsx` | 358 | `TransactionsPage` |
| Composição do Orçamento | `BudgetEntriesDrawer.tsx` | 378 | `BudgetsPage`, `BudgetCategoryRow` |
| Drill-down do Início | `DashboardDrillDownDrawer.tsx` | 349 | `DashboardPage` |
| Drill-down por categoria | `DashboardCategoryDrawer.tsx` | 75 | `DashboardPage` |
| Aba Aportes | `InvestmentContributionsSection.tsx` | 425 | `InvestmentsPage`, aba `contributions` |
| Saldos reservados | `ReservedBalancesSection.tsx` | 211 | `AccountDetailPage` |
| Histórico de reserva | `ReservedBalanceHistory.tsx` | 79 | `AccountDetailPage` |
| Conciliação com a fatura do banco | `ProviderReconciliationDialog.tsx` | 113 | `InvoiceProviderComparison` |
| Item manual de fatura | `InvoiceItemDialog.tsx` | 299 | `InvoiceDetailPage`, `InvoicesPage` |
| Pagamento manual de fatura | `InvoicePaymentDialog.tsx` | 477 | `InvoiceDetailPage` |
| Captura de patrimônio | `WealthSnapshotDrawer.tsx` | 182 | `WealthHistorySection` |

Total: 3.369 linhas em 12 componentes cuja razão de existir é uma destas decisões manuais.

## Passos por tarefa

| Tarefa do titular | Passos hoje | Caminho |
| --- | --- | --- |
| Ver os lançamentos de uma categoria do Orçamento | 4 | Planejamento → Orçamento → categoria → "Ver lançamentos" → drawer com paginação própria |
| Ver os lançamentos de um total do Início | 3 | Início → total ou categoria → drawer de drill-down |
| Conferir se a fatura importada bate com o banco | 5 | Contas e cartões → cartão → fatura → comparação → conciliar → informar motivo |
| Incluir um item numa fatura importada | 4 | Cartão → fatura → item → formulário (ação que deveria ser impossível) |
| Aplicar categoria a 3 lançamentos | 5 | Selecionar → escolher categoria → prévia → conferir itens → aplicar |
| Criar regra ao corrigir uma categoria | 5 | Corrigir → salvar → abrir Configurações → regras → novo → formulário |
| Entender o saldo reservado de uma conta | 3 | Conta → seção de reservados → seletor de tratamento |
| Ver quanto foi aplicado no mês em investimentos | 3 | Investimentos → aba Aportes → conciliação de caixa |
| Ver a evolução do patrimônio | 3 | Investimentos → Patrimônio → capturar posição → drawer do registro |

## Termos técnicos na primeira camada

| Tela | Termos visíveis hoje |
| --- | --- |
| Detalhe da transação | proveniência da categoria, regra aplicada, prioridade da regra, versão da regra, identificador externo (mascarado), campos corrigidos |
| Transações | "A confirmar", cobertura de busca, contagem de resultados sem soma |
| Contas e cartões | tratamento de saldo reservado, origem do tratamento, frescor, cobertura |
| Investimentos | resultado do provedor, resultado estimado, perímetro de investimento, saldo ocioso, débitos de liquidação |
| Orçamento | composição da categoria, exclusões, revisão |

## Números que precisam permanecer iguais

Registrar os valores observados antes da primeira alteração e repetir ao fim de cada área. Os recortes fixos usados na conferência são: todas as contas no mês corrente, uma única conta corrente no mês corrente e uma categoria com e sem busca no trimestre.

| Indicador | Onde é lido |
| --- | --- |
| Saldo de cada conta | `AccountView.currentBalance` |
| Total de cada fatura, pago e saldo devedor | `InvoiceView.total`, `paymentsTotal`, `outstanding` |
| Total do banco e diferença | `ProviderBillView.total`, `totalDifference` |
| Entradas, saídas e saldo do recorte | `GET /transactions/summary` |
| Resultado do mês | `GET /dashboard/summary` |
| Totais por categoria | `GET /dashboard/categories` |
| Patrimônio líquido e composição | `GET /wealth/overview` |
| Proventos do mês | `GET /investments/income` |

## Medição executada em 08/12/2026

Coleta feita com o backend real apontado para o clone do banco de desenvolvimento
(`qa/clone-dev-db.sh` + `QA_SERVER_PORT=8081 ./qa/start-backend.sh`, 3.201 transações,
10 contas, 24 faturas, 4 snapshots patrimoniais, Flyway `039`). Titular `delta`. Todos os
números abaixo são os que precisam permanecer iguais ao centavo depois de cada área, exceto
o total exibido da fatura de cartão importado, que muda pela US1 por decisão da especificação.

### Saldo de cada conta

| Conta | Origem | Saldo | Reserva | Tratamento |
| --- | --- | --- | --- | --- |
| Mercado Pago | IMPORTED | 5,49 | 11.239,15 | UNKNOWN |
| XP (investimentos) | IMPORTED | 1,50 | 0,00 | UNKNOWN |
| XP (espécie) | IMPORTED | 0,00 | 0,00 | UNKNOWN |
| SICOOB VISA GOLD | IMPORTED | 3,20 | 0,00 | UNKNOWN |
| Conta Corrente | MANUAL | 150,00 | 0,00 | UNKNOWN |
| Nu Pagamentos | IMPORTED | 0,00 | 0,00 | UNKNOWN |
| platinum | IMPORTED | 467,39 | 0,00 | UNKNOWN |

Nenhuma conta do banco de desenvolvimento está em `SEPARATE_ASSET` hoje; a conta em ativo
separado precisa ser criada na validação da US6 para provar que o patrimônio é preservado.

### Três recortes fixos

| Recorte | Janela | Entradas | Saídas | Resultado | Lançamentos contados |
| --- | --- | --- | --- | --- | --- |
| Todas as contas, mês corrente | 2026-12-01 a 2026-12-31 | 28,76 | 120,91 | -92,15 | 18 |
| Uma conta corrente (Mercado Pago), mês corrente | 2026-12-01 a 2026-12-31 | 28,76 | 120,91 | -92,15 | 18 |
| Uma categoria (Alimentação), trimestre | 2026-10-01 a 2026-12-28 | 0,00 | 510,53 | -510,53 | 24 (7 pendentes fora, 126,02) |

### Faturas observadas

| Cartão | Ciclo | Vencimento | Status | `total` | Total do banco | `totalDifference` |
| --- | --- | --- | --- | --- | --- | --- |
| platinum | 2026-10-13 | 2026-11-19 | PAID | 427,01 | 427,01 | 0,00 |
| platinum | 2026-09-13 | 2026-10-19 | PAID | 455,75 | 455,75 | 0,00 |
| SICOOB VISA GOLD | 2026-10-02 | 2026-11-11 | PAID | 57,42 | 57,42 | 0,00 |

Todas as faturas comparáveis do clone estão conciliadas com o banco: nenhuma tem divergência
de total hoje. Por isso a divergência catalogada na US1 precisa ser construída em teste de
integração, e não observada no banco real.

### Demais indicadores

| Indicador | Valor observado |
| --- | --- |
| Resultado do mês (Início) | -92,15 |
| Saldo de contas no Início | 156,99 (8/12/2026) |
| Faturas em aberto (Início) | 470,59 |
| Aplicado no mês (Início) | 1,50 |
| Gastos do mês no Orçamento | 120,91 |
| Patrimônio bruto / passivo / líquido | 48.750,76 / 470,59 / 48.280,17 |
| Proventos acumulados em 12 meses | 243,69 |
| Aplicado no mês em Rendimento (`netApplied`) | 0,00 |
| Série patrimonial disponível | 4 registros (último em 2026-12-07) |

## Observações de estado atual

- `InvoiceView` já expõe `providerBill`, `officialOnly`, `missingPurchases`, `hasAdjustments` e `adjustmentCount`. A soma das compras locais é o valor de `total`; o total oficial entra como ajuste pelo diálogo de conciliação.
- `ProviderBillView` já expõe `totalDifference` e `paymentsDifference`, que são a base do futuro aviso de divergência.
- `AccountView` já expõe `reservedBalanceTotal` e `reservedBalanceTreatment`, resolvido de conta ou conexão.
- `WealthService.addReservedBalances` soma a reserva como ativo separado apenas quando o tratamento resolvido é `SEPARATE_ASSET`. Fixar o tratamento em incluído no saldo nesta entrega reduziria o patrimônio dessas contas; por isso o efeito é preservado até a limpeza técnica.
- `BatchMode` já contém `SET_EXCLUDED`, `ADD_TAG` e `REMOVE_TAG`, e `CategoryBatchService` já implementa prévia, aplicação e reversão.
- `GET /budgets/months/{month}/entries`, `GET /investments/contributions`, `PUT /accounts/{id}/reserved-balance-treatment` e `POST /invoices/{id}/reconcile-provider` existem e nenhum deles está marcado obsoleto hoje. O contrato canônico tem zero ocorrências de `deprecated`.
- A última migração aplicada é `V039__goals_single_source.sql` e o último ADR é `0023-metas-simples.md`.
