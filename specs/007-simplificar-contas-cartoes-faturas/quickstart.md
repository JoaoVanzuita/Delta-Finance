# Validação da F05

Executar na implementação, antes e depois de cada alteração financeira. A [especificação](spec.md) define os resultados esperados. O relatório de cada rodada deve identificar revisão, data, fuso, método, asserção e resultado. Usar os stubs e dados fictícios do repositório.

## 1. Estabelecer a referência financeira

A partir da raiz do projeto, usar JDK 25, Maven Wrapper e Docker acessível ao Testcontainers. Na primeira execução, permitir o download das dependências e imagens. O Failsafe configura o fuso America/Sao_Paulo. Executar primeiro o recorte KF para registrar cada resultado antes que a próxima rodada substitua os relatórios.

```bash
cd server
./mvnw -B --no-transfer-progress '-Dit.test=InvoiceIT#estornoAutomaticoViraEspelhoSemEfeitoDeRelatorio+transacaoPendenteSuspendeEEspelhoEReativaAoTornarEfetiva+remocaoNaOrigemSuspendeEspelhoAteReativacao' test-compile failsafe:integration-test failsafe:verify
```

| Caso | Esperado | Observado em 22/11/2026 | Recorte de 25/11/2026, revisão 38c30d8 |
| --- | --- | --- | --- |
| KF-001 · estornoAutomaticoViraEspelhoSemEfeitoDeRelatorio | 80,00 | 0,00 | Passou |
| KF-002 · transacaoPendenteSuspendeEEspelhoEReativaAoTornarEfetiva | 1 item | 0 itens | Passou |
| KF-003 · remocaoNaOrigemSuspendeEspelhoAteReativacao | SOURCE_REMOVED | POSTED | Passou |

Conferir cada `testcase` no XML de `target/failsafe-reports/`. Uma falha de infraestrutura ou um caso ignorado não produz conclusão financeira. Se um KF voltar a falhar, confrontar a asserção e o cenário com as duas referências antes de classificar a causa. A hipótese de sensibilidade a datas permanece aberta.

Ainda em `server/`, rodar as suítes que exercitam o domínio:

```bash
./mvnw -B --no-transfer-progress '-Dit.test=InvoiceIT,FinalInvoiceIT,CardCycleImportIT,CardOverviewIT,ProviderBillIT,ManualEntriesIT,DashboardIT,ReservedBalanceIT,SyncRecoveryIT,ImportIntegrityIT,IsolationIT,IdempotencyIT' test-compile failsafe:integration-test failsafe:verify
```

- Em `CardCycleImportIT`, conferir cartão sem ciclo até a configuração, cartão com dados de crédito e cartão com datas inferidas das Bills. Em `InvoiceIT`, conferir o limite de fechamento, a alocação do pagamento no ciclo anterior e parcelas distribuídas pelos ciclos.
- Em `InvoiceIT` e `FinalInvoiceIT`, conferir consumo único da compra e do espelho, pendência → efetivação, remoção → restauração, estorno, correção, pagamento integral/parcial, vencida com restante e crédito para o ciclo seguinte. Em `ProviderBillIT`, conferir reimportação e evidência oficial de pagamento.
- Em `DashboardIT` e `ManualEntriesIT`, verificar o débito único de pagamento em conta manual e a preservação da referência. Em `ReservedBalanceIT`, conferir o tratamento da reserva. Em `CardOverviewIT`, conferir usado, fatura atual e próximo vencimento com cartões e contas separados.

## 2. Reproduzir as lacunas antes de mudar o backend

