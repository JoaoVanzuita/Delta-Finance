# F05 · Evidências e decisões de planejamento

Inspeção do código em `38c30d8`. A referência histórica é o snapshot de 22/11/2026. A matriz abaixo identifica testes existentes por seu comportamento. Resultados de execução estão identificados separadamente. [Especificação e comparação KF](spec.md) · [Fluxos da baseline](../002-baseline-inventory/baseline/baseline-flows.md) · [Invariantes](../002-baseline-inventory/baseline/baseline-invariants.md)

## Invariantes que já têm testes

| Fluxo e invariantes | Mecanismo observado | Evidência de regressão a preservar |
| --- | --- | --- |
| Recálculo · INV-FIN-002–004, 010–011 | InvoiceGenerationService verifica a efetivação, o vínculo e o espelho suspenso antes de gerar item. Um pagamento classificado segue para alocação. InvoiceBalanceService.recalculateCard recalcula itens, liquidações e crédito por vencimento. | InvoiceIT.compraEPagamentoNaoDuplicamDespesas, InvoiceIT.compraParceladaEmTresCiclosSubstituiEspelhoEProjetaParcelas, FinalInvoiceIT.faturasParcelasPagamentosECorrecoesFechamSemDuplicarCompras |
| Recálculo · INV-FIN-009, 012–014 | CardCycleService inclui o dia de fechamento, ajusta o dia ao mês e determina o vencimento. A fatura registra o ciclo atribuído. A geração e a alocação respeitam mês informado e proteção da fatura paga. | InvoiceIT.posFechamentoVaiParaCicloSeguinteEMudancaDeCicloNaoReescreve, pagamentoComBillForecastQuitaAFaturaAnteriorENaoAProxima e pagamentoSemBillForecastUsaAFaturaAnterior. CardCycleImportIT verifica ausência de perfil até configuração e inferência do ciclo pelas Bills quando falta data de fechamento. |
| Pagamento e crédito · INV-FIN-002, 009, 011–012 | InvoicePaymentService.add exige conta própria ativa, de moeda compatível e tipo diferente de cartão. Persiste valor positivo, origem manual e data; o saldo de conta manual considera a saída sem alterar sua referência. Liquidações distintas acumulam. A evidência oficial e a local podem representar o mesmo pagamento. | InvoiceIT.rejeitaPagamentoComCartaoOuMoedaIncompativel, faturaVencidaComPagamentoParcialFicaOverdue, pagamentoExcedenteViraCreditoParaFaturaSeguinte, billOficialMaiorQueTotalLocalNaoGeraCreditoIndevido e DashboardIT.pagamentoDeFaturaComContaManualReduzSaldoAtualSemAlterarReferencia |
| Sync e recálculo · INV-FIN-005–008 | TransactionImportService preserva a identidade no upsert, reavalia estornos/chargebacks sem vínculo no lote, só trata ausências em leitura completa não vazia e solicita recálculo dos cartões afetados ao finalizar. | ImportIntegrityIT.reembolsoImportadoAntesDaDespesaOriginalEhVinculadoNoMesmoLote atualiza a evidência histórica parcial para esse caso específico. InvoiceIT cobre pendente/efetivação, remoção/restauração e duplicata importada. Quando não há correspondente único, o vínculo continua desconhecido. |
| Bill e histórico · INV-FIN-008–009, 011–013 | A comparação distingue total e pagamentos de cada fonte. Conciliação explícita registra item de ajuste e motivo. A quitação tem proteção no recálculo. | ProviderBillIT.ressincronizacaoAtualizaBillSemDuplicarPagamentos, InvoiceIT.conciliacaoComBillOficialAjustaFaturaAbertaComItemAuditado e conciliacaoEmFaturaPagaPreservaStatusENormalizaCreditoAplicado. Complementar com sync tardio de ponta a ponta se as asserções existentes cobrirem apenas a ação explícita. |
| Contas e cartões · INV-FIN-015–018 | O agregado BRL considera BANK, CASH e WALLET ativas no filtro. Reserva tem tratamento próprio. A visão do cartão fornece utilizado e saldo devedor, que podem diferir do valor do ciclo. | ReservedBalanceIT, ManualEntriesIT, CardOverviewIT, DashboardIT e FinalIsolationIT. |

