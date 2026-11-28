# Contrato de interface da F05

As rotas abaixo são as existentes. O plano descreve como verificar se elas fornecem os dados necessários para cada comparação. Os nomes das operações omitem o prefixo comum `/api/v1`. O titular consulta dados do próprio escopo autenticado. Cada valor vem acompanhado da moeda do recurso e de um rótulo que distingue posição, disponibilidade, limite, compromisso futuro e liquidação. [Contrato OpenAPI](../../001-finance/contracts/openapi.yaml) · [Cenários US1–US4](../spec.md)

## Hierarquia de leitura e ações

| Superfície | Conteúdo principal | Ações e conteúdo secundário |
| --- | --- | --- |
| Contas | “Saldo atual das contas” em BRL, referência e cobertura do agregado. Listar por instituição com apelido, tipo, moeda, origem, saldo atual e disponível informado. Explicar a exclusão de contas em outras moedas, inativas e de tipo desconhecido. | A linha abre a conta. Preservar conexão e cadastro manual como ações contextuais. |
| Detalhe da conta | Saldo atual e referência, disponível quando conhecido, período com variação, entradas e saídas, depois movimentos recentes e acesso ao extrato completo. Mostrar divergência de saldo somente entre referências e coberturas comparáveis. | Reservas e tratamento no patrimônio, identificadores, renomeação, edição/desativação conforme origem e estado. Preservar o histórico da conta desconectada. |
| Cartões e detalhe de cartão | Fatura atual aberta e situação, período, fechamento e vencimento. Limites total, utilizado e disponível identificados como posição do cartão. Próximo vencimento identifica o ciclo ao qual pertence, inclusive quando há dívida anterior. | Abrir a fatura e registrar pagamento sobre uma fatura identificada com restante positivo. Acesso à edição de ciclo, histórico e próximas parcelas inicialmente recolhidas. |
| Faturas por cartão | Resumo do ciclo com status, período inclusivo, “Total”, “Pago” e “Restante”. Se só houver histórico, rotular a última fatura e seu estado real. Distinguir cartão sem ciclo, ciclo sem fatura e fatura aberta de valor zero. | Registrar pagamento diretamente no resumo. Manter acesso por URL às abas de histórico, pendências e configurações. Na expansão de parcelas, mostrar ciclo, vencimento, parcela e valor efetivamente registrados. |
| Detalhe da fatura | Repetir o mesmo resumo e destacar crédito aplicado quando explicar o restante. Movimentos separados por texto, com data, origem e valor. Divergência da instituição identificada perto do resumo. | Registrar pagamento, consultar evidências da instituição ou correções e acessar ações permitidas para o estado da fatura. Preservar item manual e histórico de ajuste existentes. |

## Leituras e semântica

