# Especificação — Rendimento dos investimentos

**F17 · 021-rendimento-investimentos · 07/12/2026**
Branch de trabalho `feature/simplificacao-conveniencia` · Status de planejamento
Origem: [Plano técnico de simplificação, fase 4](../../docs/plans/Delta%20Finance%20—%20Plano%20técnico%20de%20implementação%20%28simplificação%29.md#fase-4--investimentos).

## Cenários de usuário e aceitação

### US1 — Saber quanto a carteira rendeu no mês (P1)

Ao abrir Investimentos, o titular quer saber quanto ganhou ou perdeu no mês, quanto recebeu em dinheiro e quanto veio da variação dos preços. Esta é a pergunta principal da fase 4.

**Teste independente.** Abrir Investimentos com posições de R$ 50.000 no início e no fim de novembro, R$ 400 em proventos pagos e nenhuma compra ou venda. A primeira tela mostra ganho de R$ 400, taxa de 0,80%, proventos de R$ 400 e valorização de R$ 0.

1. Ao mudar o mês ou selecionar FIIs, os valores, o gráfico e a tabela passam a representar o mesmo recorte. O mês em curso indica “até hoje” e a data de corte.
2. Uma compra de R$ 10.000 por si só gera R$ 10.000 aplicados e ganho zero. Vender toda a carteira pelo valor inicial gera aplicado líquido negativo, posição final zero e ganho zero.
3. Um pagamento presente no extrato da corretora e já reconhecido como provento aparece uma só vez. Uma transferência para a corretora e o dinheiro que ficou em conta não alteram o rendimento.
4. Ao consultar uma carteira com moeda estrangeira ou informação faltante, o titular vê a cobertura e sua causa. Com apenas uma observação disponível, vê a data a partir da qual é possível medir. Dados ausentes nunca aparecem como perda integral ou ganho zero presumido.

### US2 — Comparar a série com uma referência pessoal (P2)

O titular pode usar, por exemplo, a taxa do antigo cofrinho para interpretar o rendimento. A comparação é opcional e pode ser verificada sobre uma série já conhecida.

**Teste independente.** Informar “Cofrinho” e 0,80% ao mês. Reabrir a tela com o mês da US1 e conferir diferença de 0,00 ponto percentual (taxa − referência). Trocar para 1,00% e conferir −0,20 ponto percentual.

1. Sem preferência cadastrada, a pessoa vê o rendimento e pode definir a referência. Depois de salvá-la, o gráfico e a tabela mostram a mesma referência para os meses consultados.
2. Para dois meses completos que rendem 1% e 2%, o acumulado mostra 3,02%. Uma lacuna entre os meses impede apresentar o acumulado do intervalo como completo.
3. O titular pode exportar a sua preferência junto aos dados pessoais. Outra pessoa, em sua própria sessão, vê apenas sua carteira e sua comparação.

### US3 — Confirmar a conta da corretora (P2)

O titular que já conectou uma corretora pode identificar sua conta bancária na própria tela de Investimentos. A sugestão serve para reconhecer créditos da conta e dispensa procurar configurações para começar a consultar o rendimento.

**Teste independente.** Com duas conexões, cada qual com investimentos e conta bancária própria, confirmar a conta sugerida da primeira. Ao recarregar, apenas a segunda conexão continua com sugestão.

1. Se uma conexão elegível tiver mais de uma conta candidata, o titular vê as opções daquela conexão e confirma explicitamente a desejada.
2. Uma conexão já configurada, sem recursos de investimento verificados ou sem conta elegível não gera sugestão. O rendimento continua consultável quando não há conta marcada.
3. Uma falha ao confirmar preserva as opções para nova tentativa. Após sucesso, os proventos passam a refletir os créditos elegíveis e o titular pode rever a marcação em Contas.

### Casos de borda

- **Base zero conhecida.** Com aporte de R$ 1.000, posição final de R$ 1.020 e base inicial comprovadamente zero, exibir R$ 20 e taxa indisponível (`null`, não `0,00%`). Se o capital ponderado for zero ou negativo, preservar o ganho apurável.
- **Primeiro mês e lacunas.** O primeiro mês fechado requer os valores de dois fechamentos consecutivos. Com uma captura dentro do mês corrente, apresentar o ganho desde aquela data, quando calculável. Uma lacuna posterior deve ficar visível na série.
- **Cobertura parcial.** Posições estrangeiras ficam fora do cálculo em reais. Um ativo temporariamente indisponível exige distinguir falta de valor de encerramento confirmado. Um crédito em reais sem ativo identificado entra no total da carteira e fica sem atribuição de classe.
- **Falhas e privacidade.** Distinguir carregamento, ausência de dados, sincronização pendente, falha de leitura e sessão expirada. O modo de ocultar valores cobre também o resumo textual, a tabela e o gráfico.

## Requisitos

### Requisitos funcionais

- **FR-001** — Abrir Investimentos em Rendimento, com o seletor de mês civil do Delta. Oferecer navegação para Posições, Proventos e Patrimônio, preservar os acessos existentes a Aportes e aos detalhes de posições.
- **FR-002** — Apurar o resultado das posições em reais a cada mês. Aplicado líquido é a soma das compras menos vendas e resgates de principal. Valorização é a variação das posições menos o aplicado líquido. Ganho é valorização mais proventos recebidos.
- **FR-003** — Dividir o ganho pelo capital inicial ajustado pelo tempo em que cada aplicação ou resgate afetou a carteira (Dietz modificado). Preservar sinais; zero conhecido (`0,000000`) e taxa indisponível (`null`) são estados distintos, e somente a indisponibilidade interrompe o acumulado.
- **FR-004** — Usar valores de fechamento observados para meses passados e a observação atual para o mês em curso. Distinguir resultado completo, parcial e indisponível. Identificar período efetivo e causas de cobertura. Exibir, por conexão, a última tentativa, a última sincronização bem-sucedida e o frescor. Exibir componentes conhecidos mesmo quando faltar base para derivar o ganho.
- **FR-005** — Permitir consultar a carteira e cada classe de ativo. Usar os mesmos proventos em reais da aba Proventos no período equivalente, considerando pagamentos da instituição, manuais e créditos bancários elegíveis de conta marcada como investimento, com lançamento `POSTED` ou `RECONCILED`, vinculados ou não a uma posição.
- **FR-006** — Exibir barras mensais, tabela acessível equivalente, aplicado líquido, proventos, valorização, ganho, taxa e acumulado desde o `from` efetivo — o primeiro mês calculável quando omitido, limitado à janela máxima — até o mês escolhido. Resultado do provedor e estimativa de resultado ficam no detalhe da posição.
- **FR-007** — Permitir salvar rótulo e taxa mensal de referência por titular e alterá-los. Exibir a linha de referência e a diferença da taxa em pontos percentuais, calculada como `taxa do mês − referência` e positiva quando o rendimento superar a referência.
- **FR-008** — Sugerir apenas contas bancárias elegíveis do titular na mesma conexão com recursos de investimento verificados e sem conta marcada. Mostrar a pergunta em linguagem comum e aplicar a marcação apenas após confirmação.
- **FR-009** — Tratar posições, movimentos, nomes de conta e preferência como dados financeiros privados. Restringir leitura e escrita ao titular, proteger dados armazenados, incluir a preferência em exportação pessoal, exclusão do titular e renovação de chaves.
- **FR-010** — Oferecer as operações pelo teclado e tornar mês, cobertura e valores legíveis na tabela em celular e desktop. Respeitar o tema e a máscara de valores também em descrições acessíveis.

### Entidades principais

- **Carteira mensal** reúne limites do período, posições, classe, fluxos, componentes do resultado e evidência de cobertura.
- **Referência pessoal** associa ao titular um nome e uma taxa mensal de comparação.
- **Sugestão de conta** relaciona temporariamente uma conexão de investimento às contas elegíveis do mesmo titular.

## Critérios de sucesso

- **SC-001** — A partir do menu principal, uma seleção de Investimentos mostra ganho e taxa do mês, ou o motivo de sua indisponibilidade. O caso de R$ 50.000 e R$ 400 fecha em 0,80%.
- **SC-002** — Em cada mês verificável, ganho menos valorização bate ao centavo com os proventos. A soma de proventos da carteira no intervalo coincide ao centavo com a aba Proventos no mesmo recorte em reais.
- **SC-003** — Em todos os casos de teste de aporte, resgate total, base zero, moeda estrangeira e lacuna, a tela distingue movimentação de rendimento e indica a cobertura prevista.
- **SC-004** — A comparação de novembro com 0,80% e o acumulado de 3,02% da US2 coincidem no gráfico e na tabela. Ambos os formatos respeitam a máscara de valores.
- **SC-005** — Uma confirmação retira a sugestão da respectiva conexão. Duas sessões com conexões independentes produzem zero sugestões, preferências ou alterações cruzadas.

## Premissas e limites

O mês civil segue America/Sao_Paulo e o histórico depende das capturas já guardadas. A série mensal é limitada a 36 meses por consulta e o acumulado parte do `from` efetivo. A referência pessoal vigente vale para toda a comparação apresentada. A consulta usa os dados já importados e funciona durante uma indisponibilidade do provedor, com indicação de cobertura. A F21 cuida da retirada de Aportes. Índices externos, recomendações de investimento e reconstrução retroativa de posições ficam fora desta entrega.