Os relatórios locais consultados em 25/11 registram 2/2 em CardCycleImportIT e 3/3 no recorte KF de InvoiceIT. O snapshot de 22/11 registrava KF-001 (redução 80,00 observada como 0,00), KF-002 (esperado um item, observado zero) e KF-003 (esperado SOURCE_REMOVED, observado POSTED). Os três passaram individualmente no recorte de 25/11 identificado na especificação. Registrar novamente cada asserção antes/depois da implementação. Sensibilidade a datas é hipótese. O planejamento usou inspeção e relatórios existentes.

## Decisões e alternativas examinadas

| Decisão | Motivo e evidência | Alternativa examinada |
| --- | --- | --- |
| Reutilizar o agregado financeiro do dashboard no topo de AccountsPage. | A página hoje soma no cliente e seu filtro por exclusão de CREDIT admite UNKNOWN. O domínio fornece saldo, referência e qualidade por filtro em GET /dashboard/summary. | Corrigir só o filtro do cliente manteria dois responsáveis pela soma. |
| No detalhe, pôr o saldo e os últimos movimentos acima da reserva. Distinguir valores de conta, patrimônio e caixa no período. | AccountDetailPage carrega os últimos 20 movimentos em aba própria. ReservedBalanceIT distingue tratamento separado/incluído/desconhecido. O resumo do dashboard tem resultado de competência em BRL. | Somar o recorte paginado ou usar receitas menos despesas como variação de caixa falha com transferências próprias, pagamentos e moedas estrangeiras. Caracterizar primeiro com esses casos. |
| Consumir limites, fatura e datas de CardsPage e CardDetailPage a partir do overview e perfil. | O limite utilizado pode vir da dívida consolidada se faltar limite oficial disponível. CardCycleImportIT comprova cartão sem perfil e ciclo inferido pelo domínio. | Projetar fechamento, disponível ou situação com base na data de hoje produziria outra regra. |
| Reorganizar InvoicesPage e InvoiceDetailPage preservando listas, navegação e histórico. | As telas já consultam faturas, itens, pagamentos, transações e Bill. Os recortes de movimentos complementam a leitura; não representam toda a fatura. | Uma nova rota de resumo duplicaria dados. Campos sem origem ou data confiáveis recebem indicação de ausência. |
| Abrir InvoicePaymentDialog nos pontos de entrada com a mesma intenção de pagamento. | O diálogo já recebe restante e moeda, limita contas elegíveis e usa o POST existente. invalidateInvoiceViews relê faturas, contas, cartões e dashboard. O cliente reutiliza a chave no retry de CSRF, mas uma nova chamada pode criar outra chave. | Um segundo formulário ou um lançamento de despesa comprometeria a consistência. Cobrir clique duplo e perda de resposta, com nova chave apenas para intenção realmente nova. |
| Testar separadamente a decisão humana sobre dois pagamentos. | Um manual nasce sem transação de origem. A busca atual de duplicatas importadas usa chaves ou evidência de transação. Reconciliar com a Bill resolve diferença de total e gera um ajuste; sua semântica é outra. | Colapsar registros por valor/data ou corrigir apenas o valor na tela perde pagamentos legítimos. O contrato de escrita só se amplia mediante reprodução em US3.6–7. |

As verificações de caracterização possuem decisão definida: se o fluxo existente satisfizer o cenário, reutilizá-lo e manter a regressão; se falhar, registrar entrada, esperado, observado e mecanismo responsável antes de alterar domínio ou API. O modelo de espelhos, a fila e a liquidação por Bill já têm caminhos de produção e testes.