1. Usar o fluxo normal de registro, importação e consulta com uma fatura de R$ 300, sem créditos. Registrar R$ 100 e R$ 60 de pagamentos distintos. Conferir Total R$ 300, Pago R$ 160 e Restante R$ 140, consumo inalterado e débito único por liquidação.
2. Em cenário independente, registrar R$ 100 manualmente e importar R$ 100 na mesma data para a mesma fatura. Verificar origem, histórico e valores na consulta autoritativa. O alerta de possível duplicidade mantém Pago R$ 200 e Restante R$ 100. Manter separados preserva os dois pagamentos. A confirmação explícita de uma liquidação deve retornar Pago R$ 100 e Restante R$ 200 com os dois registros rastreáveis. Repetir confirmação, recarregar, reimportar e conferir novamente após nova sessão. Incluir tentativa concorrente e acesso por outro titular. O teste de duplicata importada pending/posted é uma referência separada deste cenário.
3. Em fatura já paga de R$ 300, importar Bill de R$ 320, repetir sync e conferir origens, diferença de R$ 20, estado pago e Restante zero. Exercitar também parcela tardia e crédito aplicado em ciclo posterior. Verificar que conciliar com motivo gera ajuste identificável.
4. Para o detalhe de uma conta manual BRL com referência de R$ 500 no início do período, efetivar uma transferência de saída de R$ 80 e um pagamento de fatura de R$ 20 pela conta, sem outros lançamentos. Esperar saldo atual R$ 400, entradas R$ 0, saídas R$ 100 e variação de caixa −R$ 100. O consumo do período não aumenta. Repetir com movimentos suficientes para paginar e conferir uma conta em outra moeda separadamente. Na conta importada o saldo da instituição conserva sua referência.
5. Em fatura de R$ 100,00 sem crédito ou pagamentos prévios e sem outro ciclo devedor, registrar R$ 100,01. Reler fatura e cartão. Esperar restante zero e crédito de R$ 0,01.
6. Quitar R$ 200 com um registro manual e outro importado de R$ 100 na mesma data. Sem Bill ou crédito, tentar confirmar o vínculo. Conferir conflito, par disponível para revisão, Pago R$ 200 e Restante zero após recarga, com saldo e crédito preservados. Repetir em fixture com Bill que comprove os R$ 200 pagos. Esperar confirmação, R$ 100 registrados, R$ 200 oficiais, Pago R$ 200 e Restante zero após sync.
7. Em fatura de R$ 300 sem crédito nem pagamentos registrados, importar Bill de total R$ 300 com R$ 100 aplicáveis. Conferir pela API R$ 0 no Delta, R$ 100 na instituição, diferença de −R$ 100 e conciliação divergente. O resumo mantém Pago de R$ 100 e Restante de R$ 200 após replay.
8. Para cada cenário sem cobertura, acrescentar na implementação a menor reprodução sobre as fixtures de integração existentes. Registrar entrada, resposta, esperado e observado. Se o serviço e o contrato já atendem ao caso, prosseguir na interface. Se falharem, usar a reprodução para delimitar a correção e repetir o recorte, inclusive com dados anteriores à mudança. A confirmação manual/importada exige persistência observável após sync; mocks do navegador só comprovam a jornada.

## 3. Validar interface, teclado e leitura de tela

Em outro terminal, a partir da raiz, usar Node 24, npm 11+ e o Chromium do Playwright. Rodar a instalação inicial se necessário. Playwright inicia build e preview em 127.0.0.1:4173 e usa a API simulada dos cenários.

```bash
cd client
npm ci
npx playwright install chromium
npm test -- src/features/accounts/__tests__ src/features/cards/__tests__ src/features/invoices/__tests__
npm run test:e2e -- e2e/invoices.spec.ts e2e/financial-regression.spec.ts e2e/responsive-app.spec.ts e2e/a11y-app.spec.ts
```

Estender os testes atuais nas jornadas abaixo onde faltar uma asserção. A auditoria de rotas usa 360, 390, 768, 1280 e 1440 px. Verificar ausência de rolagem horizontal da página, alvos de toque de pelo menos 44 px nos controles principais e uma ação primária por contexto. Para aceitar cada história, executar o percurso abaixo nas telas e diálogos que ela altera. Parear as capturas mobile/desktop com as anteriores por rota, viewport, tema e estado da fixture sintética. Identificar estados novos no manifesto.

| Jornada | Verificação |
| --- | --- |
| Conta | Ler primeiro saldo, moeda, origem, referência e cobertura. Com BRL 100 + BRL 50 elegíveis e USD 20, o agregado BRL é 150. Reconhecer disponível ausente, zero conhecido, desatualizado e desconectado. Abrir movimentos e depois o detalhe da reserva. |
| Cartão | Ler os três limites, fatura atual, fechamento e vencimento no resumo. Verificar utilizado de R$ 1.200 com limite de R$ 5.000 e disponível de R$ 3.800, ainda que a fatura seja R$ 700. Abrir parcelas em uma expansão e edição de ciclo pela ação contextual. |
| Fatura | Conferir Total, Pago, Restante e o período inclusive. Abrir o mesmo diálogo pelo cartão e pela fatura. Registrar pagamento parcial e integral em cenários separados com uma confirmação, cancelar, rejeitar moeda incompatível e testar falta de conta elegível. Conferir atualização também ao voltar ao resumo. |
| Importação e falhas | Ler compra, estorno, chargeback e pagamento com origem manual/importada, inclusive sem vínculo conhecido. Exercitar coincidência dos dois pagamentos, divergência de Bill e sync tardio. Simular carregamento, vazio, falha ao consultar e resposta perdida após gravar. Conferir estado antes de repetir a mesma intenção. |

No navegador, percorrer a sequência com Tab, Shift+Tab, Enter, Espaço e Escape. Conferir foco inicial e contido no diálogo, ordem lógica, retorno ao acionador, erro associado ao campo e anúncio do resultado ao fechar. Repetir com leitor de tela ativo, por exemplo NVDA ou Orca, nas rotas e diálogos. Registrar o que foi anunciado para valores, datas, fonte, alerta de duplicidade e divergência. Executar axe em tema claro e escuro, inclusive com diálogo aberto, validação inválida e confirmação. Comparar o retorno de teclado e leitor de tela com WCAG 2.1 AA.