- **Contas.** Reutilizar `GET /accounts` e `/accounts/{id}`. `currentBalance` é a posição atual. `referenceBalance` é a referência do saldo manual e, na importada, espelha o valor da origem. “Saldo disponível” requer declaração independente da origem. Neste contrato aparece como “Não informado” quando ausente. Reserva permanece em `/accounts/{id}/reserved-balances` e pode integrar o patrimônio como ativo separado. Formatar `balanceReferenceAt` como referência do saldo e `lastSyncAt` como sincronização local. Mostrar data da instituição somente quando a fonte a identifica. Um dia de referência permanece uma data, sem horário artificial.
- **Agregado.** Reutilizar `GET /dashboard/summary` no mesmo escopo de contas e os campos `currentBalance`, `currentBalanceReferenceAt` e `balanceQuality`. A UI agrupa para navegação e identifica as contas do total pelas condições BANK/CASH/WALLET, ativa e BRL. A consulta de cobertura tem o escopo do filtro. Para a conta elegível em detalhe, usar filtro de conta. Para uma origem sem cobertura atribuível, explicitar “Cobertura não informada”. Sem vínculo autorizado, nomes parecidos de instituição não identificam a conexão. Evitar consultas por linha apenas para repetir a cobertura do grupo.
- **Movimentos.** Usar a consulta existente de transações filtrada por conta e período. A página recente de 20 registros serve à lista. O teste de caixa deve incluir transferência, pagamento manual sem transação, pendência, mais de uma página e conta em moeda estrangeira. Conferir as entradas e saídas efetivas na moeda da conta, contabilizando o débito liquidado uma vez. `income`, `expenses` e `periodResult` do dashboard representam receitas, despesas e resultado por competência em BRL. Caso a projeção existente falhe nesse teste, justificar uma leitura delimitada a conta, período e moeda, com entradas, saídas, variação e cobertura. Informar indisponibilidade ao receber dados parciais.
- **Cartão e ciclo.** Reutilizar `GET /cards/overview`, `/accounts/{id}`, `/cards/{accountId}/invoices` e o detalhe por fatura. `creditLimit`, `usedAmount` e `availableCreditLimit` alimentam os três limites. Com limite total positivo e disponível oficial, indicar a base oficial do utilizado; quando o limite for informado pelo titular, rotular o utilizado como derivado do limite local e do disponível do provedor; no recurso à dívida calculada, rotular a estimativa. `currentInvoice` identifica a candidata a ser acompanhada; a apresentação “Fatura atual” exige OPEN. `nextDueInvoice` identifica o próximo compromisso. A fatura mostra `cycleStart`, `cycleEnd`, `closingDate` e `dueDate` já decididos. Para parcelas futuras, consultar itens dos ciclos pertinentes sob demanda. Preservar a moeda do cartão enquanto houver erro na consulta de contas; se ela for desconhecida, aguardar a identificação para apresentar importâncias monetárias e habilitar pagamento.
- **Fatura e movimentos.** Em `GET /invoices/{id}`, apresentar `total`, `paymentsTotal`, `outstanding` e `appliedCredit`. Itens usam `kind`, `source`, `transactionId` e parcela quando houver. Estorno e compra espelhados afetam o ciclo mesmo se o efeito adicional no relatório é NONE. Quando houver transação associada, consultar seu tipo e `relatedTransactionId` para mostrar “Chargeback (contestação)” e a compra original. Se a evidência identificar apenas estorno, usar “Estorno”. Pagamentos usam `amount`, `paidOn`, `status` e `source`. O identificador de cartão do registro importado não comprova conta bancária debitada. Origem desconhecida fica explícita.
- **Bill.** Na comparação, usar “Delta” e “Instituição” como cabeçalhos e “Total” e “Pago” como linhas. Associar cabeçalhos e valores também no mobile e no leitor de tela. Em Pago, o Delta mostra as liquidações confirmadas nos registros, após as decisões de duplicidade, e a instituição mostra o valor aplicável da Bill. Usar as diferenças assinadas do servidor (Delta menos instituição), indicar o lado maior quando houver diferença e identificar `syncedOn` como importação. O resumo mantém o Pago reconhecido pelo domínio. A ação existente `POST /invoices/{id}/reconcile-provider` exige motivo e confirmação para ajustar total divergente. Diferença apenas em pagos mantém as evidências para consulta.

## Diálogos financeiros

**Registro.** Abrir o mesmo `InvoicePaymentDialog` nos resumos do cartão e da fatura e no detalhe. Identificar cartão e ciclo. Sugerir o restante, permitir valor positivo parcial, conta própria ativa de mesma moeda e diferente de cartão, e data da liquidação. Quando o valor informado supera a obrigação, uma dica curta explica que o excedente pode virar crédito. Mostrar a quantia apurada pelo domínio após a releitura, sem subtração monetária no navegador. Um envio explícito chama `POST /invoices/{id}/payments` com `paymentAccountId`, `amount` e `paidOn`. A ação documenta o pagamento já realizado. Durante envio, bloquear nova confirmação. Cancelamento anterior ao envio conserva todos os valores. Sucesso anuncia pagamento e restante atualizado e reutiliza `invalidateInvoiceViews` para recarregar fatura, cartão, contas e resumos. Para timeout após o envio, conferir a leitura persistida e preservar a mesma chave de idempotência na retomada da mesma intenção. Um segundo pagamento deliberado recebe chave própria mesmo com data e valor iguais.