## Implementação e evidências — 26/11/2026

Revisão de trabalho sobre `38c30d8`, com Failsafe em `America/Sao_Paulo` e Testcontainers/PluggyStub. Resultados individuais desta rodada:

| Verificação | Comando/seleção | Resultado |
| --- | --- | --- |
| Recorte KF | `InvoiceIT#estornoAutomaticoViraEspelhoSemEfeitoDeRelatorio+transacaoPendenteSuspendeEEspelhoEReativaAoTornarEfetiva+remocaoNaOrigemSuspendeEspelhoAteReativacao` | 3 executados, 0 falhas, 0 erros, 0 ignorados |
| Regressão financeira nomeada | `InvoiceIT,FinalInvoiceIT,CardCycleImportIT,CardOverviewIT,ProviderBillIT,ManualEntriesIT,DashboardIT,ReservedBalanceIT,SyncRecoveryIT,ImportIntegrityIT,IsolationIT,IdempotencyIT` | 110 executados, 0 falhas, 0 erros, 0 ignorados |
| Migração e contrato | `MigrationIT,ContractSurfaceIT` | 17 executados, 0 falhas, 0 erros |
| Novo caixa de conta | `InvoiceIT#cashSummaryDaContaManualSomaTransferenciaEPagamentoSemDuplaContagem` e `ManualEntriesIT#cashSummaryRespeitaTitularEPeriodo` | Passou; 500 − 80 − 20 = 400, entradas 0, saídas 100, variação −100; leitura alheia 404 |
| Novo par manual/importado | `InvoiceIT#decisaoDeParManualImportadoPreservaEvidenciasEAlteraReconhecimento+confirmarMesmoPagamentoEmFaturaPagaSemCoberturaEhRejeitado` | Passou; POSSIBLE preserva 200/100, SAME resulta 100/200, replay idempotente, decisão divergente 409, fatura paga sem cobertura 409 |
| Bill: lado Delta | `ProviderBillIT#pagamentoOficialDaBillSeguinteQuitaFaturaSemPagamentoLocal` | Passou; local 0, instituição 50, diferença −50, conciliação divergente |
| Interface | `npm test` (73 arquivos), `test:e2e` de faturas e regressão financeira, `responsive-app.spec.ts`, `a11y-app.spec.ts`, `npm run screenshots` | 402 testes unitários, 7 E2E, 35 responsividade/axe e 322 capturas aprovados |

### Inventário de leitura/gravação e decisão de extensão

| Operação | Mecanismo reutilizado | Lacuna reproduzida | Menor extensão aplicada |
| --- | --- | --- | --- |
| Saldo, referência e reserva | `AccountBalanceService.effectiveBalance`, `AccountQueryService`, `ReportingService.summary` | Não havia leitura autoritativa de entradas/saídas/variação por conta e período; somar páginas no cliente misturava transferências, pagamentos e moedas. | `GET /accounts/{id}/cash-summary` deriva o caixa dos movimentos efetivados e de pagamentos confirmados sem transação de origem, sem duplicar. |
| Limite, ciclo e fatura do cartão | `CardOverviewService`, `CardCycleService`, `InvoiceGenerationService` | O utilizado estimado não era distinguível do oficial e faltava referência temporal no overview. | `usedAmountEstimated` e `lastSyncAt` no item do overview; UI rotula estimativa e fonte. |
| Pagamento manual e importado | `InvoicePaymentService.add`, `CardPaymentReconciler`, `InvoiceBalanceService.recalculateCard` | Um par confirmado de mesmo valor/data não tinha decisão persistida; o detalhe não distinguia Pago econômico de evidências independentes. | Tabela aditiva `invoice_payment_pair_decision` (V029), operação `POST /invoices/{id}/payment-pairs/decision` e leitura `paymentPairs`. |
| Bill e pagamentos por fonte | `ProviderBillService` | A diferença de Pago usava o Pago consolidado da fatura, que pode já incluir a Bill oficial. | `localPayments` expõe as liquidações confirmadas nos registros, após decisões; a diferença passa a ser Delta − Instituição. |
| Ciclo, espelhos e parcelas | `InvoiceGenerationService`, `InstallmentService`, `CardCycleImportIT` | Sem lacuna reproduzida. | Reuso; suíte nomeada preservada. |
| Estorno, chargeback e pendência | `TransactionImportService`, `InvoiceMirrorListener` | Sem lacuna reproduzida; o tipo da transação já distingue chargeback. | Reuso na UI, consultando o tipo da transação vinculada ao item. |

