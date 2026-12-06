# F10 · Início com o resultado do mês

**Identificador** `014-inicio-resultado-mes` · **Data** 05/12/2026 · **Estado** Rascunho para revisão

Ao abrir o Início, o titular quer saber quanto entrou, quanto saiu e quanto sobrou no mês que escolheu. Depois pode comparar meses ou conferir as despesas que explicam o resultado. [Plano técnico de simplificação, F10](<../../docs/plans/Delta Finance — Plano técnico de implementação (simplificação).md#f10--tela-início-com-entrou-saiu-e-sobrou>)

## Histórias e cenários de aceitação

### US1 · Saber como fechou o mês (P1, MVP)

1. Dado novembro com R$ 3.000,00 de entradas e R$ 2.593,00 de saídas, ao abrir o Início leio “Em novembro sobraram R$ 407,00”. Vejo Entrou, Saiu e Sobrou nesse primeiro bloco. Reconheço o ano no seletor.
2. Com R$ 640,00 a mais de saídas do que de entradas, leio “Em novembro você gastou R$ 640,00 a mais do que recebeu”. Se ambos somarem R$ 900,00, leio “Em novembro entrou o mesmo que saiu” e vejo R$ 0,00 em Sobrou.
3. Com contas e um mês completo sem movimentações, vejo “Sem movimentações neste mês” e posso escolher outro mês. Ao começar sem contas nem conexões, encontro a orientação de cadastro existente. Uma falha de leitura permite tentar novamente.
4. Com dados parciais, vejo o resultado disponível identificado como parcial. Com despesas desconhecidas, vejo as entradas conhecidas e uma explicação para Saiu e Sobrou indisponíveis. Um atraso na atualização continua identificável.
5. Encontro o saldo atual em contas, a dívida atual dos cartões e, quando houver, a fatura aberta com vencimento. Ao voltar a um mês antigo, os valores atuais continuam identificados como atuais. Ocultar valores protege também a frase, os gráficos e a leitura em voz alta.

**Teste independente** · Abrir o Início com cada um desses cenários e identificar o resultado sem tocar em nenhum controle. Acionar a máscara e repetir com leitor de tela.

### US2 · Comparar seis meses e abrir um deles (P2)

1. Em março de 2026, vejo outubro de 2025 a março de 2026 em ordem cronológica, com o mês selecionado indicado. Consigo identificar sobra, déficit e equilíbrio sem depender de cor.
2. Ao escolher dezembro, o resultado, os gastos por categoria e o seletor passam para dezembro. O histórico termina em dezembro. Voltar no navegador restaura março. A operação funciona com toque e teclado.
3. Ao abrir um mês sem movimentações, ainda posso consultar os meses anteriores pelo histórico. Uma barra com dados insuficientes indica a indisponibilidade. Uma falha do histórico permite repetir a consulta sem perder o resultado já carregado.

**Teste independente** · Usar um período que atravessa a virada do ano e contém um estorno. Abrir cada mês pelo histórico e comparar o valor com o primeiro bloco.

### US3 · Entender o que saiu e conferir os lançamentos (P2)

1. Vejo os gastos por categoria em ordem decrescente, com nome, valor e barra horizontal. Tocando em Alimentação, abro Transações no mesmo mês e categoria. O total de despesas corresponde ao valor que vi no Início.
2. “Sem categoria” abre o recorte sem classificação. “Cartão sem detalhamento” permite conferir o total da fatura do banco, inclusive quando não existem compras individuais para listar. “Ver transações do mês” abre o mês inteiro quando nenhum outro filtro está ativo.
3. Vejo as pendências acionáveis abaixo das categorias. “Ver análise” abre a evolução e as distribuições de despesas e receitas. Ao fechar a análise, volto ao controle que a abriu e ao mesmo recorte.
4. Se um link salvo aplicar uma semana ou intervalo, leio o período efetivo e abro suas transações. Se a combinação de contas não puder ser reproduzida na lista, tenho acesso ao detalhe das categorias do próprio recorte e identifico o alcance de qualquer atalho mais amplo antes de abri-lo.

**Teste independente** · Partir de uma categoria com compra de cartão em novembro e vencimento em dezembro. Abrir Transações em dezembro, comparar o total, retornar e abrir a análise pelo teclado.

### Casos de borda

- Pendência, aporte ou transferência com resultado realizado zero não justificam a frase “Sem movimentações”. A indisponibilidade de um bloco auxiliar também não prova ausência de atividade.
- Um estorno que excede os gastos de um mês não muda o resultado exibido na barra de outro mês. Uma compra de cartão e a liquidação da fatura contam uma única vez no realizado.
- Respostas atrasadas após a troca de mês, datas inválidas, sessão expirada e ausência de fonte atualizável precisam de estados próprios. A decisão de esconder valores acompanha o titular.
- Em empate, ordenar as categorias por nome. Se não houver gastos com cobertura conhecida, explicar o vazio. Se só houver entradas, mostrar o superávit.

## Requisitos funcionais

| ID | Requisito |
| --- | --- |
| FR-001 | Manter os endereços salvos do Dashboard e apresentar o destino e o título como “Início”. Preservar seletor de mês, filtros avançados, Voltar e Avançar. |
| FR-002 | Exibir primeiro o veredito em português e Entrou, Saiu e Sobrou do mesmo recorte em reais. Distinguir sobra, déficit, equilíbrio com atividade e mês vazio. Em semana, ano ou intervalo, nomear o período efetivo. |
| FR-003 | Distinguir carregamento, falha, ausência de contas, ausência de atividade, dados parciais e despesas desconhecidas. Oferecer retentativa no bloco que falhou. |
| FR-004 | Apresentar saldo e dívida atuais em linha secundária, faturas abertas e um selo compacto de atualização. Usar estado e referência disponíveis para o recorte e indicar quando a atualização for desconhecida ou depender de reconexão. |
| FR-005 | Exibir o resultado de cada um dos seis meses civis que terminam no mês selecionado, sob os mesmos filtros aplicáveis. Cada barra abre o mês correspondente em uma ação, inclusive pelo teclado. |
| FR-006 | Listar gastos por categoria do recorte por valor decrescente, com representação horizontal e acesso ao detalhe. Reconciliar ao centavo o gasto exibido com a despesa de Transações para recortes equivalentes e completos. |
| FR-007 | Oferecer o atalho para Transações, manter as pendências abaixo da lista e concentrar evolução e distribuições em “Ver análise”. Retirar da tela inicial as abas de análise, o donut e a lista de últimas movimentações. |
| FR-008 | Aplicar a máscara a todos os montantes e representações que os revelem, incluindo nomes acessíveis, avisos dinâmicos, títulos e detalhes. Oferecer foco visível, leitura textual das barras e operação por teclado. |
| FR-009 | Preservar as regras de realizado, compras no vencimento, estornos, transferências próprias, moeda e isolamento por titular. Distinguir a pendência global de confirmação das pendências referentes ao mês. |

### Entidades principais

- **Resultado do recorte** · Entradas realizadas, despesas realizadas, diferença e informação sobre a confiabilidade dos dados.
- **Mês do histórico** · Mês e ano, resultado correspondente, disponibilidade e indicação de seleção.
- **Gasto por categoria** · Nome, despesa atribuída e destino de conferência para o mesmo recorte.
- **Posição atual** · Saldo em contas, dívida e faturas abertas, com sua própria referência de atualização.

## Critérios de sucesso

| ID | Verificação pelo titular |
| --- | --- |
| SC-001 | A partir do Início carregado, identificar o resultado positivo, negativo, equilibrado ou vazio com zero ações. O veredito é a primeira informação financeira inclusive a 320 px. |
| SC-002 | Em uma janela de seis meses, abrir qualquer barra em uma ação e obter o mesmo resultado até o centavo para cada mês comparável. Voltar restaura a seleção anterior. |
| SC-003 | Alcançar a categoria em Transações em uma ação e conferir a mesma despesa em todos os casos completos do roteiro, incluindo mês de vencimento, categoria ausente e fatura sem itens. |
| SC-004 | Completar a leitura, a troca de mês e a análise com teclado. Com a máscara ativa, nenhum valor real aparece na tela nem é anunciado. Validar temas claro e escuro em 320, 375, 390, 768 e 1280 px, sem violações automatizadas de acessibilidade. |

## Premissas e limites

- A F09 fornece o mês civil de São Paulo e o contrato dos intervalos avançados. A F19 define o mês das compras de cartão. A F08 fornece o total que o titular confere em Transações. [F09](../013-mes-como-unidade/spec.md) · [F19](../011-cartao-data-fatura/spec.md) · [F08](../012-totais-transacoes/spec.md)
- O histórico de seis meses aparece no modo mensal. Em períodos avançados o usuário conserva a análise do período e pode retornar ao modo mensal pelo seletor.
- O selo desta entrega pertence ao Início. A unificação do selo e do menu cabe à F11. O aviso opcional de que transferências podem inflar o mês fica fora desta entrega, pois a contagem disponível cobre toda a conta do titular.