## 4. Encerrar a validação

Em `client/`, rodar `npm run verify` e `npm run format:check`. Reutilizar as evidências visuais e de acessibilidade das histórias, verificar os percursos entre elas e repetir `npm run screenshots` para as superfícies alteradas desde a captura. Em `server/`, rodar `./mvnw -B --no-transfer-progress verify`. Registrar a comparação por cenário para SC-003 e SC-005. Para SC-001, SC-002 e SC-004, acompanhar cinco participantes com os mesmos dados fictícios e registrar acertos sem ajuda por tarefa. Na conta, perguntar “Qual é o saldo atual, de quando é esse valor e quanto a instituição informa como disponível?”. Aceitar o reconhecimento de ausência na fixture sem disponível declarado. Para avaliar um valor numérico, identificar primeiro o campo de origem e sua moeda. Exigir pelo menos quatro acertos em cinco por tarefa. Anexar à evidência de entrega asserções financeiras, resultados de interação e acessibilidade, e capturas sanitizadas.

## 5. Rodada de implementação — 26/11/2026

Execução sobre `38c30d8` com as extensões da F05. Guardar os XML de `target/failsafe-reports/` antes da próxima rodada.

| Recorte | Resultado | Evidência |
| --- | --- | --- |
| KF-001, KF-002 e KF-003 | 3 executados, 0 falhas, 0 erros, 0 ignorados | `InvoiceIT`; cada `testcase` no XML Failsafe |
| Matriz nomeada da seção 1 | 107 executados no baseline `38c30d8`; 0 falhas. Cobertura nova executada na suíte completa. | Failsafe do worktree base e da árvore atual |
| Suíte completa do servidor | 265 unitários + 422 de integração, 0 falhas, 1 ignorado; cobertura, Spotless, Checkstyle e SpotBugs aprovados | `./mvnw verify` |
| Migração V029 e contrato | 17 executados, 0 falhas | `MigrationIT`, `ContractSurfaceIT` |
| Caixa manual 500 − 80 − 20 | saldo 400, entradas 0, saídas 100, variação −100, consumo inalterado | `InvoiceIT.cashSummaryDaContaManualSomaTransferenciaEPagamentoSemDuplaContagem` |
| Caixa isolado por titular | leitura alheia 404; período invertido 422 | `ManualEntriesIT.cashSummaryRespeitaTitularEPeriodo` |
| Par manual/importado | POSSIBLE 200/100; SAME 100/200; replay idempotente; conflito 409; invalidação por reimportação | `InvoiceIT.decisaoDeParManualImportadoPreservaEvidenciasEAlteraReconhecimento` |
| Fatura paga sem cobertura | 409 e par preservado em POSSIBLE com Pago 200/Restante 0 | `InvoiceIT.confirmarMesmoPagamentoEmFaturaPagaSemCoberturaEhRejeitado` |
| Bill com Pago só na instituição | Delta 0, instituição 50, diferença −50, conciliação divergente | `ProviderBillIT.pagamentoOficialDaBillSeguinteQuitaFaturaSemPagamentoLocal` |
| Interface unitária | 74 arquivos, 420 testes | `npm test` |
| E2E completo | 157 testes (inclui os novos estados de recuperação, duplicidade e Bill) | `npm run test:e2e` |
| Responsividade e axe | 35 testes no recorte dedicado; cobertos também no E2E completo | `responsive-app.spec.ts`, `a11y-app.spec.ts` |
| Capturas | 332 imagens com manifesto sintético; 10 estados novos posteriores | `npm run screenshots` em `client/screenshots-output/` |

A rodada confirma as lacunas previstas: não havia leitura autoritativa de caixa por conta/período, decisão persistida para par manual/importado nem lado Delta separado do Pago consolidado. As extensões são aditivas: nova rota de caixa, novo campo `localPayments`/`usedAmountEstimated`/`lastSyncAt`, nova rota e tabela de decisão. Nenhum fluxo de geração, espelho, parcela, estorno ou recálculo foi reescrito.

A avaliação com cinco participantes (SC-001/002/004) e o aceite manual de teclado/leitor de tela permanecem pendentes de execução humana; não foram simulados nesta rodada.

## 6. Matriz de evidência por cenário — 26/11/2026