A decisão sobre o par é auditável e não é sobrescrita: uma nova decisão só é aceita após invalidação por mudança de valor/data/fatura na origem. `SAME_PAYMENT` mantém as duas evidências e exclui uma do reconhecimento econômico; `DISTINCT_PAYMENTS` preserva as duas. Em fatura paga, a cobertura é verificada antes de gravar, usando pagamentos reconhecidos, crédito efetivamente gerado em ciclos anteriores e evidência oficial da Bill. `PAID` normalizado ou crédito sem origem comprovada não sustentam a decisão. Reimportações que alteram o pagamento invalidam a decisão sem apagar o histórico, devolvendo o par à revisão.

## Correções de convergência — 26/11/2026

A revisão de convergência (F01–F24) foi aplicada depois da primeira rodada. Pontos materiais:

- cobertura de fatura paga passou a consumir crédito na ordem de vencimento e a somar a maior evidência local/oficial ao crédito disponível; a decisão é rejeitada atomicamente sem cobertura;
- `Idempotency-Key` passou a cobrir a decisão do par, com replay, conflito de corpo, concorrência e pares sobrepostos estabilizados pelos índices de V029;
- remoção, suspensão e restauração da origem invalidam a decisão sem apagá-la, reabrindo o par para revisão;
- páginas de fatura não presumem BRL: aguardam a moeda da conta ou exibem indisponibilidade com nova tentativa;
- saldo de conta não soma reserva; reserva permanece na seção secundária com tratamento próprio;
- comparações, diferenças, progresso e totais de pendências deixaram de usar `Number`/páginas parciais para decisões financeiras;
- item espelho passou a declarar a direção real no ciclo (aumenta/reduz), mantendo o efeito de relatório separado; crédito manual não é rotulado como estorno; vínculo original indisponível é explícito;
- fonte, sincronização local e estimativa de limite foram separadas por grupo;
- parcelas futuras são carregadas sob demanda, em ordem de ciclo, com paginação de ciclos e retry em falha;
- diálogo associa erros a campos, anuncia o restante relido e preserva a chave apenas para a mesma intenção;
- `latestInvoice` distingue a última fatura cronológica do próximo compromisso;
- migration V029 ganhou teste de upgrade com pagamentos legados;
- evidência visual anterior/posterior arquivada em `evidence/visual-before` e `evidence/visual-after`.

Testes finais da primeira rodada: 265 unitários + 415 de integração no servidor (0 falhas, 1 ignorado), 406 testes de interface, 152 E2E. A segunda rodada fechou 422 de integração, 420 testes de interface, 157 E2E e 332 capturas. Avaliação humana (T062/T084) e aceite manual com leitor de tela (T058/T101) permanecem pendentes.

## Convergência final — 26/11/2026

A segunda rodada de convergência (F25–F46) foi executada sobre a mesma árvore de trabalho, com Testcontainers e `PluggyStub`. Resultados:

- servidor: 265 unitários + 422 de integração, 0 falhas, 1 caso ignorado; Spotless, Checkstyle e SpotBugs aprovados;
- cliente: 74 arquivos e 420 testes unitários; 157 testes E2E; 332 capturas no manifesto;
- KF-001, KF-002 e KF-003 continuam passando individualmente.

### Decisões materiais