**Possível duplicidade.** No detalhe, um par manual/importado confirmado no mesmo ciclo, moeda, valor e data, sem vínculo comprovado, recebe indicação junto aos dois registros. Dar acesso a ambas as origens. A ação “Confirmar mesmo pagamento” exige intenção explícita e é distinta da conciliação da Bill. Para R$ 300 e dois registros de R$ 100, manter separados conserva Pago R$ 200 e Restante R$ 100. Confirmar a identidade resulta em Pago R$ 100 e Restante R$ 200, com as duas evidências consultáveis. A resposta persistida pelo servidor governa os valores após reenvio, recarga, concorrência e nova importação. A leitura atual contém os registros individuais, mas a confirmação de identidade e sua persistência precisam ser caracterizadas em teste antes de propor extensão. Só data e valor não autorizam baixa automática. Em fatura paga, comunicar conflito somente se a decisão retirar a cobertura da quitação. Uma frase junto ao par basta para explicar o motivo e manter a revisão acessível.

## Interação e falhas

- Em desktop, agrupar métricas e alinhar os valores local/instituição. Em mobile, manter a mesma sequência de leitura e a associação acessível entre valor e cabeçalho em uma coluna, ações alcançáveis, foco visível e diálogo rolável sem rolagem horizontal. Conferir 360, 768 e 1440 px, zoom de 200% e reflow em 320 CSS px.
- Manter um título principal por tela e pares rótulo–valor acessíveis. Navegar por Tab e Shift+Tab; expansões e abas anunciam seu estado. Diálogo tem nome, contexto, foco inicial e contido, Escape antes do envio e restauração de foco no acionador. Erros por campo têm associação acessível; sucesso e carregamento são anunciados. Repetir a leitura de origem, moeda, sinal e datas pelo leitor de tela. Cor, ícone e posição são pistas complementares.
- Exibir esqueleto e estado anunciado ao carregar. Diferenciar zero conhecido, ausência, histórico vazio, cobertura parcial, falha, conta incompatível, sessão expirada e conflito por alteração concorrente. Erro só na Bill ou em movimentos preserva o resumo já obtido, com ação de tentar novamente no trecho afetado. Falha de gravação mantém o contexto do formulário e requer confirmação do resultado antes de novo envio. Falha de conta/moeda não pode habilitar pagamento em BRL presumido.

## Extensões implementadas na F05

As operações abaixo foram acrescentadas porque a reprodução em teste mostrou lacuna de leitura ou de persistência. Todas são aditivas; os contratos anteriores continuam válidos.

### Caixa da conta por período

`GET /accounts/{id}/cash-summary?from=AAAA-MM-DD&to=AAAA-MM-DD` devolve `currency`, `inflows`, `outflows`, `net` e `coverage`. O cálculo é do domínio: soma movimentos `POSTED`/`RECONCILED` na moeda da conta e pagamentos de fatura `CONFIRMED` sem transação de origem, na janela inclusiva. Pendências ficam fora. `coverage=COMPLETE` para conta manual; `DERIVED` para importada, pois o extrato local pode ser parcial. O detalhe usa essa leitura para entradas, saídas e variação, sem somar páginas no cliente. Período invertido retorna 422; conta de outro titular retorna 404.

### Decisão sobre par manual/importado

O detalhe da fatura expõe `paymentPairs` com `manualPaymentId`, `importedPaymentId`, `amount`, `paidOn`, `status` (`POSSIBLE`, `SAME_PAYMENT`, `DISTINCT_PAYMENTS`), `decidedAt` e `invalidatedAt`. `POSSIBLE` sinaliza coincidência de valor/data entre um registro manual e um importado confirmados, sem vínculo decidido, e por si só não altera totais.

`POST /invoices/{id}/payment-pairs/decision` recebe `manualPaymentId`, `importedPaymentId` e `decision` (`SAME_PAYMENT` ou `DISTINCT_PAYMENTS`), com `reason` opcional. A operação valida titular, fatura, moeda, confirmação e igualdade de valor/data. `SAME_PAYMENT` mantém as duas evidências e passa a reconhecer uma única liquidação; `DISTINCT_PAYMENTS` registra a revisão e preserva as duas. Reenviar a mesma decisão é idempotente; decisão divergente ou par já usado retornam 409 e não alteram valores. Em fatura paga, `SAME_PAYMENT` só é aceito se a cobertura permanecer pelos pagamentos reconhecidos, crédito efetivamente gerado em ciclos anteriores ou Bill oficial aplicável; caso contrário retorna 409 `PAYMENT_PAIR_COVERAGE_INSUFFICIENT` e o par continua em revisão. Uma reimportação que mude valor, data ou fatura do registro importado invalida a decisão (`invalidatedAt`) sem apagá-la.