| Cenário | Antes (`38c30d8`) | Depois | Evidência |
| --- | --- | --- | --- |
| KF-001 estorno | passou no recorte de 25/11 | 3/3 KF passaram | `evidence/visual-before/`, Failsafe `InvoiceIT` |
| KF-002 pendência/efetivação | passou no recorte de 25/11 | 3/3 KF passaram | Failsafe `InvoiceIT` |
| KF-003 remoção/restauração | passou no recorte de 25/11 | 3/3 KF passaram | Failsafe `InvoiceIT` |
| Contas: lista, detalhe manual/importado e movimentos | 107 testes da matriz nomeada passaram | caixa por período, agregado autoritativo e ausência explícita | `evidence/visual-before/11-13*`, `evidence/visual-after/11-13*` |
| Cartões: lista e detalhe | 107 testes passaram | fonte local, estimativa e próximo compromisso separados | `evidence/visual-before/17-18*`, `evidence/visual-after/17-18*` |
| Faturas: lista, aberta e paga | 107 testes passaram | Total/Pago/Restante, Bill Delta × Instituição | `evidence/visual-before/19-21*`, `evidence/visual-after/19-21*` |
| Diálogos de item, pagamento e conciliação | capturados na revisão base | erros por campo, anúncio do restante e foco restaurado | `evidence/visual-before/20-*`, `evidence/visual-after/20-*` |
| Parcelas expandidas | não havia expansão na lista de faturas | parcela carregada sob demanda, ciclos futuros e retry | `client/src/features/invoices/components/InstallmentsSection.tsx`, E2E `invoices.spec.ts` |
| Duplicidade manual/importado | não sinalizada | POSSIBLE, SAME e DISTINCT com histórico | `InvoiceIT`, `invoices.spec.ts` |
| Bill divergente paga | Bill isolada | comparação, cancelamento e ajuste com motivo | `ProviderBillIT`, `invoices.spec.ts` |

As imagens anteriores foram geradas de um worktree limpo em `38c30d8`; as posteriores usam o mesmo roteiro e fixtures. Resultados humanos de SC-001/002/004 permanecem pendentes de execução com cinco participantes.

## 7. Matriz individual por cenário — convergência de 26/11/2026

A rodada de convergência executou os métodos abaixo separadamente. Onde o artefato histórico só existe como contagem agregada de 107 casos, a lacuna está declarada; nenhum resultado individual foi inferido. Fuso `America/Sao_Paulo`, Testcontainers e `PluggyStub`.