| Achado | Decisão e evidência |
| --- | --- |
| F27 · vínculo de estorno fora da primeira página | O detalhe consulta `GET /transactions/{id}` somente para o vínculo comprovado que não está no recorte; vínculo ausente (404) e falha de leitura são apresentados de forma distinta. |
| F29 · crédito por ciclo | `InvoiceBalanceService.recalculateCard` e `availableCreditBefore` compartilham `applyCredit`, que normaliza fatura paga, consome o pool e devolve o excedente. A decisão de par não lê mais o crédito aplicado persistido. |
| F30 · cobertura por conta | `GET /accounts` passa a expor `balanceCoverageState`, `balanceFreshnessState` e `balanceFreshnessReason` no escopo da conexão da conta. A lista resolve todas as conexões em uma chamada; o estado da conexão não é usado como cobertura. |
| F31 · seleção do agregado | A lista envia a mesma seleção ao `GET /dashboard/summary`; contagem, referência e cobertura usam a resposta filtrada. Uma leitura de lista e uma de agregado por número de contas. |
| F32 · segunda posição de saldo | O contrato vigente continua sem duas posições independentes para a mesma moeda, data e cobertura. O detalhe preserva o saldo conhecido, não deriva a segunda posição da referência e não soma a reserva. A limitação está registrada em `contracts/interface.md`; um campo novo só se a origem passar a declarar a segunda posição. |
| F33 · parcelas futuras | A expansão seleciona somente ciclos não pagos do período atual em diante, usa uma consulta por ciclo e preserva as demais quando uma falha. O retry consulta apenas o ciclo falho. |
| F35–F38 · Bill e crédito | A Bill parcial mantém Delta 0, instituição 100, diferença −100, Pago 100 e Restante 200. A Bill posterior de 320 consome o excesso antes de aplicar crédito ao ciclo devido. Bill ausente é distinta de falha de sincronização pelo estado da conexão, sem novo contrato. |
| F43 · origem do limite | `card_profile.credit_limit_source` (V030) registra PROVIDER ou USER; linhas anteriores ficam nulas (desconhecidas). `CardOverviewItem` expõe `creditLimitSource` e `cycleSource`, sem cálculo monetário no navegador. Limite USER prevalece sobre reimportação; quando ele compõe o utilizado, a interface o identifica como derivado, não como posição oficial do provedor. |
| F46 · diálogo | A sugestão de valor passou para a dica do próprio campo; a explicação técnica de releitura foi removida. Erros de campo, resultado incerto, retry com a mesma chave e anúncio do restante relido permanecem. |

A avaliação humana com cinco participantes e o aceite manual com leitor de tela seguem pendentes; os testes automatizados cobrem axe, teclado, foco, contraste e anúncios por `role="status"`, mas não substituem a observação com NVDA/Orca.

## Convergência residual — F47–F55 (26/11/2026)

A revisão final fechou os critérios residualmente apontados sem alterar contratos públicos.

