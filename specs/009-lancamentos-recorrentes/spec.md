# Feature Specification — F07 · Lançamentos recorrentes e compromissos previstos

**Feature Branch** · `feature/roadmap-f07-recurring`
**Created** · 2026-12-02
**Status** · Especificação validada para planejamento
**Input** · Registrar salários, aluguéis, assinaturas e compromissos recorrentes. Distinguir a previsão do lançamento efetivado pelo estado e pela data, e explicar o efeito financeiro de associá-los.

## Clarifications

### Session 2026-12-02

- Q: Como tratar um compromisso recorrente cujo próximo valor ainda é desconhecido? → A: Aceitar valor fixo, estimativa opcional ou valor em aberto. A ocorrência aparece na agenda em todos os casos. Somar os valores informados e marcar o total como parcial quando faltar algum valor.
- Q: Depois da primeira confirmação, quando o Delta poderá associar as próximas ocorrências sozinho? → A: Reservar a automação para uma versão futura. Na F07, cada ocorrência exige confirmação do titular, inclusive quando uma nova importação traz uma única correspondência exata.

## User Scenarios & Testing

### User Story 1 — Ver o que está previsto (P1)

Como titular, quero saber quanto espero receber ou gastar e em que dia, inclusive quando ainda não encontrei o lançamento no extrato.

**Por que P1** · A agenda já tem valor antes de chegar a primeira movimentação bancária.
**Teste independente** · Com uma conta bancária sem movimentações, cadastrar um salário mensal, uma despesa semanal e uma assinatura anual. Conferir as datas dentro do horizonte escolhido e comparar o saldo e o extrato antes e depois.

1. Ao cadastrar salário mensal de R$ 3.000 para o dia 5, a pessoa vê a próxima entrada com “Prevista”, data prevista e valor. As próximas saídas aparecem por data e sentido. O extrato continua vazio e o saldo realizado conserva o valor inicial.
2. Ao ampliar o horizonte, aparecem as datas adicionais até o último dia incluído. Atualizar a agenda duas vezes produz a mesma lista. Reduzir o horizonte restringe a lista futura e preserva o histórico.
3. Ao consultar em 6 de maio um aluguel previsto para 5 de maio sem associação, a pessoa encontra “Sem correspondência” com a data prevista de 5 de maio. A passagem da data, por si só, não comprova atraso no pagamento nem inadimplência.
4. Para um compromisso previsto em 05/05, a agenda mostra “Prevista” em 04/05, “Prevista para hoje” em 05/05 e “Sem correspondência” em 06/05. Pular em 06/05 retira só aquela ocorrência do previsto. Reabrir em 07/05 restabelece “Sem correspondência”. Para uma ocorrência associada, a passagem dos dias conserva “Associada”.
5. Em maio, uma assinatura fixa de R$ 200, uma conta a pagar de água estimada em R$ 80 e uma conta a pagar de luz sem valor geram três ocorrências. A agenda identifica a estimativa da água e mostra “Total parcial · R$ 280”. Se todas as despesas do mês estiverem sem valor, a agenda mostra as ocorrências e omite a quantia do total parcial.

### User Story 2 — Conferir o extrato e decidir a correspondência (P1)

Como titular, quero comparar o compromisso com o lançamento do extrato e saber quanto continuará previsto se eu confirmar.

**Por que P1** · Uma despesa já reconhecida no extrato só pode pesar uma vez no realizado.
**Teste independente** · Partir de duas despesas previstas e de um único débito efetivado. Conferir a prévia, cancelar, confirmar e repetir a confirmação. Comparar a agenda, o extrato e os totais a cada passo.

**Exemplo de aceitação.** Em 07/05 há dois compromissos em maio, aluguel de R$ 1.000 e assinatura de R$ 200. O extrato já contém o débito de R$ 980 do aluguel. A revisão identifica os dois registros, mesmo quando as descrições coincidem.

| Registro na revisão | Estado | Data principal | Valor de saída |
| --- | --- | --- | ---: |
| Aluguel da regra mensal | Sem correspondência | 05/05 | R$ 1.000 |
| Débito da conta bancária escolhida | Efetivado | 06/05 | R$ 980 |