| Cenário da matriz de `spec.md` | Método e asserção principal | Esperado | Observado em 26/11/2026 | Resultado |
| --- | --- | --- | --- | --- |
| Saldo, reserva, origem, moeda e isolamento | `ManualEntriesIT.cashSummaryRespeitaTitularEPeriodo`; `ReservedBalanceIT`; `DashboardIT.pagamentoDeFaturaComContaManualReduzSaldoAtualSemAlterarReferencia`; `InvoiceIT.cashSummaryDaContaManualSomaTransferenciaEPagamentoSemDuplaContagem` | 500 − 80 − 20 = 400; entradas 0; saídas 100; variação −100; leitura alheia 404 | 400/0/100/−100; 404 | Passou |
| Compra, espelho e consumo únicos; pagamentos sucessivos | `InvoiceIT.tresIntencoesComCompraParceladaMantemConsumoEDetalhamentoIguais`; `FinalInvoiceIT.faturasParcelasPagamentosECorrecoesFechamSemDuplicarCompras` | 100/200 → 160/140 → 300/0; três parcelas de 300 por ciclo; consumo 900 = detalhamento; replay sem nova baixa | 100/200, 160/140, 300/0; 900 = 900; replay preservado | Passou |
| Coincidência manual/importado | `InvoiceIT.decisaoDeParManualImportadoPreservaEvidenciasEAlteraReconhecimento`; `pernaBancariaEfetivadaNaoDuplicaODebitoDoPagamentoImportado`; `duasLiquidacoesDistintasPreservamOsDoisDebitosReconhecidos`; `duasConfirmacoesConcorrentesDoMesmoParProduzemUmaDecisao`; `parSobrepostoNaoReutilizaOPagamentoJaDecidido`; `IdempotencyIT`; `FinalIsolationIT` | POSSIBLE 200/100; SAME 100/200; DISTINCT 200/100; conta 500 → 400, saída 100; concorrência com uma decisão efetiva | POSSIBLE 200/100; SAME 100/200; DISTINCT 200/100; conta 400/saída 100; replay e concorrência sem efeito adicional | Passou |
| Parcelas por ciclo, fechamento e parcela tardia | `InvoiceIT.compraParceladaEmTresCiclosSubstituiEspelhoEProjetaParcelas`; `posFechamentoVaiParaCicloSeguinteEMudancaDeCicloNaoReescreve`; `ProviderBillIT.sequenciaDeBillDivergenteParcelaTardiaECreditoPreservaHistoria` | Uma parcela por ciclo; fechamento inclusivo; crédito aplicado no ciclo devido; IDs estáveis | 3 ciclos de 100; compra em 21/11 no ciclo seguinte; 20 de crédito aplicados no ciclo de vencimento; IDs estáveis | Passou |
| Estornos, chargeback e correção local | `InvoiceIT.estornoAutomaticoViraEspelhoSemEfeitoDeRelatorio`; `FinalInvoiceIT`; `ImportIntegrityIT` | Redução no ciclo uma vez; sem despesa negativa; original rastreável | KF-001 passou; redução única; sem despesa negativa | Passou |
| Pendente que efetiva, remoção e restauração | `InvoiceIT.transacaoPendenteSuspendeEEspelhoEReativaAoTornarEfetiva`; `remocaoNaOrigemSuspendeEspelhoAteReativacao`; `SyncRecoveryIT` | Um item somente após efetivação; `SOURCE_REMOVED`; restauração com um item | KF-002 e KF-003 passaram; estados e itens conferidos | Passou |
| Crédito, Bill, reimportação e falha de consulta | `InvoiceIT.pagamentoExcedenteViraCreditoParaFaturaSeguinte`; `pagamentoDeCentavoAcimaDoTotalViraCreditoSemReabrirFatura`; `ProviderBillIT.pagamentoOficialParcialMantemValoresPorFonte`; `sequenciaDeBillDivergenteParcelaTardiaECreditoPreservaHistoria`; `SyncJobIT.falhaDeUmaConexaoNaoBloqueiaAsDemais` | 0,01 de crédito; Delta 0/instituição 100/diferença −100/Pago 100/Restante 200; Bill 320 consome o excesso; falha preserva saldo e referência | 0,01; 0/100/−100/100/200; crédito 40 → 20 após Bill; referência e saldo preservados após falha | Passou |
| Cobertura e referência por conta | `ConnectionQualityIT.contaExpoeCoberturaEFrescorNoProprioSescopo`; `AccountsPage.test.tsx` | Duas contas da mesma instituição com cobertura COMPLETE e PARTIAL; manual NOT_APPLICABLE; uma consulta de lista e uma de agregado | COMPLETE/PARTIAL/NOT_APPLICABLE; cobertura não derivada de `connectionStatus`; 1 + 1 requisições | Passou |
| Limite e ciclo: origem comprovada | `CardOverviewIT.distingueOrigemDoLimiteEConfiguracaoDoCiclo`; `CardsPage.test.tsx`; `CardDetail.test.tsx` | PROVIDER após importação; USER após configuração local; ausência explícita; sem novo cálculo monetário | PROVIDER → USER; campos nulos no cartão sem perfil; valores preservados | Passou |
| Bill ausente versus falha de sincronização | `InvoiceDetail.test.tsx`; `invoices.spec.ts`; `a11y-app.spec.ts` | Falha mostra alerta e retry; ausência legítima mostra “ainda não informada”; Total/Pago/Restante locais preservados | Alerta + retry; ausência legítima; resumo local preservado | Passou |
| Parcelas futuras e falha parcial | `InstallmentsSection.test.tsx`; `CardDetail.test.tsx` | Somente ciclos atuais/futuros; uma falha não apaga os demais; retry apenas do ciclo falho | 2 ciclos consultados; 1 falha preservou o outro; retry consultou 1 vez | Passou |
| Repetição de pagamento com resultado incerto | `invoices.spec.ts`; `InvoiceDetail.test.tsx`; `a11y-app.spec.ts` | Mesma carga/chave após perda de resposta; bloqueio de nova intenção; segunda intenção com chave própria; restante relido anunciado | 2 tentativas com a mesma chave; campos bloqueados; 2ª intenção com chave distinta; 210,00 anunciado e exibido | Passou |
| Duplicidade associada às duas linhas | `InvoiceDetail.test.tsx`; `invoices.spec.ts` | Botão descreve as duas linhas afetadas; terceiro registro permanece; histórico após recarga; SAME e DISTINCT independentes | `aria-describedby` com as duas linhas; terceiro manual preservado; histórico após recarga | Passou |

### 7.1 Artefatos visuais dos estados novos

Estes estados não existiam na captura anterior; portanto só admitem captura posterior. Foram gerados com `mockApi` sintético e `seedDb`, sem dados reais.

| Estado | Rota | Viewports | Tema | Fixture e assinatura |
| --- | --- | --- | --- | --- |
| Parcelas futuras expandidas | `/cards/acc-card` | 1280 e 390 | claro | `seedDb`; fatura OPEN com “Celular 12x”, parcela 3/12, carregada na expansão |
| Possível duplicidade manual/importada | `/invoices/inv-duplicate` | 1280, 1440, 768, 360 e 390 claros; 1280 escuro | claro e escuro | `seedDb` com `inv-duplicate` sintética: manual e importado de 100 na mesma data, Pago 200/Restante 100 |
| Bill paga divergente | `/invoices/inv-paid` | 1280, 1440, 768, 360 e 390 | claro | `seedDb`; local 200, Bill 220, “Total da instituição R$ 20,00 maior” |
| Diálogo de conciliação da Bill paga | `/invoices/inv-paid` | 1280 e 390 | claro | mesmo fixture, com motivo obrigatório e cancelamento |
| Origem do limite e do ciclo | `/cards` e `/cards/acc-card` | 1280 e 390 | claro | `seedDb`; provedor, configuração local e origem ausente |