| Achado | Decisão e evidência |
| --- | --- |
| F47 · três registros da perna bancária | `InvoiceIT.pernaBancariaEfetivadaNaoDuplicaODebitoDoPagamentoImportado` passou a criar o débito bancário, o pagamento manual e o registro importado. A correspondência interna confirmada entre o débito e o crédito do cartão, combinada à decisão `SAME_PAYMENT`, é a prova explícita do vínculo. `AccountBalanceService` deixou de somar o pagamento manual quando o débito bancário correspondente já está na conta e o vínculo é comprovado; um débito independente de mesmo valor continua contando. |
| F48 · origem do estorno fora da página | `InvoiceDetailPage` consulta a transação do item por ID quando o recorte de 200 movimentos não a contém; a compra relacionada continua usando o vínculo comprovado. 404 e falha transitória são distintos e preservam o efeito e o tipo que o item já demonstra. |
| F49 · intenção entregue à mutação | `InvoicePaymentDialog` guarda a carga e a chave no instante do envio; edição durante a resposta não altera a retentativa. Clique duplo é contido por ref e uma rejeição definitiva libera a correção com nova chave. |
| F50 · cursor da lista de faturas | `cardsApi.invoices` aceita `cursor`; as páginas usam `useInfiniteQuery` e oferecem “Carregar mais faturas/ciclos”. O overview continua identificando ciclo atual e próximo compromisso, e a seção fechada não lê detalhes por linha. |
| F51 · Bill anterior com falha posterior | A falha de sincronização passou a ser considerada mesmo com `providerBill` presente. A Bill anterior, sua data de importação, o histórico, o estado PAID e o Restante local permanecem; o alerta distingue “última consulta falhou” de “Bill ainda não informada”. |
| F52 · parcela tardia do provedor | `ProviderBillIT.parcelaTardiaDoProvedorEmCicloQuitadoPreservaFaturaEHistorico` importa a parcela pelo `PluggyStub`, preserva a fatura paga e aloca o item no próximo ciclo aberto. O replay mantém identidade, crédito aplicado uma vez e consumo igual ao detalhamento. |
| F53 · pagamento pelos dois resumos | O E2E cobre integral pelo resumo do cartão e parcial pela fatura, com clique duplo, uma confirmação, um registro e igualdade de Pago/Restante no diálogo, no cartão e no detalhe. |
| F54 · temas nos estados interativos | `a11y-app.spec.ts` repete diálogo, validação, conciliação, conflito, anúncio e expansão em claro e escuro, além do retorno de foco ao conteúdo em conta, cartão e fatura. |
| F55 · data da evidência visual | `quickstart.md` 7.1 passou a atribuir a captura anterior à revisão `38c30d8` em 26/11/2026 e 22/11/2026 ao snapshot financeiro, conforme o README dos artefatos. |

Na rodada F47–F55, a validação registrou 265 unitários e 423 de integração no servidor (0 falhas, 1 ignorado), 425 de interface e 169 E2E no cliente. A dispensa humana de T058/T062/T084/T101/T102 permanece, sem resultado simulado.

## Convergência residual — F56–F59 (26/11/2026)

| Achado | Decisão e evidência |
| --- | --- |
| F56 · 409 de idempotência em andamento | `InvoicePaymentDialog.isAmbiguous` passou a tratar `409 IDEMPOTENCY_IN_PROGRESS` como resultado incerto. A carga e a chave entregues continuam recuperáveis; o teste repete três POSTs com a mesma chave/corpo, fecha e reabre a sessão, obtém um único pagamento e Restante 60,00. Rejeições definitivas (422) continuam liberando a correção com nova chave. |
| F57 · falha de `/bills` com conexão saudável | `AccountImportService` devolve `AccountImportResult.billsReadFailed`; o produto `CREDIT_CARDS` passa a `PARTIAL` com `BILL_READ_FAILED`, sem alterar a saúde da conexão. `AccountView` expõe `cardBillImportStatus`/`cardBillImportError` lidos de `connection_product_status` por porta explícita. O detalhe distingue erro, leitura vazia bem-sucedida e recuperação, preservando Bill anterior, PAID e Restante local. O contrato público foi estendido apenas nesses dois campos, com OpenAPI/tipos regenerados. |
| F58 · dependência entre módulos no saldo | `AccountBalanceService` usa `ManualInvoicePaymentDebitPort`, declarado em contas e implementado em faturas. O adaptador lê pagamentos, decisões e correspondências em lote pelos repositórios, escopados por titular, sem SQL entre tabelas de outros módulos nem N+1. `ModuleBoundaryTest` passa e o teste da perna bancária preserva caixa, consumo e controle. |
| F59 · próxima parcela fora da primeira página | `InstallmentsSection` continua automaticamente a paginação na primeira expansão enquanto nenhuma parcela apareceu, sem anunciar vazio com páginas por consultar. O teste usa a ordem real da API (ciclo decrescente) com a próxima parcela na segunda página e exige uma única expansão; a seção fechada continua sem leituras e a falha de um ciclo mantém o retry isolado. |