1. Antes de decidir, a pessoa vê o efeito para maio e para a moeda da previsão. Uma apresentação aceitável é “Despesas ainda previstas · R$ 1.200 → R$ 200” e “Despesa já registrada no extrato · R$ 980”. A revisão indica que o débito foi R$ 20 menor que o previsto. Cancelar conserva os dois compromissos em aberto.
2. Ao confirmar, o resultado mostra “Associada” e “Despesas ainda previstas em maio · R$ 200”. O detalhe permite reencontrar a previsão de 05/05 e o débito efetivado em 06/05. Apenas a assinatura continua em aberto. O extrato contém a mesma despesa de R$ 980, com os mesmos dados, e o saldo realizado é idêntico ao anterior. A diferença de R$ 20 não vira pendência.
3. Para um salário previsto de R$ 3.000 e crédito efetivado de R$ 3.100, a revisão identifica uma entrada. Confirmar retira R$ 3.000 das receitas ainda previstas e preserva os R$ 3.100 já reconhecidos na data do crédito.
4. Se duas movimentações forem compatíveis, ambas ficam disponíveis para comparação por conta bancária, valor e data. Ignorar uma sugestão afasta aquele par nas consultas seguintes. A ocorrência segue aberta e a outra sugestão continua disponível. Uma importação posterior pode trazer outro candidato, inclusive para uma data prevista já passada. Reimportar o mesmo lançamento preserva escolhas anteriores e não repete a sugestão. A busca manual permite escolher um lançamento elegível, inclusive o anteriormente ignorado e a partir de uma ocorrência sem correspondência, e passa pela mesma revisão.
5. Uma parcela prevista na fatura para um mês futuro não é candidata enquanto não houver lançamento efetivado no extrato. Uma compra de assinatura no cartão pode identificar a previsão pelo lançamento da compra. A parcela já registrada continua com um único item de fatura. O pagamento da fatura, ainda que tenha o mesmo valor e descrição semelhante, não identifica a assinatura nem gera outra despesa.
6. No exemplo da água, luz e assinatura, chega um débito de luz de R$ 95. Na revisão manual, a pessoa vê a data prevista da luz, “Valor em aberto” e os R$ 95 efetivados na data do extrato. Antes de confirmar, vê que continuarão previstos R$ 280 para água e assinatura. Ao confirmar, o total de R$ 280 perde o rótulo “Total parcial”, pois todos os compromissos restantes têm valor. O débito de R$ 95 continua registrado uma vez. Desfazer restaura a ocorrência sem valor e o rótulo de total parcial.
7. Após a confirmação do aluguel de maio, a importação de junho traz um único débito que coincide com o valor fixo, a conta bancária, a moeda, a contraparte e a data esperada. A ocorrência de junho continua aberta e o valor continua previsto até o titular confirmar. Reimportar o débito mantém uma única sugestão. A confirmação afeta somente o previsto de junho e preserva o efeito financeiro original do débito.

### User Story 3 — Ajustar a regra preservando decisões anteriores (P2)

Como titular, quero ajustar o aluguel, suspender uma assinatura por um período ou encerrar a regra e ainda consultar o que aconteceu nos meses anteriores.

**Por que P2** · Mudanças no compromisso devem valer para o futuro sem mudar o significado das decisões já tomadas.
**Teste independente** · Partir de uma regra com uma ocorrência associada, uma passada em aberto e duas futuras. Editar, pausar, retomar e encerrar. Conferir datas, valores e histórico após cada ação.

1. Editar o valor ou a frequência muda as previsões futuras abertas. A ocorrência associada conserva valor previsto original, data e ligação com o extrato. A passada em aberto continua disponível pelo valor original.
2. Pausar suspende as futuras abertas da agenda e dos totais previstos. Retomar inclui as próximas datas da cadência a partir da retomada, uma vez cada. As datas transcorridas durante a pausa não viram compromissos pendentes. Por exemplo, para uma regra mensal de dia 5, pausar em 05/04 e retomar em 06/05 coloca 05/06 como próxima data.
3. Encerrar retira as previsões futuras e preserva o histórico consultável, inclusive as decisões anteriores. A pessoa conhece o efeito e a data de vigência antes de decidir.

### Casos Limite