A decisão é persistida em `invoice_payment_pair_decision` (V029), com par, decisão, motivo cifrado, instante e invalidação; índices únicos parciais impedem que um pagamento participe de dois pares ativos. O histórico anterior à migração permanece legível e sem decisão.

### Comparação com a Bill

`ProviderBill` passa a expor `localPayments`: liquidações confirmadas nos registros locais após as decisões de identidade. `paymentsTotal` continua sendo o valor oficial aplicável da Bill. A diferença `paymentsDifference` é `localPayments - paymentsTotal`, e o detalhe apresenta “Delta” e “Instituição” nas linhas “Total” e “Pago”. O resumo mantém `paymentsTotal` da fatura como Pago reconhecido pelo domínio. `syncedOn` é a data de importação; a conciliação de total continua exigindo motivo e não altera a quitação.

### Leitura do cartão

`CardOverviewItem` passa a expor `usedAmountEstimated` (verdadeiro quando o utilizado vem da dívida por faltar total positivo e disponível oficial) e `lastSyncAt` (referência local da posição). A UI usa esses campos para rotular estimativa e fonte, sem recalcular limites.

## Comparação de saldos e cobertura (revisão F05)

O contrato não expõe dois saldos independentes para a mesma conta e data. Em conta manual, `referenceBalance` é a base informada e `currentBalance` é o valor derivado pelos movimentos; são conceitos distintos, não duas fontes comparáveis. Em conta importada, `currentBalance` e `referenceBalance` espelham a mesma posição do provedor. Por isso o detalhe:
- não soma reserva ao saldo e não a desconta do disponível;
- declara “Não informado” quando a origem não informa disponível;
- só calcula divergência quando existirem duas referências de mesma moeda, data e cobertura, o que não ocorre no contrato atual. A ausência é explícita em vez de presumir igualdade ou zero.

`coverage=DERIVED` no caixa de conta importada indica leitura derivada dos movimentos locais, não cobertura completa do extrato. Zero local não é apresentado como ausência de movimentação na instituição.

## Extensões de convergência (F25–F46)

As operações abaixo continuam aditivas; clientes anteriores ignoram os campos novos.

### Cobertura e referência por conta

`GET /accounts` e `/accounts/{id}` passam a expor `balanceCoverageState` (`COMPLETE`, `PARTIAL`, `UNKNOWN`, `ERROR`, `NOT_APPLICABLE`), `balanceFreshnessState` (`CURRENT`, `POSSIBLY_OUTDATED`, `UNKNOWN` ou nulo em conta manual) e `balanceFreshnessReason`. A cobertura é a do produto de contas da conexão da própria conta, resolvida em lote na lista; não é o resumo de todos os produtos, o `connectionStatus` nem o agregado do dashboard. A linha usa `lastSyncAt` como sincronização local e, em conta manual, `balanceReferenceAt` como data de referência. Cada conta custa zero requisições adicionais; a lista continua com uma leitura de contas e uma de agregado quando o total é solicitado.

### Origem do limite e do ciclo

`CardProfile` e `CardOverviewItem` passam a expor `creditLimitSource` e `cycleSource` (`PROVIDER`, `USER` ou nulo). A migration V030 grava a proveniência do limite; perfis anteriores permanecem com origem desconhecida. A UI mostra “limite informado pelo provedor”, “limite configurado localmente” ou “origem do limite não informada”, e o mesmo para o ciclo. `usedAmountEstimated` continua indicando o utilizado estimado; nenhum limite é recalculado no navegador.

### Parcelas futuras

A expansão consulta somente ciclos não pagos do período atual em diante, em ordem crescente, com uma leitura por ciclo. Falha em um ciclo não apaga os demais; a nova tentativa refaz apenas o ciclo falho. O valor exibido é o item do próprio ciclo.

### Bill ausente versus falha de sincronização

Sem `providerBill`, o detalhe distingue ausência legítima de falha de sincronização pelo estado da conexão da conta (`INCOMPLETE`, `CREDENTIAL_FAILURE`, `ACTION_REQUIRED`, `AUTHORIZATION_EXPIRED`, `ITEM_UNAVAILABLE`). A falha oferece nova tentativa no trecho e preserva Total/Pago/Restante locais; a ausência legítima informa que a Bill ainda não foi informada. Não foi necessária alteração de contrato.