As imagens posteriores foram copiadas para `evidence/visual-after/`, com o manifesto atualizado. `evidence/visual-before/` retrata a revisão `38c30d8`, capturada em 26/11/2026 (conforme `evidence/visual-before/README.md`), sobre o snapshot financeiro de 22/11/2026; não contém esses estados novos. A data de 22/11 identifica o snapshot financeiro, não a captura visual.

### 7.2 Evidência residual F47–F55

A execução de 26/11/2026 fechou os critérios residuais com os métodos abaixo. Cada linha registra a asserção que comprova o aceite; contagens agregadas não substituem a execução individual. A tarefa anterior citada em cada critério foi reexecutada junto com a prova residual correspondente: T071/T090, T043/T089, T078/T087, T025/T076/T095, T054/T100, T081/T099, T048/T078/T087, T058/T072/T101 e T003/T083/T103/T107.

| Tarefa | Método executado | Asserção que comprova | Resultado |
| --- | --- | --- | --- |
| T109 / F47 | `InvoiceIT.pernaBancariaEfetivadaNaoDuplicaODebitoDoPagamentoImportado` | Correspondência `CARD_PAYMENT` confirmada entre o débito bancário e o crédito do cartão; antes de SAME, Pago 200/Restante 100; após SAME, referência 500, saldo 400, saída 100, Pago 100, Restante 200, consumo 300; replay preserva; débito independente de mesmo valor leva o saldo a 300 e a saída a 200 | Passou |
| T110 / F48 | `InvoiceDetail.test.tsx` · “resolve o estorno e a compra original fora da primeira página de movimentos” e “preserva o que o item comprova quando a transação de origem não é encontrada ou falha” | Consulta por ID do item recupera o estorno/chargeback fora do recorte, exibe “Estorno · Reduz a fatura” e a compra original; 404 vira “vínculo não disponível” e falha transitória mantém o efeito e informa a indisponibilidade | Passou |
| T111 / F49 | `InvoiceDetail.test.tsx` · “repete a carga e a chave entregues quando o formulário é editado durante o envio” | Edição durante o envio não altera a intenção; os dois POSTs usam a mesma chave e o mesmo corpo, uma baixa e Restante 70; a correção de rejeição definitiva gera nova chave | Passou |
| T112 / F50 | `InvoicesPage.test.tsx` · “alcança a fatura da página seguinte e mantém o pagamento no ciclo exibido”; `InstallmentsSection.test.tsx` · “alcança a parcela da página seguinte e não lê detalhes com a seção fechada” | Com 21 ciclos, o cursor alcança a fatura/parcela da segunda página, o diálogo aponta para o ciclo exibido e a seção fechada não dispara leitura de detalhe por linha | Passou |
| T113 / F51 | `InvoiceDetail.test.tsx` · “preserva a Bill anterior e o histórico quando a consulta oficial seguinte falha”; `invoices.spec.ts` · “preserva a Bill anterior quando a consulta oficial seguinte falha” | Bill anterior e data de importação permanecem, Total/Pago/Restante locais e título “Fatura paga” continuam legíveis, e a nova tentativa remove o alerta sem apagar a evidência | Passou |
| T114 / F52 | `ProviderBillIT.parcelaTardiaDoProvedorEmCicloQuitadoPreservaFaturaEHistorico` | Parcela importada pelo provedor para ciclo quitado mantém a fatura original PAID e Restante 0, aloca o item no próximo ciclo aberto com identidade estável, aplica o crédito uma vez e mantém consumo igual ao detalhamento no replay | Passou |
| T115 / F53 | `financial-regression.spec.ts` · “pagamento integral pelo resumo do cartão atualiza o diálogo e os dois resumos”; `invoices.spec.ts` · “pagamento parcial pela fatura mantém um registro e os mesmos valores no resumo” | Clique duplo produz uma confirmação e um registro; integral 220/0 e parcial 40/60 coincidem no diálogo, no resumo do cartão e no detalhe ao navegar de volta | Passou |
| T116 / F54 | `a11y-app.spec.ts` · estados interativos, pagamento, conciliação, conflito, expansão de parcelas e foco, em claro e escuro | Axe sem violações nos dois temas, foco inicial contido e restaurado, erro associado ao campo, expansão por teclado, anúncio do restante e retorno ao conteúdo em conta, cartão e fatura | Passou |
| T117 / F55 | Revisão de `quickstart.md` 7.1 contra `evidence/visual-before/README.md` | A revisão retratada é `38c30d8`, capturada em 26/11/2026; 22/11/2026 identifica o snapshot financeiro; artefatos originais preservados | Passou |