- A mensal conserva o dia escolhido como referência. Para regras nos dias 29, 30 e 31, fevereiro de 2027 gera uma ocorrência por regra no dia 28 e março volta a gerar nos dias 29, 30 e 31. Em fevereiro de 2028 as três caem no dia 29. Uma regra no dia 31 cai em 30/04 e volta a 31/05. Fins de semana e feriados conservam a data de calendário. A anual de 29/02 usa 28/02 em ano comum e volta a 29/02 no ano bissexto. A semanal avança sete dias de calendário.
- Uma previsão de 31/05 pode corresponder a um lançamento de 01/06. A prévia reduz o previsto de maio e identifica o realizado em junho. A confirmação preserva a data de cada registro.
- Um lançamento pendente ou removido fica fora das opções. Se o lançamento perder a elegibilidade entre revisão e confirmação, a ocorrência continua aberta, com orientação para selecionar outro lançamento. Se isso ocorrer depois, o vínculo fica disponível no histórico para revisão, a ocorrência volta a ficar em aberto e a mudança é sinalizada. Uma nova associação exige decisão do titular.
- Depois da confirmação, uma mudança efetiva de valor ou de data do lançamento invalida o vínculo, inclusive dentro da tolerância da sugestão. Mudança apenas de categoria que conserve a natureza econômica e reimportação sem alteração preservam o vínculo. Mudança de conta bancária, moeda, sentido, natureza incompatível, perda de efetivação ou remoção invalidam o vínculo. A regra vale igualmente para escolha sugerida e manual. Registrar a invalidação uma vez e devolver a previsão elegível ao aberto uma vez. Se a origem voltar ao estado anterior antes da próxima consulta, a associação ainda exige nova decisão. O realizado segue os fatos atuais do extrato.
- Duas confirmações simultâneas do mesmo par têm um único efeito. Se duas ocorrências disputarem o mesmo lançamento, só uma fica associada. A outra continua aberta para revisão.
- Se a atualização do extrato falhar, a agenda e o histórico continuam disponíveis. A busca usa os dados locais, informa a última atualização conhecida e oferece o próximo passo aplicável. Um extrato parcial não prova que o compromisso deixou de ser pago.

## Requirements

### Functional Requirements