### Pagamento com resultado incerto

A intenção (conta, valor, data e chave) é conservada em memória durante a sessão da SPA. Após resposta perdida ou erro 5xx/408, os campos ficam bloqueados e a próxima confirmação repete a mesma carga e a mesma chave. Fechar e reabrir o diálogo na mesma sessão recupera a tentativa. Uma rejeição definitiva (4xx) libera a correção e gera nova chave. Após sucesso, a invalidação ocorre antes da releitura da fatura; o restante anunciado é o valor persistido.

### Duplicidade associada às linhas

Cada botão de decisão referencia, por `aria-describedby`, as duas linhas de pagamento afetadas. As linhas exibem origem, data, valor e conta debitada conhecida, distinguindo candidatos do mesmo tipo. O terceiro registro permanece visível; o histórico da decisão continua após recarga, sync e reimportação.

## Extensões de convergência (F64–F86)

As decisões abaixo preservam os contratos anteriores e tornam explícitas as lacunas encontradas na revisão de 26/11/2026.

### Moeda do lançamento e da Bill

- Compra ou pagamento importado cuja moeda efetiva difere da moeda do cartão permanece consultável na moeda original, mas não gera item, pagamento nem pendência de alocação no ciclo local. A conversão explícita (`amountInAccountCurrency`) é o único caminho para compor a fatura.
- `ProviderBill` expõe `currency` e `comparable`. A moeda ausente na resposta do provedor é suprida pela moeda do cartão, nunca por BRL presumido. Bill em moeda diferente do cartão mantém total, datas e importação visíveis, mas não entra na comparação, no Pago, na quitação ou em ajuste; `totalDifference` e `paymentsDifference` ficam nulos. Pagamentos oficiais em moeda diferente da Bill não são somados; `ProviderBillPayment.currency` preserva a evidência e a ausência de moeda segue a Bill/cartão.

### Saldo e cobertura por conta

- Leitura de conta sem saldo (`balance` omitido) não apaga o último valor conhecido nem avança `balanceReferenceAt`; `lastSyncAt` continua registrando a tentativa. Zero explícito é uma posição informada.
- `balanceCoverageState` usa a cobertura do produto de contas, não o resumo de todos os produtos da conexão. Um cartão pendente não torna o saldo bancário parcial. O frescor do saldo vem da última importação concluída e da cadência do provedor; falha de tentativa posterior deixa a posição como possivelmente desatualizada.
- Cartão com limites/bandeira e sem fechamento/vencimento mantém `cardProfile` como metadado, `hasCycle=false`, `cycleSource` nulo e nenhuma fatura. A lista e o detalhe distinguem “sem ciclo” de “ciclo configurado, nenhuma fatura”.

### Cartão e faturas

- `nextDueInvoice`/`nextDueDate` representam apenas compromisso com restante positivo. O vencimento da fatura aberta sem dívida continua visível na própria fatura. A lista de faturas oferece pagamento identificado do ciclo vencido quando a aberta está zerada.
- `totalLimit` é a soma dos tetos conhecidos em BRL. A interface distingue limite não informado, zero declarado e subtotal parcial com a contagem de cartões considerados.
- A expansão de parcelas examina todos os ciclos já carregados e continua a paginação enquanto nenhuma parcela aparece; o vazio só é anunciado quando não há páginas por consultar.
- Contagens e totais de pendências e não alocadas vêm do overview. A página de movimentos é recorte visível, com carregamento, falha com retry, recorte parcial e vazio confirmado distintos. O tipo do movimento não é inferido pelo sinal.
- Dois registros manuais idênticos em conta, data e valor recebem referência “registro n de m” na linha, na decisão e no histórico.

### Pagamento e resultado incerto

- A intenção incerta continua em memória e conserva carga e chave. O diálogo oferece “Conferir resultado”, que relê a fatura e mostra Pago, Restante e quantos registros manuais iguais foram confirmados, sem decidir sozinho.
- A proteção de replay do servidor dura 24 h. Após esse prazo, a mesma intenção não é reenviada automaticamente: o titular confere o histórico e inicia explicitamente um novo registro, com chave própria.
- Após o registro, o anúncio inclui o crédito apurado pelo domínio quando houver; a dica de excedente diz que pode virar crédito, sem calcular a quantia no navegador.
