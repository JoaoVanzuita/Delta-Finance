# Feature Specification — F05 · Simplificação de Contas, Cartões e Faturas

**Feature Branch** `feature/roadmap-f05-accounts-cards`
**Created** 2026-11-25
**Status** Rascunho validado para planejamento
**Input** Fase 05 do [roadmap](../../docs/roadmap/plano-implementacao-delta-finance.md#fase-05--contas-cartões-e-faturas-simplificação-de-ux-e-proteção-das-invariantes). O titular precisa saber quanto pode usar, quanto deve e como registrar o que já pagou. A entrega reorganiza as consultas e ações existentes e protege seu significado financeiro.

## Clarifications

### Session 2026-11-25

- Q: Como tratar um pagamento manual e outro importado quando apenas a data e o valor coincidem? → A: Sinalizar a possível duplicidade e permitir ao titular confirmar que os dois registros representam uma única liquidação.

## User Scenarios & Testing

### US1 — Consultar a conta e entender o saldo (P1)

Antes de assumir um gasto, o titular consulta o saldo e verifica de quando é a informação. Basta uma conta manual e outra importada com movimentos para testar esta jornada.

1. Ao abrir a lista, o titular vê apelido, instituição, tipo, moeda, origem manual ou importada, saldo atual, data de referência e cobertura. “Saldo disponível” identifica quanto a origem declara livre para uso. Quando a conta só fornece saldo atual, o disponível aparece como “Não informado”. Conta inativa é identificada.
2. Ao abrir a conta, vê primeiro saldo, período, variação, entradas, saídas e movimentos recentes. Pode consultar saldo reservado e detalhes da integração em seção secundária. A reserva mostra o tratamento conhecido: já incluída no saldo, ativo separado no patrimônio ou tratamento desconhecido. Nenhum desses casos autoriza somar ou descontar automaticamente a reserva no disponível da conta. Editar, renomear e arquivar/desativar são ações identificáveis no contexto da conta.
3. Havendo saldo bancário e saldo derivado comparáveis na mesma moeda e data-base, com valores diferentes, a consulta identifica cada valor, sua origem e data, e sinaliza a diferença. Após desconexão, o histórico continua consultável com a última cobertura conhecida. O “Saldo atual das contas” soma, entre as contas selecionadas do titular, apenas contas bancárias, dinheiro e carteiras ativas em BRL, manuais ou importadas. A referência do agregado é a mais antiga entre as datas conhecidas das contas incluídas. Exemplo: banco ativo com R$ 100 e carteira ativa com R$ 50 resultam em R$ 150, mesmo havendo cartão, conta inativa e conta de US$ 20. O detalhe conserva a moeda original e sinaliza a exclusão do total em BRL.

### US2 — Saber quanto pode usar e quando vence a fatura (P1)

O resumo do cartão atende à decisão cotidiana de compra. Testar com um cartão com ciclo vigente, limite informado e uma compra parcelada.

1. Sem abrir a fatura, o titular identifica instituição, bandeira, apelido, limites total, utilizado e disponível, fatura atual, situação, datas de fechamento e vencimento. Cada grupo de valores identifica a fonte e a data a que se refere. “Limite total” é o teto do cartão. “Limite disponível” é o crédito livre informado. Com total positivo e disponível conhecido, o utilizado corresponde à diferença, limitada inferiormente a zero. Na ausência dessa combinação, o resumo identifica como estimativa o utilizado apurado pelo domínio a partir do saldo devedor do cartão. Por exemplo, total de R$ 5.000 e disponível de R$ 3.800 dão utilizado de R$ 1.200 mesmo com fatura atual de R$ 700. A referência temporal deve indicar o que foi informado ou importado, sem sugerir atualização em tempo real.
2. “Fatura atual” identifica a fatura aberta em acompanhamento. Na ausência dela, mostrar a situação real da última fatura disponível e identificar o próximo vencimento com restante positivo, quando houver. Cartão sem ciclo continua consultável. Ciclo sem movimentos nem fatura existente indica ausência de fatura.
3. O titular consegue ver a fatura ou iniciar seu pagamento no contexto do cartão. Encontra histórico, próximas faturas e parcelas futuras em segundo plano, com parcelas inicialmente recolhidas. A edição de ciclo, quando permitida, fica em ação contextual.
4. Exibir datas locais de início e fim do período, fechamento e vencimento. No ciclo local, as compras vão do dia seguinte ao fechamento anterior até o fechamento atual, inclusive. Com fechamento em 20/11 e vencimento no dia 5, o período é 21/10–20/11 e vence em 05/12. Uma compra em 21/11 inicia o ciclo seguinte. Dias configurados além do fim do mês são ajustados ao último dia válido. Vencimento igual ou posterior ao fechamento permanece no mês; se anterior, cai no mês seguinte.
5. Para compras com mês de fatura informado pela instituição, respeitar a alocação do domínio. Pagamento importado com mês previsto se refere ao ciclo anterior ao informado; sem previsão, o ciclo de referência é o anterior ao da data de pagamento. Preservar a proteção de faturas pagas na alocação tardia. Em compra parcelada, o resumo inclui apenas a parcela devida naquele ciclo. Alterar o ciclo futuro preserva faturas fechadas e pagas.

### US3 — Conferir e registrar um pagamento (P1)

O titular registra uma liquidação já realizada e confere seu efeito na fatura e na conta. Testar diretamente nos resumos de cartão e de fatura com uma obrigação de R$ 300 e uma conta de origem compatível.

1. A partir de qualquer dos dois resumos, um único diálogo identifica cartão e ciclo, sugere o restante e permite informar valor, conta própria de origem e data. Antes de confirmar, o titular consegue conferir os três campos. Cancelar mantém os valores anteriores.
2. Ao registrar R$ 100, vê **Total** R$ 300, **Pago** R$ 100 e **Restante** R$ 200. O registro mostra a origem e a data escolhidas. Em conta manual, o saldo atual diminui R$ 100 uma vez e o saldo de referência é preservado. Em conta importada, a tela conserva o saldo informado pela instituição até nova informação da origem. A despesa de consumo continua a mesma.
3. Um segundo pagamento de R$ 60 eleva o pago a R$ 160 e deixa R$ 140 restantes. Confirmar o valor sugerido de R$ 140 quita a fatura. Reenvio da mesma confirmação, reimportação do pagamento ou confirmação pela Bill preservam uma única liquidação por pagamento efetivo.
4. O valor deve ser positivo. A conta de origem é obrigatória, ativa, do titular, na mesma moeda da fatura e de tipo diferente de cartão de crédito. O diálogo rejeita entradas incompatíveis com explicação. Se um pagamento confirmado superar a obrigação conhecida, o domínio apura o crédito para ciclos futuros. O diálogo pode explicar o efeito antes da confirmação. Após o registro, a consulta apresenta o crédito apurado e o restante atualizado. O restante de uma fatura vencida e parcialmente liquidada continua vencido. Após erro de registro o titular pode conferir o estado e tentar novamente, sem duplicar o débito.
5. O detalhe distingue “Compra”, “Estorno”, “Chargeback (contestação)” e “Pagamento de fatura” por texto e efeito financeiro, inclusive por leitor de tela. O chargeback identificado na transação de origem usa a mesma redução financeira do estorno. Se o detalhe só conhece a redução, exibe “Estorno” e preserva o vínculo disponível. O pagamento indica “Manual” ou “Importado”, valor e data. No importado, mostrar a conta debitada somente quando identificada: o cartão em que o lançamento chegou não comprova a conta bancária de origem. Estorno parcial ou integral vinculado identifica a compra e reduz o consumo uma vez pelo valor correspondente. Sem correspondência conhecida, o vínculo aparece como indisponível.
6. Em uma fatura de R$ 300 sem créditos, há um pagamento manual e um importado de R$ 100 na mesma data, ambos confirmados e ainda sem vínculo. O detalhe sinaliza “Possível duplicidade” junto aos dois registros e mostra a origem de cada um. A sinalização por si só preserva **Pago** de R$ 200 e **Restante** de R$ 100.
7. Se o titular confirmar que ambos representam o mesmo pagamento, o detalhe mostra **Pago** de R$ 100 e **Restante** de R$ 200. As duas origens e a confirmação permanecem consultáveis no histórico. Repetir a confirmação ou sincronizar novamente mantém esses valores. Se forem pagamentos distintos, o titular pode mantê-los separados, com **Pago** de R$ 200 e **Restante** de R$ 100. Em ambos os casos, o consumo permanece igual. Em fatura paga, a confirmação só é permitida se os pagamentos reconhecidos e o crédito comprovado ainda cobrirem a obrigação. Se faltar cobertura, o domínio rejeita a decisão inteira e mantém o par disponível para revisão. Para uma fatura paga de R$ 200 com dois registros de R$ 100 e sem crédito, confirmar o par gera conflito se faltar outra evidência. Com R$ 200 aplicáveis pela Bill, a confirmação mantém Pago de R$ 200 e Restante zero e deixa R$ 100 registrados no Delta.

### US4 — Entender uma divergência após a importação (P2)

Quando chega informação externa divergente, o titular precisa reconhecer qual valor está consultando. Testar com uma fatura local quitada de R$ 300 e uma Bill posterior de R$ 320 do mesmo ciclo.

1. Ao consultar o ciclo após a sincronização, o titular vê o estado de conciliação, o total local e o informado pela instituição, com as respectivas origens e datas conhecidas. A comparação inclui total e pago de cada fonte e identifica qual lado é maior. No exemplo, “Total da instituição R$ 20 maior”. A conciliação coincide quando ambas as diferenças são zero. A data de importação da Bill é identificada como tal. A fatura segue paga, com seu histórico e sem nova cobrança silenciosa de R$ 20. Na comparação, o lado Delta conta as liquidações confirmadas nos registros, já considerando vínculos decididos pelo titular. O lado instituição mostra o pagamento da Bill aplicável ao ciclo. Em outra fatura de R$ 300, sem crédito ou registros de pagamento, uma Bill do mesmo total com R$ 100 aplicáveis resulta em Delta R$ 0 e instituição R$ 100. No resumo, Pago é R$ 100 e Restante é R$ 200, inclusive após nova sincronização.
2. Repetir a importação, receber uma parcela tardia ou transportar crédito entre ciclos preserva a quitação. Se a consulta externa falhar, os dados locais continuam visíveis com indicação da última informação disponível. Na ação existente de conciliação de totais divergentes, a confirmação com motivo registra um ajuste identificável no histórico. Em fatura paga, o ajuste explícito preserva a quitação.

### Edge Cases

- Um limite ausente, uma instituição desconhecida ou uma data não informada têm indicação explícita. Última tentativa de sincronização, importação bem-sucedida e atualização na origem têm significados distintos. Dados parciais ou antigos conservam a referência disponível. Um zero conhecido continua visível como zero.
- Um ciclo com apenas compras pendentes pode exibir fatura de valor zero. Quando a compra efetiva, aparece uma única vez no consumo e na fatura. Remoção e restauração na origem suspendem e reativam o mesmo espelho.
- Uma correção local de valor, data ou sinal mantém o original rastreável e prevalece após nova importação. Um estorno recebido antes da compra pode permanecer sem vínculo automático, conforme a cobertura parcial de INV-FIN-005.
- Crédito aplicado e excedente devem ser identificáveis quando explicam o restante. A tela respeita o crédito transportado por vencimento e a maior evidência de pagamento conhecida entre registros locais e Bill.
- Quando não há movimentos, a consulta indica período vazio. Durante carregamento ou falha, informa o estado e permite nova consulta. Um segundo titular não consegue consultar a fatura nem usar a conta do primeiro como origem.

## Requirements

### Functional Requirements

| ID | Comportamento exigido | Aceite |
| --- | --- | --- |
| FR-001 | Identificar saldo, tipo, moeda, instituição, origem, data e cobertura por conta, distinguindo informação ausente, parcial, antiga e zero. | US1.1 e casos de borda |
| FR-002 | Priorizar saldo e movimentos no detalhe, separar dados técnicos e reserva, e preservar histórico, moedas e divergências de saldo. | US1.2–3 |
| FR-003 | Tornar limites e ciclo atual legíveis no resumo do cartão, inclusive fonte e referência temporal de limites e fatura. Usar o mesmo formato de fechamento e vencimento no cartão e na fatura. | US2.1 |
| FR-004 | Explicar o período do ciclo e dar acesso contextual a fatura, pagamento, edição permitida e parcelas futuras recolhidas. | US2.1–5 |
| FR-005 | Exibir “Total”, “Pago” e “Restante” com o mesmo significado em toda apresentação desses valores. Mostrar o efeito de créditos quando aplicável e distinguir a situação aberta, fechada, parcialmente paga, vencida ou paga. Total é a obrigação local do ciclo, Pago é a liquidação reconhecida e Restante é a dívida após pagamentos e crédito aplicado. | US3.2–3, US4 e caso de crédito |
| FR-006 | Permitir pagamento total ou parcial numa única confirmação contextual, com valor sugerido igual ao restante, data e origem elegíveis. Preservar o estado em cancelamento ou rejeição. | US3.1–4 |
| FR-007 | Registrar cada liquidação uma vez na conta e no passivo, acumular pagamentos distintos e manter a compra como única despesa de consumo. Para um pagamento manual e outro importado cuja única correspondência seja data e valor, sinalizar a coincidência e exigir confirmação do titular para contabilizá-los como uma liquidação. | US3.2–3 e US3.6–7 |
| FR-008 | Identificar compra, estorno, chargeback e pagamento, incluindo a origem conhecida, sem depender da cor. Preservar vínculos conhecidos e o efeito único de cada item, inclusive após mudança de estado na origem. | US3.5 e casos de borda |
| FR-009 | Exibir conciliação com Bill e preservar fatura paga diante de crédito, parcela ou importação tardia. | US4.1–2 |
| FR-010 | Permitir consulta e registro por teclado e leitor de tela, com indicação de foco, rótulos e resultados acessíveis em telas estreitas e largas. Restringir consultas e ações aos dados do titular. | Repetir US1–4 por teclado e verificar rótulos, valores e retorno de confirmação por leitor de tela. Repetir o caso de dois titulares. |

### Key Entities

- **Conta e saldo reservado.** Conta de um titular com moeda, origem, saldos e movimentos. “Saldo atual” é o saldo informado pelo provedor na conta importada. Na manual, é o saldo derivado do saldo de referência e dos movimentos efetivados na moeda da conta desde a data de referência, inclusive, descontando uma única vez pagamentos confirmados sem transação de origem. “Saldo derivado” identifica esse cálculo por movimentos. Uma comparação com a origem requer referência e cobertura conhecidas. “Saldo reservado” detalha valores destacados pela instituição na moeda da conta.
- **Cartão e ciclo.** O cartão tem limites e ciclos de compra com fechamento e vencimento. Cada parcela pertence ao ciclo devido.
- **Fatura, item e pagamento.** A fatura reúne a obrigação do ciclo. Um item pode espelhar uma transação. Um pagamento registra uma liquidação e sua alocação.
- **Bill do provedor.** Evidência externa referente ao ciclo, com origem, data e valores próprios para conciliação.

## Success Criteria

### Measurable Outcomes

- **SC-001.** Com dados fictícios, ao menos quatro dos cinco participantes identificam sem ajuda o saldo atual, a data de referência e se a origem informou o disponível. Na ausência do dado, o acerto é reconhecer “Não informado”. Quando houver declaração da origem, o participante identifica valor e moeda. No cartão, ao menos quatro identificam limites, fatura atual, fechamento e vencimento no resumo. Registrar acertos por tarefa.
- **SC-002.** Nos dois pontos de entrada, completar pagamento integral ou parcial requer um diálogo e uma confirmação, sem passagem por tela administrativa. Pelo menos quatro dos cinco participantes registram o valor pedido e informam corretamente o restante sem ajuda.
- **SC-003.** Em todos os exemplos de liquidação, os valores conferem ao centavo após reenvio e sincronização. Em US3.6–7, cada liquidação reconhecida conta exatamente uma vez após a decisão do titular, inclusive após nova sincronização. Em US4, a fatura paga permanece quitada.
- **SC-004.** Pelo menos quatro dos cinco participantes distinguem compra, estorno, chargeback e pagamento pelo rótulo e identificam os dois valores de uma divergência e a origem de cada um. Parcelas futuras são consultáveis com uma expansão.
- **SC-005.** Todos os cenários de regressão financeira abaixo têm resultado individual registrado antes e depois da implementação. Cada diferença exige explicação e evidência de teste.

## Assumptions

O escopo é a experiência de consulta e registro local do titular autenticado. Registrar pagamento documenta uma movimentação já realizada. Valores e estados vêm do domínio existente. A F05 prioriza interface e regressão. Mudança de regra ou backend exige lacuna reproduzível, identificação de invariante, fluxo, teste e resultado esperado. A avaliação com cinco participantes é uma meta de aceite proposta, ainda por executar.

### Referência para regressão financeira

Snapshot de 2026-11-22, commit `a6eef76`. INV-004 cobre contas, cartões e reservas. INV-009 cobre geração, espelhos, itens, parcelas, pagamentos, Bills e crédito. INV-020 e INV-021 identificam as jornadas existentes e seus testes de interface. INV-034 registra a cobertura de backend naquela data. [Inventário](../002-baseline-inventory/baseline/baseline-feature-inventory.md)

O cálculo autoritativo existente é `InvoiceBalanceService.recalculateCard`. Em `38c30d8`, o ramo de produção de `RECALCULATE_INVOICE` ainda retorna sucesso sem recalcular. A F05 reutiliza o cálculo vigente e seus gatilhos. Alterar a geração de espelhos exige bug reproduzido e teste. [Fluxo detalhado](../002-baseline-inventory/baseline/evidence/flows/recalculate-invoice.md) · [Validação de reuso, seção 2](../002-baseline-inventory/baseline/evidence/reuse-validation.md)

Na matriz, **recálculo** designa FLOW-RECALCULATE-INVOICE e **sync** designa FLOW-SYNC-CONNECTION. Reutilizar as fixtures e complementar os casos em que o resultado exigido ainda carece de cobertura. [Fluxos](../002-baseline-inventory/baseline/baseline-flows.md) · [Invariantes](../002-baseline-inventory/baseline/baseline-invariants.md) · [Evidência de transações e faturas](../002-baseline-inventory/baseline/evidence/invariants/transactions-invoices.md)

| Cenário de regressão | Invariantes | Fluxo · testes de referência |
| --- | --- | --- |
| Saldo e reserva, origem e moeda compatível, separação entre titulares | INV-FIN-001, 015–018 | sync · AccountLifecycleIT, ReservedBalanceIT, FinancialRulesIT, IsolationIT |
| Compra, espelho e consumo únicos, pagamento parcial/integral, dois parciais e reprocessamento de importados | INV-FIN-002–004, 008, 011 | recálculo e sync · InvoiceIT.compraEPagamentoNaoDuplicamDespesas, FinalInvoiceIT, ProviderBillIT |
| Coincidência manual/importado, confirmação de uma liquidação ou manutenção de duas, conflito ou aceite em fatura paga, reenvio e nova sincronização | INV-FIN-002, 008, 009, 011–012 | sync e recálculo · complementar a cobertura de InvoiceIT.duplicataPendingPostedNaoDuplicaPagamento com US3.6–7 |
| Parcelas por ciclo, compra no limite e após fechamento, mudança de ciclo e parcela tardia | INV-FIN-009–014 | recálculo · InvoiceIT.posFechamentoVaiParaCicloSeguinteEMudancaDeCicloNaoReescreve, FinalInvoiceIT |
| Estornos integral/parcial, com e sem vínculo, correção local de valor/data/sinal | INV-FIN-005 (parcial), 007, 008, 011 | sync e recálculo · InvoiceIT, FinalInvoiceIT, TransactionCorrectionIT, ImportIntegrityIT |
| Pendente que efetiva, movimento removido e restaurado | INV-FIN-002, 006, 008, 011 | sync e recálculo · InvoiceIT, SyncRecoveryIT, CardPendingReconciliationIT |
| Crédito excedente ao centavo, pagamentos registrados e oficiais divergentes, Bill posterior à quitação, reimportação e falha de consulta | INV-FIN-008, 009, 011–013, 019–020 | sync e recálculo · InvoiceIT, FinalInvoiceIT, ProviderBillIT, SyncJobIT |

**Evidência atual da nomenclatura e das regras.** Inspeção em 25/11/2026, no commit `38c30d8`:

- US1 segue `AccountBalanceService.effectiveBalance` e o agregado de `ReportingService`. O contrato de conta expõe saldo atual, referência e reserva; o disponível requer evidência específica. Referências: `ManualEntriesIT.saldoManualAjustaSomenteLancamentosAPartirDaReferenciaEExpoeOsDoisSaldos`, `ReservedBalanceIT.sincronizaRenomeiaTrataNoPatrimonioERemove` e `DashboardIT.pagamentoDeFaturaComContaManualReduzSaldoAtualSemAlterarReferencia`.
- US2 usa os valores de `CardOverviewService`. `CardOverviewIT.consolidaFaturaLimiteUsoEProximoVencimentoSemMisturarContas` cobre os indicadores; `CardDetail.test.tsx` verifica o rótulo da fatura fechada/paga. `CardCycleService` define os limites inclusivos e o vencimento. `InvoiceGenerationService` delega a alocação ao ciclo e espelha lançamentos efetivos. Casos em `InvoiceIT`: `cartaoSemCicloNaoGeraFaturas`, `posFechamentoVaiParaCicloSeguinteEMudancaDeCicloNaoReescreve`, `pagamentoComBillForecastQuitaAFaturaAnteriorENaoAProxima` e `pagamentoSemBillForecastUsaAFaturaAnterior`.
- US3 segue `InvoicePaymentService.add` para titular, conta, moeda, data e valor positivo. `InvoiceIT.rejeitaPagamentoComCartaoOuMoedaIncompativel`, `faturaVencidaComPagamentoParcialFicaOverdue` e `pagamentoExcedenteViraCreditoParaFaturaSeguinte` delimitam o aceite. `duplicataPendingPostedNaoDuplicaPagamento` cobre duplicata importada. O registro manual nasce sem transação de origem; esse teste não comprova deduplicação entre manual e importado.
- US4 segue `ProviderBillIT.conciliaTotalMinimoVencimentoEPagamentosOficiais`, `ProviderBillIT.ressincronizacaoAtualizaBillSemDuplicarPagamentos` e os casos de `InvoiceIT` para ajuste auditado em fatura aberta e preservação de fatura paga na conciliação.

**Condições de entrega.** G2 exige regressão para efeitos em faturas e pagamentos. G3 exige deduplicação e testes de importação com provedor simulado. G4 preserva migrações aplicadas e exige nova migração versionada e inventariada se necessária. G5 exige isolamento em toda consulta e alteração. G6 classifica os dados financeiros como sensíveis e exige fixtures sintéticas e evidência sanitizada, inclusive em capturas e logs. G7 exige contrato OpenAPI atualizado e tipos do cliente regenerados se mudar uma operação. G8 exige evidência de inventário, fluxo e teste antes de propor substituições. RISK-002 orienta testar crédito após quitação. RISK-003 exige teste de transição para mudança de estado. A divergência é apresentada como condição de conciliação. [Guardrails](../002-baseline-inventory/baseline/baseline-guardrails.md)

### Comparação individual de InvoiceIT

Em 2026-11-25, no commit `38c30d8`, os três métodos foram selecionados por nome e executados pelo Maven Failsafe com Testcontainers após compilação. Resultado do recorte: três executados, zero falhas, erros ou ignorados. O snapshot havia reproduzido as três falhas. A hipótese de sensibilidade a datas permanece sem causa definitiva demonstrada por esta comparação. [Resumo histórico de QA](../002-baseline-inventory/baseline/baseline-qa.md) · [Execução histórica do backend](../002-baseline-inventory/baseline/evidence/qa/backend.md)

| Caso | Método de InvoiceIT | Snapshot de 22/11 (esperado → observado) | Execução de 25/11 |
| --- | --- | --- | --- |
| KF-001 | estornoAutomaticoViraEspelhoSemEfeitoDeRelatorio | 80,00 → 0,00 | Passou |
| KF-002 | transacaoPendenteSuspendeEEspelhoEReativaAoTornarEfetiva | 1 item → 0 itens | Passou |
| KF-003 | remocaoNaOrigemSuspendeEspelhoAteReativacao | SOURCE_REMOVED → POSTED | Passou |

Repetir cada caso na validação da implementação. Se voltar a falhar, comparar a asserção e o resultado com ambas as datas antes de atribuir a causa.