- **FR-001** — O titular pode criar e editar uma regra com nome, entrada ou saída, moeda, conta bancária própria e primeira data prevista (âncora). Aceitar valor fixo positivo ou valor variável, com estimativa positiva opcional. Deixar a estimativa vazia permite salvar a regra e gerar a ocorrência na data prevista. A categoria é opcional. Deve escolher frequência semanal, mensal ou anual. Campo inválido identifica o que corrigir antes de gerar ocorrências.
- **FR-002** — Gerar apenas ocorrências previstas, em um horizonte configurável de 1 a 90 dias inteiros, com padrão de 90 e preferência única por titular. Recusar 0 e 91, preservando a preferência vigente. A data inicial e o último dia do horizonte são inclusivos. Com horizonte de N dias, gerar somente datas da cadência entre hoje e hoje + N − 1, inclusive, a partir da primeira data da regra. Um horizonte de um dia inclui apenas hoje. Ao avançar o dia, ampliar, reduzir e voltar a ampliar o horizonte ou atualizar o extrato, preservar a identidade por regra e data, o estado decidido e as sugestões ignoradas. Uma segunda regra com a mesma data conserva sua própria ocorrência. Gerar, rever ou associar uma previsão nunca cria uma transação efetivada (`POSTED`), nem inicia pagamento, Pix ou transferência.
- **FR-003** — A agenda distingue entradas e saídas, lista próximas obrigações em ordem cronológica e permite consultar ocorrências passadas sem correspondência. Valores previstos em aberto são apresentados por mês-calendário no fuso de São Paulo, moeda e sentido, somando valores fixos e estimativas informadas de todas as ocorrências abertas elegíveis do titular naquele mês. Filtros de conta bancária e categoria restringem apenas as linhas da agenda e não reduzem esse total. Quando alguma ocorrência aberta do grupo estiver sem valor, identificar o total como parcial e apresentar apenas a soma disponível. Se todas estiverem sem valor, omitir a quantia. Esses totais ficam separados do saldo, do consumo do orçamento e das receitas ou despesas realizadas.
- **FR-004** — Identificar a ocorrência por estado e data prevista, e o lançamento por estado de efetivação e data do extrato, inclusive quando caem no mesmo dia. Cada registro tem uma data principal. Datas secundárias de cada registro ficam em “Detalhes”. O estado é legível sem depender de cor.
- **FR-005** — Sugerir somente transações efetivadas disponíveis no extrato do titular, de conta bancária, moeda, sentido e natureza compatíveis. Comparar valor e proximidade de datas conforme as premissas abaixo. Quando houver categoria na regra e no lançamento, a coincidência ajuda a comparar candidatos. Uma categoria ausente ou diferente permite revisão e não dispensa os demais critérios. Associar preserva ambas as categorias. Mostrar os fatores que permitem decidir e explicitar divergências. A descrição sozinha jamais autoriza sugestão ou vínculo. Pendências, transferências próprias e pagamentos de fatura não servem como receitas ou despesas recorrentes.
- **FR-006** — Mostrar sugestões sem selecionar automaticamente um vencedor. Confirmar, ignorar um par ou procurar manualmente são decisões distintas. Uma escolha manual pode resolver diferenças de data ou valor, mantendo as condições de titularidade, moeda, conta bancária, sentido, natureza e efetivação. A primeira e cada nova associação exigem confirmação explícita.
- **FR-007** — Tanto na sugestão quanto na escolha manual, antes de confirmar, mostrar o previsto em aberto antes e depois e o valor já efetivado com seu sentido. Esse previsto usa o mês-calendário de `expectedOn`, a moeda e o sentido da ocorrência, incluindo todas as abertas elegíveis do titular no mês, independentemente dos filtros da lista. Após confirmar, mostrar o resultado e o total previsto restante. Retirar a ocorrência dos previstos em aberto uma única vez. Para valor fixo ou estimado, deduzir o valor previsto integral mesmo quando o valor real difere. Para valor em aberto, atualizar a quantidade de ocorrências e a indicação de total parcial, preservando as quantias previstas conhecidas. A associação conserva o valor original da previsão, inclusive quando estava em aberto. Preservar valor, data, conta bancária, categoria, estado, histórico e efeito financeiro da transação original. Cancelar a revisão não produz efeito. O comprovante e a consulta posterior identificam o mesmo lançamento que o titular conferiu, inclusive entre dois débitos homônimos.
- **FR-008** — Cada associação ativa liga uma ocorrência a um lançamento. Impedir dupla utilização, inclusive na busca manual e na repetição de uma ação. Permitir corrigir um engano desfazendo a associação, registrar a decisão e devolver a previsão elegível ao total em aberto. Não criar compra, parcela, item de fatura, pagamento ou ajuste compensatório a partir do vínculo.
- **FR-009** — Editar, pausar, retomar e encerrar afetam datas a partir da vigência, preservando os valores e as decisões históricas conforme a história 3. Ocorrências futuras já associadas conservam o vínculo. Registrar quando a regra mudou e quando o titular confirmou, ignorou ou desfez uma associação.
- **FR-010** — Revalidar a disponibilidade do lançamento ao confirmar e sinalizar vínculos que perderam validade. Falhas e repetições preservam o histórico e não deixam ajustes parciais. Com dois titulares, nenhum pode descobrir, consultar, associar ou modificar registros do outro. Regras, decisões, datas, contas bancárias e valores são dados financeiros privados. O diagnóstico de falhas não expõe seu conteúdo. Após confirmar por sugestão ou busca manual, aplicar as condições de reabertura dos Casos Limite. Ao descartar o extrato de uma conexão ou de todas, o expurgo alcança detalhes, histórico financeiro da origem, exportação e respostas de comandos repetidos. O titular ainda pode consultar a decisão sobre a previsão.
- **FR-011** — Aplicar os critérios de texto e acessibilidade abaixo em todas as superfícies da F07, inclusive histórico, detalhes, diálogos e estados transitórios.
- **FR-012** — Classificar a ocorrência aberta pela data prevista no fuso de São Paulo. A virada do dia só muda o estado temporal. Uma sugestão, inclusive em uma nova importação, mantém a ocorrência aberta até a decisão. Aplicar a tabela abaixo na agenda, na revisão e no histórico.