Validação final: 161 unitários e 424 de integração no servidor (0 falhas, 1 ignorado), 428 de interface e 170 E2E no cliente. Nenhum resultado humano foi simulado.

## Convergência F64–F86 (26/11/2026)

A revisão encontrou lacunas de moeda, de escopo de cobertura e de estados parciais que não apareciam nos cenários originais. Decisões e provas:

| Achado | Decisão | Evidência |
| --- | --- | --- |
| F64 · moeda do lançamento | Compra/pagamento com moeda efetiva diferente da moeda do cartão não gera item, pagamento nem pendência no ciclo local; `amountInAccountCurrency` compõe o valor convertido uma única vez. | `InvoiceIT.moedaDiferenteNaoCompoeOCicloNemLiquidaAFatura` |
| F65 · moeda da Bill | Bill sem moeda usa a moeda do cartão (nunca BRL presumido); Bill incomparável mantém a evidência, mas não compara, não quita e não autoriza ajuste. Diferenças ficam nulas. | `ProviderBillIT.billEmOutraMoedaNaoComparaNemQuitaAFatura`; `ProviderBillView.currency/comparable` |
| F66 · perna bancária em outro dia | A prova do débito representado usa a janela do tipo de correspondência (`CARD_PAYMENT` ±7 dias), não a igualdade de data. | `InvoiceIT.pernaBancariaEmDiaSeguinteNaoDuplicaODebito` |
| F67 · saldo omitido | Leitura sem saldo preserva valor e referência conhecidos; zero explícito atualiza. | `SyncJobIT.leituraSemSaldoPreservaUltimaPosicaoConhecida` |
| F68 · cobertura do saldo | Cobertura do produto `ACCOUNTS`; frescor pela última importação concluída e cadência. Cartão pendente não contamina o saldo. | `ConnectionQualityIT.contaExpoeCoberturaEFrescorNoProprioSescopo` e `coberturaDoProdutoDeContasEFalhaDeConsultaNaoViramPosicaoAtual` |
| F69 · leitura de Bills por cartão | `card_bill_read_status` (V032) registra sucesso/falha por conta; um cartão saudável da mesma conexão não herda a falha do outro. | `ProviderBillIT.falhaDeLeituraDeBillFicaRestritaAoCartaAfetado`; `MigrationIT` |
| F70 · contagens de faturas | Overview é a fonte de contagem/total; a página de movimentos é recorte explícito, sem inferir tipo pelo sinal nem anunciar vazio em falha. | `InvoicesPage.test.tsx` e `InvoiceDetail.test.tsx` |
| F71 · janela de replay | A intenção incerta oferece releitura e, após 24 h, exige conferência e nova intenção explícita em vez de repetir a chave expirada. | `InvoiceDetail.test.tsx` · “relê o histórico e bloqueia a repetição…” |
| F72 · limite ausente | `totalLimit` soma apenas tetos conhecidos; a interface distingue ausência, zero e subtotal parcial. | `CardsPage.test.tsx` |
| F73/F74/F75/F76/F77/F78 · demais estados | Alvos de 44 px em falha; compromisso com restante positivo; todos os ciclos carregados; crédito comprovado no anúncio; registros “n de m”; instituição e datas nas contas excluídas. | `responsive-app.spec.ts`, `CardOverviewIT`, `InstallmentsSection.test.tsx`, `InvoiceDetail.test.tsx`, `AccountsPage.test.tsx`, E2E |
| F79/F80 · metadados e erros | Perfil sem ciclo preserva limites/bandeira; 404 é ausência definitiva e falha transitória preserva dados já lidos. | `CardOverviewIT.cartaoComMetadadosSemCicloPreservaLimitesEBandeira`; `InvoicesPage.test.tsx` |
| F81–F86 · provas e custo | Caixa com referência/paginação/moeda; cartão 5.000/3.800/1.200; pagamento pelos dois resumos; consultas secundárias adiadas; foco da SPA; textos internos removidos. | `ManualEntriesIT`, `InvoiceIT`, `ProviderBillIT`, E2E e testes de interface |

