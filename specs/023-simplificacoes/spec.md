# Especificação F21 — Simplificações e remoções de baixo risco

**Feature** `023-simplificacoes` · **Data** 08/12/2026 · **Estado** Especificada · **Dependência** F08, F11, F12, F13 e F17.

O titular quer resolver as tarefas de rotina sem decidir política de saldo, sem conciliar fatura à mão e sem atravessar telas que repetem a mesma informação. Esta entrega remove dez áreas de decisão manual e de detalhe técnico, uma por vez, sem mudar saldo, fatura, patrimônio ou total de análise. [Plano técnico, F21](../../docs/plans/Delta%20Finance%20%E2%80%94%20Plano%20t%C3%A9cnico%20de%20implementa%C3%A7%C3%A3o%20%28simplifica%C3%A7%C3%A3o%29.md#f21--remoções-e-automações-de-baixo-risco)

## Cenários de uso e aceitação

### US1 — O cartão importado reflete o banco, sem conciliação manual (P1, MVP)

Quem tem cartão conectado quer que a fatura exibida seja a fatura do banco. Hoje é preciso ajustar o total local ao oficial em um diálogo auditado, e itens e pagamentos manuais continuam disponíveis mesmo quando o banco já informa tudo. **Teste independente:** num cartão importado, comparar o total exibido com o informado pelo banco e tentar registrar item ou pagamento manual.

1. Num cartão importado, a fatura do mês mostra o total informado pelo banco. Não existe ação de conciliar o total local com o oficial.
2. Quando a soma das compras conhecidas difere do total do banco, o detalhe da fatura informa a divergência com os dois valores e a diferença. A fatura continua exibindo o valor do banco, e nada bloqueia a navegação.
3. Num cartão importado não aparecem as ações de incluir item, editar item manual, excluir item e registrar pagamento à mão. Essas ações continuam disponíveis, sem alteração, num cartão cadastrado manualmente.
4. A correção de categoria, a nota e o vínculo de estorno continuam possíveis no cartão importado, porque não alteram o total vindo do banco. Ao corrigir, o total do banco permanece e a divergência é recalculada.
5. Um cartão manual mantém o ciclo atual: incluir compras, registrar pagamentos parciais, editar e excluir. A fatura manual não perde nenhuma capacidade.

### US2 — De qualquer total, chegar aos lançamentos que o compõem (P1)

Quem vê um total no Orçamento ou no Início quer a lista que fecha aquele número. Hoje cada tela abre um drawer próprio, com filtros e paginação diferentes do restante do produto. **Teste independente:** a partir da composição de uma categoria no Orçamento e de um total no Início, abrir os lançamentos e conferir o valor.

1. Em Planejamento → Orçamento, "Ver lançamentos" de uma categoria abre Transações filtrada por aquela categoria e pelo mês exibido, com o total do recorte visível.
2. Em Início, tocar num total ou numa categoria leva à mesma lista filtrada, pelo mesmo caminho, com o mesmo total.
3. O total mostrado na lista é igual ao total que originou o clique, ao centavo, salvo quando a origem declara cobertura parcial. Nesse caso a lista informa que o total é parcial.
4. Os dois drawers de composição deixam de existir. Nenhum outro caminho do produto depende deles, e a navegação de volta preserva o mês.
5. Um recorte sem lançamentos abre a lista no estado vazio, com o mês e a categoria ainda identificados, e sem total inventado.

### US3 — Ver a transação sem jargão técnico (P2)

Quem abre um lançamento quer conferir valor, data, conta, categoria e notas. Hoje o mesmo painel mostra proveniência da categoria, prioridade da regra, versão da regra, identificador externo mascarado e campos editados. **Teste independente:** abrir um lançamento com regra aplicada e outro sem regra.

1. O detalhe mostra, na primeira dobra, categoria, conta, data, valor e notas. Proveniência, prioridade, versão da regra, identificador externo e histórico de campos ficam num bloco "Detalhes técnicos", recolhido por padrão.
2. Expandir o bloco mostra o mesmo conteúdo que existe hoje, com os mesmos valores. Nada é apagado.
3. Um lançamento sem regra aplicada, sem identificador externo e sem correção apresenta o bloco vazio de forma explícita, e não como espaço em branco.
4. A ação de ignorar nas análises, a de criar regra e as de editar e excluir permanecem visíveis fora do bloco recolhido.

### US4 — Categorizar em lote sem prévia obrigatória (P2)

Quem aplica uma categoria a muitos lançamentos não quer revisar item por item antes de cada aplicação. **Teste independente:** aplicar categoria a 3 lançamentos e depois a 60.

1. Aplicar a um conjunto de até 50 lançamentos acontece diretamente, com um aviso que oferece "Desfazer" pelo prazo já existente.
2. Acima de 50 lançamentos, a prévia continua aparecendo antes da aplicação, com a contagem e os itens já exibidos hoje.
3. O desfazer restaura a categoria anterior de todos os itens aplicados, inclusive os que estavam sem categoria.
4. Uma aplicação que falhe no meio informa o que foi aplicado e mantém o desfazer disponível para o que foi aplicado.
5. O aviso de desfazer desaparece depois do prazo, sem deixar a lista inconsistente.

### US5 — Criar a regra no momento em que corrijo a categoria (P3)

Quem corrige uma categoria pela terceira vez quer que o produto ofereça a regra naquele instante, sem ir a uma página própria. **Teste independente:** corrigir a categoria de um lançamento com descrição reconhecível e conferir a próxima importação.

1. Ao trocar a categoria de um lançamento com descrição, aparece a oferta "Sempre categorizar 'IFOOD' assim", com a descrição proposta e a categoria escolhida.
2. Aceitar cria a regra e informa que ela vale para os próximos lançamentos. Recusar mantém apenas a correção daquele lançamento.
3. A oferta não aparece quando o lançamento não tem descrição utilizável, quando a categoria foi limpa ou quando já existe uma regra equivalente para o mesmo trecho e categoria.
4. A página de regras continua existindo em Configurações, com o formulário e a prévia atuais. Nenhuma regra é criada sem confirmação do titular.
5. A oferta não aplica a regra retroativamente aos lançamentos já existentes, além da correção que o titular acabou de fazer.

### US6 — Saldo reservado como uma linha, sem escolher política (P3)

Quem tem valor reservado na conta quer ver quanto está reservado. Hoje precisa escolher um tratamento e acompanhar uma evolução mensal da reserva. **Teste independente:** abrir uma conta com valor reservado e outra sem.

1. A conta com valor reservado mostra uma única linha "Reservado: R$ X". A conta sem reserva não mostra a linha.
2. O seletor de tratamento e o gráfico de evolução da reserva deixam de existir. Nome de exibição da conta e da reserva continuam, porque o nome importado costuma ser pouco claro.
3. A linha agrega as reservas conhecidas da conta. Reserva total ou parcialmente desconhecida é apresentada como indisponível, e não como zero.
4. Nenhum valor exibido muda nesta entrega: conta, Início, Orçamento, patrimônio e total de análise continuam com os mesmos números. A escolha de tratamento deixa de ser oferecida, mas o efeito que ela já produz hoje no patrimônio é preservado até a consolidação da regra na limpeza técnica.

### US7 — Investimentos sem a aba Aportes (P3)

Quem acompanha a carteira quer quanto rendeu e quanto foi aplicado. Hoje "quanto foi aplicado no mês" mora numa aba própria, com conciliação de caixa e débitos de liquidação. **Teste independente:** abrir Investimentos e comparar o aplicado no mês com o valor antes exibido na aba.

1. A aba Aportes deixa de existir. "Aplicado no mês" aparece dentro de Rendimento, com o mesmo valor líquido de aplicações e resgates.
2. A ordem das abas passa a ser Rendimento, Posições, Proventos e Patrimônio. Um link antigo com a aba de aportes abre Rendimento.
3. Os detalhes que só existiam na aba Aportes — saldo ocioso, débitos de liquidação e a tabela mensal — deixam de ser exibidos. Nenhum valor de posição, provento ou patrimônio muda.
4. Rendimento continua informando quando o mês não permite calcular taxa, exibindo o ganho em reais quando disponível.
5. Perímetro de investimento e conta da corretora continuam identificáveis pelos caminhos existentes.

### US8 — Patrimônio sem captura manual (P3)

Quem abre Patrimônio quer a evolução mensal e seus itens. Hoje existe uma ação de capturar posição e um drawer que descreve um registro específico. **Teste independente:** abrir Patrimônio num mês com histórico e num mês sem histórico.

1. A evolução mensal do patrimônio é apresentada automaticamente, a partir dos registros que o produto já produz.
2. A ação de capturar posição manualmente deixa de existir, assim como o drawer de detalhe de um registro.
3. Itens manuais de patrimônio continuam podendo ser cadastrados, editados e excluídos.
4. Um mês sem registro de patrimônio é apresentado como ausência de dado, com a data do último registro conhecido. Não aparece zero.
5. Nenhum registro histórico é apagado. A exportação pessoal continua entregando os registros existentes.

### Casos de borda

- Uma fatura importada de cartão que também recebeu itens manuais antes desta entrega continua exibindo o total do banco. Os itens manuais permanecem consultáveis no detalhe e passam a compor apenas a divergência informada.
- Um cartão importado sem total informado pelo banco, ou com informação ainda não sincronizada, exibe o estado de indisponibilidade já existente. Não cai para total manual nem para zero.
- O valor reservado pode ser igual, maior ou menor que o saldo da conta. A linha mostra o valor conhecido e a conta continua exibindo o saldo que já exibe hoje.
- Uma aplicação em lote iniciada antes desta entrega e ainda dentro do prazo de desfazer continua desfazível depois da atualização.
- Um recorte de Transações aberto a partir de um total mantém os filtros de mês, categoria e tag. Intervalo livre e filtro de conta continuam disponíveis em "Mais filtros".
- Uma categoria usada na composição do Orçamento e sem lançamentos no mês leva à lista vazia, com o total zero identificado como zero real.
- A oferta de criar regra não aparece em transferências, pagamentos de fatura e itens sem categoria, onde a regra mudaria o significado financeiro.
- A máscara de valores cobre os novos caminhos: aviso de divergência da fatura, linha de valor reservado, aplicado no mês em Rendimento, aviso de lote e "Detalhes técnicos".
- Recurso de outro titular continua respondendo como inexistente em toda consulta e ação tocada por esta entrega.

## Requisitos

### Requisitos funcionais

- **FR-001** Em cartão com fatura informada pelo banco, o total exibido é o do banco. Retirar a ação de conciliação manual entre total local e oficial, preservando a comparação como aviso informativo no detalhe da fatura.
- **FR-002** Restringir inclusão, edição e exclusão de itens manuais e o registro de pagamento manual aos cartões cadastrados manualmente. Em cartão importado, essas ações deixam de ser oferecidas. Correção de categoria, nota e vínculo de estorno continuam disponíveis nos dois casos.
- **FR-003** Remover os dois drawers de composição de lançamentos e encaminhar "Ver lançamentos" e os totais do Início para a lista de transações filtrada por categoria e mês, exibindo o total do recorte.
- **FR-004** Manter no detalhe da transação apenas categoria, conta, data, valor e notas na primeira camada. Recolher proveniência, prioridade, versão, identificador externo e histórico de correções num bloco "Detalhes técnicos", sem remover conteúdo.
- **FR-005** Aplicar categorização em lote diretamente, com aviso e desfazer pelo prazo vigente, quando o conjunto tiver até 50 lançamentos. Acima de 50, manter a prévia antes da aplicação.
- **FR-006** Oferecer a criação de regra de categorização a partir da descrição no momento em que a categoria de um lançamento é alterada, exigindo confirmação e não aplicando retroativamente. Manter a página de regras em Configurações.
- **FR-007** Exibir o valor reservado como uma única linha na conta e remover o seletor de tratamento e o histórico mensal da reserva. Preservar nomes de exibição de conta e reserva. Preservar também o efeito que o tratamento escolhido já produz hoje na composição do patrimônio, para que nenhum total mude nesta entrega.
- **FR-008** Remover a aba Aportes e apresentar o valor líquido aplicado no mês dentro de Rendimento. Redirecionar referências à aba antiga para Rendimento. Não alterar posições, proventos ou patrimônio.
- **FR-009** Apresentar a evolução mensal do patrimônio de forma automática e remover a captura manual de posição e o drawer de detalhe do registro. Manter o cadastro, a edição e a exclusão de itens manuais.
- **FR-010** Preservar saldos, faturas, patrimônio, proventos e totais de análise em todas as remoções. Para o mesmo recorte, o total exibido em Transações, Início e Orçamento permanece igual ao existente antes da entrega.
- **FR-011** Manter disponíveis, até a limpeza técnica final, as operações que perdem o último consumidor nesta entrega, sinalizando-as como obsoletas no contrato público da API. Nenhuma rota ou link profundo existente deixa de resolver.
- **FR-012** Preservar os dados que deixam de ser editáveis: registros históricos de reserva, snapshots de patrimônio e vínculos de itens manuais em faturas importadas continuam consultáveis e presentes na exportação pessoal. Nada é apagado fisicamente.
- **FR-013** Restringir toda consulta, alteração e remoção ao titular autenticado, respondendo a recurso de outro titular como inexistente, sem revelar existência.
- **FR-014** Aplicar a máscara de valores e a navegação por teclado e leitor de tela a todos os caminhos alterados, mantendo a identificação textual de cada valor oculto.
- **FR-015** Entregar cada área como incremento independente, reversível isoladamente e sem dependência de ordem entre as remoções de mesmo risco, exceto pela ordem de publicação definida no plano.

### Entidades do produto

| Entidade | Significado |
| --- | --- |
| Fatura exibida | Valor que o titular vê para o mês do cartão, com origem declarada: banco ou cadastro manual. |
| Divergência de fatura | Diferença informativa entre o total do banco e a soma das compras conhecidas. |
| Item manual de fatura | Compra ou ajuste digitado pelo titular, permitido apenas em cartão sem informação do banco. |
| Detalhe técnico do lançamento | Conjunto recolhido com proveniência, prioridade e versão da regra, identificador externo e correções. |
| Aplicação em lote | Alteração de categoria aplicada a um conjunto de lançamentos, com desfazer por prazo determinado. |
| Regra sugerida | Proposta de categorização automática derivada da descrição, criada só após confirmação. |
| Valor reservado | Parte do saldo da conta identificada como reservada, apresentada como linha informativa. |
| Valor aplicado no mês | Quantia líquida de aplicações e resgates de investimento no mês, apresentada dentro de Rendimento. |
| Registro patrimonial | Observação mensal do patrimônio, produzida pelo produto e consultável sem captura manual. |

## Critérios de sucesso

- **SC-001** Em cartão importado, nenhuma tarefa exige alinhar manualmente o total local ao do banco. A divergência, quando existir, é identificável numa única abertura do detalhe da fatura.
- **SC-002** Partindo de um total em Orçamento ou Início, o titular chega à lista de lançamentos em um clique, vendo o mesmo total do recorte. Antes da entrega eram necessários ao menos dois cliques e um painel distinto por tela.
- **SC-003** O detalhe da transação apresenta no máximo cinco informações antes de qualquer expansão. O bloco recolhido revela exatamente o conteúdo exibido hoje.
- **SC-004** Aplicar categoria a até 50 lançamentos exige uma confirmação, contra as duas atuais. Acima de 50, o número de confirmações permanece o atual.
- **SC-005** Depois de cada uma das oito histórias, os valores de saldo, fatura, patrimônio, proventos e totais de análise são idênticos aos anteriores à entrega, ao centavo, para os mesmos recortes.
- **SC-006** Em testes com dois titulares, nenhuma consulta ou ação cruzada tem êxito, e todos os totais de ambos permanecem iguais antes e depois.
- **SC-007** As telas alteradas passam por verificação de acessibilidade sem violações e funcionam por teclado, com leitor de tela e com a máscara ativa, nas larguras 320, 375, 768 e 1280 px nos temas claro e escuro.
- **SC-008** O número de destinos do menu, o número de drawers próprios de lançamentos e a quantidade de termos técnicos na primeira dobra de Início, Transações e Contas não aumentam em nenhuma história.

## Premissas e limites

A F12 já entregou a página única de cartão e fatura, a F13 a confirmação automática de correspondências, a F17 o Rendimento com o valor aplicado e a F08 a barra de totais da lista. Esta entrega assume que a composição de um total é sempre representável como um recorte de categoria e mês na lista de transações.

A ordem de publicação segue o risco crescente definido no plano: detalhes técnicos, drawers redundantes, aba Aportes, saldos reservados, regras e lote, faturas importadas. Cada área é reversível isoladamente, e a reversão de uma não exige a das demais.

O seletor de tratamento de reserva deixa de existir nesta entrega, mas o efeito que ele produz hoje no patrimônio é preservado. Consolidar a reserva como parte do saldo, deixando de compor o patrimônio como ativo separado, é uma decisão da fase seguinte, anunciada e com migração própria. A remoção física das colunas e tabelas que perdem uso, a remoção das operações apenas sinalizadas como obsoletas e o fim dos redirecionamentos também pertencem à limpeza técnica. Não há novo módulo de análise, novo indicador financeiro nem mudança de regra de cálculo nesta entrega.

Cartão cadastrado manualmente que posteriormente receba informação do banco passa a seguir as regras de cartão importado na apresentação da fatura. Migrar dados entre os dois modos e conciliar o histórico anterior fica fora desta entrega.