| Estado da ocorrência | Quando se aplica | Texto visível | Efeito sobre o previsto em aberto |
| --- | --- | --- | --- |
| `UPCOMING` | Data posterior a hoje | Prevista | Incluída no mês previsto |
| `DUE` | Data igual a hoje | Prevista para hoje | Incluída |
| `OVERDUE` | Data anterior a hoje, sem decisão que encerre a ocorrência | Sem correspondência | Incluída no mês original e disponível para revisão |
| `MATCHED` | Existe associação confirmada e válida | Associada | Excluída uma vez |
| `SKIPPED` | O titular escolheu “Pular ocorrência” para aquela data | Pulada | Excluída sem afetar as demais datas da regra |

Os estados de decisão prevalecem sobre a data. Ignorar uma sugestão descarta somente o par. Pular a ocorrência encerra a busca para aquela data, inclusive em importações posteriores. Desfazer a decisão restaura o estado correspondente à data atual, respeitando a vigência da regra. Pausar ou encerrar a regra preserva as decisões individuais e retira as futuras abertas de circulação. Uma ocorrência, em qualquer estado ou transição, tem efeito zero sobre saldo e resultado realizados.

#### Critérios de texto e acessibilidade

| Superfície | Aceitação observável |
| --- | --- |
| Títulos, sobretítulos, descrições, badges, valores, labels e hints | Um fato aparece uma vez no mesmo viewport para o mesmo registro. Remover descrições que enumeram a tela ou repetem o título. Manter um hint apenas se orientar uma escolha concreta. |
| Estados na agenda | Manter um rótulo da tabela de estados e uma data por ocorrência. Remover “Vencida”, “Em atraso”, “Inadimplente” e os códigos internos dos textos da interface. Na linha do lançamento usar “Efetivado” com a data do extrato. |
| Ações de revisão | Manter “Confirmar associação”, “Ignorar sugestão”, “Pular ocorrência” e “Procurar no extrato” para as decisões correspondentes. Somente ao pular, explicar “Esta data sairá das previsões em aberto. Você pode desfazer depois.” Remover “Pagar” e “Dar baixa” desse fluxo. |
| Fila de identificação | Usar “Aguardando identificação” apenas no título da fila; cada ocorrência aberta mantém “Procurar no extrato”. Não repetir o título como badge em cada linha. Verificar título único, ação por ocorrência e ausência do badge repetido. |
| Automação | Na F07, manter “Confirmar associação” também nas ocorrências seguintes. Testar a ausência de “Associar automaticamente”, de controles de ativação e de avisos sobre funcionalidades futuras. |
| Histórico de decisões | Exibir “Sugestão ignorada”, “Associação desfeita” ou “Associação invalidada”, com o motivo quando aplicável, e não usar códigos internos. Verificar o rótulo e o motivo aplicável em cada decisão, sem estado concorrente. |
| Linguagem | Usar termos que a pessoa encontra no extrato e na agenda. Os testes de ausência cobrem textos defensivos, inclusive “nenhuma posição foi inventada”, “não inventa contagens”, “não são tratadas como saldo zero”, “nada é alterado”, “não há obrigação local” e equivalentes, inclusive os fragmentos “inventad”, “não inventa” e “não é tratada como zero”. |
| Vocabulário excluído do texto visível | Verificar ausência de “total autoritativo”, “domínio”, “frescor”, “evidência”, “consentimento”, “snapshot”, “perímetro”, “índice”, “atribuição”, “quitação”, “recorte”, “fallback”, “backfill” e “taxonomia”. |
| Vazios e alertas | Cada vazio reúne causa e próximo passo em uma frase diferente do botão. Manter “Criar regra” como ação e “Você ainda não tem regras, então comece pelo compromisso que vem a seguir.” como vazio. Na revisão sem candidatos, usar “A busca não encontrou um lançamento compatível, mas você pode conferir outras datas.” com a ação “Procurar no extrato”. Cada alerta informa o ocorrido e o que fazer em até duas frases. Exemplo “Este lançamento saiu do extrato. Escolha outro para o aluguel.” |
| Ações destrutivas | Antes da ação, informar sua consequência, se pode ser desfeita e a partir de quando produz efeito ou até quando pode ser revertida. O encerramento definitivo indica o efeito imediato e a preservação do histórico. |
| Contexto e datas | Quando aplicável, identificar visivelmente origem, atualização, cobertura, estimativa ou valor oficial e dados parciais, com a explicação em “Detalhes” ou dica acessível. Cada card tem uma data principal. Na revisão do par, cada lado tem o próprio estado e data. No resumo e na revisão, nomear o mês e o escopo “todas as previsões do mês”, independentemente dos filtros da lista. |
| Valor do compromisso | Manter “Valor estimado” junto à estimativa e “Valor em aberto” no lugar da quantia desconhecida. Reservar “Total parcial” ao agregado com alguma ocorrência sem valor. Omitir a diferença monetária na revisão quando faltar um dos valores. |
| Quantidades e dados ausentes | Usar “1 ocorrência” e “2 ocorrências”. Omitir a métrica inaplicável ou usar “—”. Nem zero nem “Não informado” substituem dado inaplicável. Um total conhecido que chegou efetivamente a zero continua válido. |
| Acessibilidade e testes | Validar por teclado e leitor de tela os nomes acessíveis (inclusive aria-label e sr-only), o anúncio de carregamento e de resultado, o foco inicial na revisão e o retorno ao acionador ao fechar. Testar presença dos estados, datas, efeito financeiro e textos de ação necessários e ausência de cada texto removido, termo proibido, repetição no contexto e plural artificial, inclusive “posição(ões)”, “conta(s)”, “item(ns)” e “transação(ões)”. |