A contagem final desta rodada é 265 testes unitários e 423 de integração no servidor (0 falhas, 1 ignorado), 425 testes de interface e 169 E2E no cliente. Nenhum resultado humano foi simulado; a dispensa de T058/T062/T084/T101/T102 permanece registrada na fase 10 de `tasks.md`.

### 7.3 Evidência residual F56–F59

A rodada de 26/11/2026 fechou os quatro critérios da fase 11. A tarefa anterior citada em cada critério também foi reexecutada: T078/T087/T111, T054/T100/T113, T109 e T025/T077/T095/T112.

| Tarefa | Método executado | Asserção que comprova | Resultado |
| --- | --- | --- | --- |
| T118 / F56 | `InvoiceDetail.test.tsx` · “mantém a intenção quando a repetição encontra a chave em processamento” | Três POSTs usam a mesma carga e a mesma `Idempotency-Key`; o 409 `IDEMPOTENCY_IN_PROGRESS` mantém a intenção recuperável, fechar/reabrir na mesma sessão preserva os campos, o replay cria um único pagamento e anuncia Restante 60,00; o teste de rejeição definitiva 422 continua liberando a correção com nova chave | Passou |
| T119 / F57 | `ProviderBillIT.falhaDeLeituraDeBillDistingueErroVazioERecuperacaoComConexaoSaudavel`; `sequenciaDeBillDivergenteParcelaTardiaECreditoPreservaHistoria`; `InvoiceDetail.test.tsx` · “recebe a falha de leitura das Bills com conexão saudável…” e “distingue a primeira leitura…”; `invoices.spec.ts` | A falha de `/bills` com conexão `SYNCED` grava `cardBillImportStatus=PARTIAL` e `BILL_READ_FAILED`; a Bill anterior, a data de importação, PAID e o Restante local permanecem. Leitura vazia bem-sucedida grava `IMPORTED` sem erro e a Bill ausente aparece como ausência legítima; a recuperação volta a `IMPORTED` e expõe a Bill. A distinção chega ao detalhe tanto com Bill anterior quanto na primeira consulta | Passou |
| T120 / F58 | `ModuleBoundaryTest`; `InvoiceIT.pernaBancariaEfetivadaNaoDuplicaODebitoDoPagamentoImportado`; `ManualEntriesIT.cashSummaryRespeitaTitularEPeriodo` | `AccountBalanceService` deixou de consultar `invoice_payment_pair_decision` e `internal_match` por SQL e passou a usar `ManualInvoicePaymentDebitPort`, implementado no módulo de faturas com repositórios escopados por titular; as 8 regras de fronteira passam, o caixa/consumo/controle da perna bancária continua comprovado e o outro titular recebe 404 no resumo da conta | Passou |
| T121 / F59 | `InstallmentsSection.test.tsx` · “localiza a próxima parcela na primeira expansão com a ordem decrescente da API” | Com a ordem real da API (ciclo decrescente) e a próxima parcela na segunda página, uma única expansão carrega a página adicional e exibe ciclo, número e valor devidos sem vazio prematuro; a seção fechada não lê detalhes, o carregamento adicional continua disponível e a recuperação da consulta que falha segue coberta | Passou |

A validação final desta rodada é 161 testes unitários e 424 de integração no servidor (0 falhas, 1 ignorado), 428 testes de interface e 170 E2E no cliente. A extensão de contrato de T119 limitou-se a `cardBillImportStatus` e `cardBillImportError` em `AccountView`, com `connection_product_status` como fonte; OpenAPI e tipos foram regenerados. Nenhum resultado humano foi simulado.

## 8. Rodada de convergência F64–F86 — 26/11/2026

Execução sobre a árvore da F05 com Testcontainers/PluggyStub e a API simulada do Playwright.

| Recorte | Resultado | Evidência |
| --- | --- | --- |
| Servidor completo | 265 unitários + 435 de integração (0 falhas, 1 ignorado); cobertura, Spotless, Checkstyle e SpotBugs aprovados | `./mvnw verify` |
| Migrações V031/V032 | 17 executados, 0 falhas | `MigrationIT` |
| Contrato e fronteiras | 2 + 8 executados, 0 falhas | `ContractSurfaceIT`, `ModuleBoundaryTest` |
| Moeda e Bill | Compra/pagamento USD não compõem ciclo BRL; Bill USD preservada sem comparação/quitação; perna bancária no dia seguinte não duplica | `InvoiceIT.moedaDiferenteNaoCompoeOCicloNemLiquidaAFatura`, `InvoiceIT.pernaBancariaEmDiaSeguinteNaoDuplicaODebito`, `ProviderBillIT.billEmOutraMoedaNaoComparaNemQuitaAFatura` |
| Saldo, cobertura e Bills por cartão | Saldo omitido preserva valor/referência; cobertura do produto de contas; falha de Bills restrita ao cartão | `SyncJobIT.leituraSemSaldoPreservaUltimaPosicaoConhecida`, `ConnectionQualityIT`, `ProviderBillIT.falhaDeLeituraDeBillFicaRestritaAoCartaAfetado` |
| Cartão e faturas | Perfil sem ciclo preserva limites/bandeira; próximo vencimento exige restante; utilizado 1.200 com 5.000/3.800 | `CardOverviewIT` (3 métodos novos) |
| Interface unitária | 74 arquivos e 450 testes | `npx vitest run` |
| E2E completo | 176 testes, incluindo pagamento pelos dois resumos, falha isolada de conta, alvos de 44 px e foco da SPA | `npm run test:e2e` |
| Contrato | OpenAPI e `schema.d.ts` regenerados; `openapi:check` aprovado com o arquivo versionado | `npm run openapi:check` |