Migrações novas: V031 (perfil de cartão com ciclo opcional) e V032 (leitura de Bills por cartão). Ambas aditivas e validadas em banco vazio e migrado por `MigrationIT`.

## Convergência F87–F93 (27/11/2026)

| Achado | Decisão | Evidência |
| --- | --- | --- |
| F87 · moeda da Bill e do pagamento oficial | A moeda ausente na Bill/pagamento é preservada até a importação, que usa a moeda do cartão/Bill; pagamento oficial de outra moeda permanece como evidência, mas não é somado, não quita e mantém diferenças nulas. | `ProviderBillIT.billSemMoedaUsaAMoedaDoCartaoEPagamentoSemMoedaSegueABill`, `ProviderBillIT.pagamentoOficialEmOutraMoedaNaoSomaNemQuitaAFatura`; `ProviderBillPayment.currency` |
| F88 · parcela mais próxima | A primeira expansão continua os cursores enquanto o ciclo atual não foi carregado, em vez de parar na primeira parcela distante. | `InstallmentsSection.test.tsx` · “alcança a parcela mais próxima quando a primeira página já tem uma distante” |
| F89 · recorte de não alocados | Carregamento, falha, recorte parcial e vazio confirmado são estados distintos; a contagem da página não substitui o overview. | `InvoicesPage.test.tsx` · “não usa a página de movimentos como total…”, “distingue recorte parcial…”, “informa carregamento…” |
| F90 · referência de pagamentos iguais | “registro n de m” aparece na linha, no par e no nome acessível do controle; a decisão é escolhida por referência no E2E. | `InvoiceDetail.test.tsx`; `invoices.spec.ts` · “associa a decisão ao par escolhido…” e “mantém separados…” |
| F91 · alvos de ação | O teste mede links de ação em `main a`; os links de texto das superfícies F05 foram elevados a 44 px. | `responsive-app.spec.ts` · “links de ação das superfícies F05…” |
| F92 · contas excluídas | Instituição, moeda/tipo e motivo da exclusão aparecem na própria linha. | `AccountsPage.test.tsx` · “consolida apenas contas ativas…” |
| F93 · foco e sessão | O percurso real de conta, cartão e fatura preserva o foco no conteúdo; sessão expirada durante o registro leva ao login com aviso. | `a11y-app.spec.ts` · “navegação da SPA…” e “sessão expirada durante o registro…” |

## Atribuição de Bills (auditoria de interface, 27/11/2026)

A regra antiga sempre lia os pagamentos da Bill seguinte. A auditoria mostrou um histórico em que
o pagamento integral está dentro da própria Bill (outubro) e a Bill seguinte também está quitada
por pagamento próprio (novembro). A decisão passou a avaliar as duas interpretações em conjunto:
pagamentos da própria Bill entre o fechamento (com margem curta para pagamento antecipado) e o
vencimento; e pagamentos da Bill seguinte datados no ciclo avaliado.

Cada pagamento é consumido no máximo uma vez, inclusive quando reaparece em outra Bill. Bill
seguinte com obrigação própria consome primeiro seus próprios pagamentos; Bill seguinte zerada não
consome a liquidação anterior. Sem ciclos consecutivos (até 45 dias), não há `NEXT_CYCLE`. As duas
interpretações plausíveis resultam em `AMBIGUOUS`, sem quitação automática e com revisão exposta.

A leitura de faturas passou a incluir Bills sem fatura local: `officialOnly=true`, total oficial,
data de importação, `localDetailComplete=false`, nenhuma compra ou ajuste criado e nenhuma ação de
pagamento. Lista, detalhe, comparação, dívida e crédito usam a mesma atribuição; reimportar e
recalcular é idempotente.