### Key Entities

- **Regra recorrente** — Compromisso do titular que define as datas em que espera receber ou gastar e permite indicar um valor fixo ou uma estimativa. Seu estado controla as próximas previsões.
- **Ocorrência prevista** — Expectativa individual com data e moeda próprias. O valor pode ser fixo, estimado ou estar em aberto. Pode estar aberta, com ou sem sugestão, associada ou pulada pelo titular. A data passada permite localizar uma ocorrência sem correspondência.
- **Lançamento efetivado** — Movimentação existente no extrato com conta bancária, data, moeda, sentido e valor próprios. É a referência para o realizado.
- **Correspondência** — Relação sugerida ou decidida entre uma ocorrência e um lançamento. Seu histórico permite distinguir sugestão ignorada, vínculo confirmado e correção posterior.

## Success Criteria

### Measurable Outcomes

- **SC-001** — Nos casos semanal, mensal e anual, 100% das datas esperadas dentro do horizonte aparecem uma única vez, inclusive nos limites de mês e ano. A geração produz zero movimentações no extrato e zero ordens de pagamento.
- **SC-002** — Em 5 avaliações de uso com o exemplo do aluguel, pelo menos 4 pessoas identificam sem ajuda qual data era prevista, qual débito já ocorreu e quanto continuará previsto, antes de confirmar, em até 1 minuto.
- **SC-003** — Nos casos de entrada, saída, diferença de valor, virada de mês e compra no cartão, confirmar uma ocorrência com quantia informada reduz o previsto exatamente pelo valor fixo ou estimado e preserva o realizado ao centavo. Repetir a confirmação mantém as contagens e os totais. Desfazer restitui o previsto elegível uma única vez.
- **SC-004** — Em todos os cenários de ignorar, pausar, retomar, encerrar ou perder a atualização do extrato, as decisões anteriores continuam consultáveis. Nenhum cenário registra automaticamente inadimplência ou associação.
- **SC-005** — Todos os estados previstos para a interface passam pelos critérios de presença, ausência e acessibilidade da FR-011. Nos cenários com dois titulares, nenhuma informação de um fica disponível ao outro.
- **SC-006** — No cenário com os três compromissos, confirmar a luz mantém os R$ 280 de despesas previstas e remove a indicação de total parcial. Desfazer restabelece a indicação e mantém os R$ 280. Em ambos os passos o saldo e o resultado realizados conservam os valores anteriores.

## Assumptions