A dispensa de avaliação humana da fase 10 de `tasks.md` permanece: nenhum resultado de cinco participantes ou de leitor de tela real foi simulado.

## 9. Rodada de convergência F87–F93 — 27/11/2026

Execução sobre a mesma árvore da F05, com Testcontainers/PluggyStub e a API simulada do Playwright.

| Recorte | Resultado | Evidência |
| --- | --- | --- |
| Servidor completo | 265 unitários + 437 de integração (0 falhas, 1 ignorado); cobertura, Spotless, Checkstyle e SpotBugs aprovados | `./mvnw verify` |
| Moeda da Bill e do pagamento | Bill sem moeda usa a moeda do cartão; pagamento sem moeda segue a Bill; pagamento oficial em moeda diferente permanece como evidência, não soma, não quita e mantém diferenças nulas | `ProviderBillIT.billSemMoedaUsaAMoedaDoCartaoEPagamentoSemMoedaSegueABill`, `ProviderBillIT.pagamentoOficialEmOutraMoedaNaoSomaNemQuitaAFatura` |
| Parcela mais próxima | A primeira expansão continua os cursores até o ciclo atual e exibe a parcela mais próxima mesmo quando a primeira página já tem uma distante | `InstallmentsSection.test.tsx` · “alcança a parcela mais próxima…” |
| Não alocados | Carregamento, falha, recorte parcial e vazio confirmado são distintos; a página não substitui o overview | `InvoicesPage.test.tsx` (3 métodos novos) |
| Pagamentos iguais | “registro n de m” aparece na linha, no par e no controle; SAME e DISTINCT escolhem o segundo registro pela referência | `invoices.spec.ts` · “associa a decisão…” e “mantém separados…” |
| Alvos de ação | Links de ação em `main a` medidos em 360/390 px; retorno às faturas e “Ver todas em Transações” com 44 px | `responsive-app.spec.ts` · “links de ação das superfícies F05…” |
| Contas excluídas | Instituição e motivo da exclusão na própria linha | `AccountsPage.test.tsx` · “consolida apenas contas ativas…” |
| Interface unitária | 74 arquivos e 455 testes | `npx vitest run` |
| E2E completo | 179 testes, incluindo foco real entre conta/cartão/fatura e sessão expirada durante o pagamento | `npm run test:e2e` |
| Contrato | `ProviderBillPayment.currency` no OpenAPI e tipos regenerados; `openapi:check` aprovado | `npm run openapi:check` |

A dispensa de avaliação humana da fase 10 permanece: nenhum resultado de cinco participantes ou de leitor de tela real foi simulado.

## 10. Atribuição de Bills da auditoria de interface — 27/11/2026

Cenário sintético de dois ciclos (outubro e novembro), sem provedor real. A verificação usa
`ProviderBillIT.pagamentoIntegralNaPropriaBillNaoQuitaOCicloAnteriorEBillOrfaEntraNoHistorico` e
`ProviderBillAttributionTest`.

| Antes | Depois |
| --- | --- |
| O pagamento de 57,42 da Bill de novembro era atribuído a outubro, que ficava com 108,68 em aberto | Outubro usa o pagamento integral de 166,10 da própria Bill e fica Pago 166,10 / Restante 0,00 |
| A Bill de novembro sem fatura local não aparecia na leitura | Novembro aparece no histórico com `officialOnly`, total 57,42, `localDetailComplete=false` e nenhum item criado |
| A mesma liquidação podia ser considerada pela Bill do ciclo e pela anterior | Cada pagamento é usado uma vez; quando as duas interpretações cobrem a obrigação, o estado é `AMBIGUOUS` |
| Lacuna entre Bills era tratada como sucessão | `NEXT_CYCLE` exige fechamentos consecutivos (até 45 dias) |

Reimportar em ordem inversa e recalcular duas vezes preserva os IDs, os totais, o crédito e a
atribuição. O detalhe de uma Bill apenas oficial devolve `items` vazio e `officialOnly=true`.
A comparação de Pago mostra a diferença real entre o reconhecido localmente e o aplicado.