- **Calendário e horizonte.** Adotar dias de calendário no fuso de São Paulo, com 90 dias contando hoje por padrão. O titular pode escolher de 1 a 90 dias inteiros, inclusive. A escolha é uma preferência única por titular e se aplica a todas as regras. O horizonte limita o futuro e permite consultar o histórico separadamente. Uma nova frequência exige um caso de uso demonstrado.
- **Vocabulário.** “Conta bancária” designa a conta do titular; “compromisso” ou “conta a pagar” designa a obrigação prevista. “Conta” sem qualificador não é usada para os dois sentidos.
- **Sugestões iniciais.** Dentro da mesma conta bancária e moeda, considerar uma janela inclusiva de três dias antes ou depois da previsão. Para valor fixo ou estimado, sugerir valor exato ou, havendo identificação adicional da contraparte no extrato, diferença de até 5% sobre o valor previsto. Por exemplo, para R$ 100 em 10/05, R$ 105 em 13/05 é elegível com contraparte identificada. R$ 105,01 em 13/05 ou R$ 105 em 14/05 ficam fora da sugestão. A data considerada é a de efetivação no extrato, mesmo que a importação chegue semanas depois. Fora desses limites, a busca manual permite decidir com os valores disponíveis e as duas datas à vista. Para uma ocorrência sem valor, adotar inicialmente busca manual entre lançamentos elegíveis, pois não há referência para aplicar a tolerância monetária. Não converter moedas. Na F07 cada vínculo corresponde a uma ocorrência inteira.
- **Decisão para uma versão futura.** Se a associação automática for oferecida, ela começa desligada em cada regra. Depois da primeira associação confirmada pelo titular, ele poderá ligá-la ou desligá-la para as próximas ocorrências daquela regra. A ativação exige escolha explícita. O desligamento tem efeito imediato para decisões futuras e preserva o histórico. Somente poderá ser associado um único lançamento elegível, com valor fixo exato, mesma contraparte identificada na associação confirmada, mesma conta bancária, moeda e sentido e data de efetivação a até três dias da previsão, inclusive. Valores estimados ou em aberto, ambiguidade e falta de qualquer critério exigirão revisão pelo titular. Essa decisão orienta a versão futura e fica fora dos requisitos de entrega da F07.
- **Vigência.** Edições, pausas e encerramentos valem a partir do dia da ação para ocorrências abertas de hoje em diante. Ocorrências anteriores à vigência continuam consultáveis e as abertas ainda admitem decisão. Na retomada, incluir hoje somente se hoje fizer parte da cadência original. Conservar datas puladas ou associadas mesmo quando a janela de geração tornar a alcançá-las. Encerramento é definitivo para aquela regra. Pausa é reversível.
- **Dependências.** A F07 depende dos lançamentos já disponíveis ao titular. Pode operar com o último extrato disponível durante uma indisponibilidade da instituição. O escopo cobre compromissos cadastrados pelo titular e sua associação, sem previsão estatística nem execução de pagamentos.

### Verificação de reuso

O inventário F00 classificou INV-046, INV-047 e INV-048 como capacidades não encontradas. A busca distinguiu recorrência financeira de agendamentos de sincronização, previsão de mês da fatura e leitura de relatórios. [Inventário](../002-baseline-inventory/baseline/baseline-feature-inventory.md#inv-046--recorrência-de-receitasdespesas) · [Busca dirigida](../002-baseline-inventory/baseline/evidence/inventory/search-budget-recurrence.md) · [Conclusão](../002-baseline-inventory/baseline/evidence/inventory/search-conclusion.md)

No código em `40c328d`, a busca em servidor, migrações, cliente, contratos de consumo e testes não identificou recurso equivalente que gere ocorrências de uma regra do titular e as associe ao extrato. O orçamento mensal já existe e define limites. O extrato fornece estado e data da movimentação, a conciliação existente reconhece transferências e pagamentos de fatura, e o cartão já identifica parcelas. A F07 usa esses fatos financeiros existentes e acrescenta a expectativa e a decisão do titular. [Limites mensais](../../server/src/main/java/com/deltafinance/budgets/domain/MonthlyBudgetLimit.java) · [Transação](../../server/src/main/java/com/deltafinance/transactions/domain/Transaction.java) · [Movimentos internos](../../server/src/main/java/com/deltafinance/reconciliation/domain/InternalMatchKind.java) · [Parcelas](../../server/src/main/java/com/deltafinance/invoices/application/InstallmentService.java)

A aceitação financeira segue as regras vigentes de efetivação, não duplicação, isolamento e preservação dos dados importados. [Invariantes F00](../002-baseline-inventory/baseline/baseline-invariants.md) · [Guardrails F00](../002-baseline-inventory/baseline/baseline-guardrails.md) · [Constituição do projeto](../../.specify/memory/constitution.md)
