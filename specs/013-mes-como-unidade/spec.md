# F09 · Mês como unidade

**Identificador** `013-mes-como-unidade` · **Branch** `feature/simplificacao-conveniencia` · **Data** 05/12/2026 · **Estado** Rascunho para revisão

O titular escolhe um mês uma vez e acompanha esse mesmo período ao consultar seus gastos, orçamento e compromissos. A entrega corresponde ao seletor de mês global da fase 1. [Plano técnico de simplificação](<../../docs/plans/Delta Finance — Plano técnico de implementação (simplificação).md#f09--seletor-de-mês-global>)

## Histórias e cenários de aceitação

### US1 · Consultar um mês em qualquer tela mensal (P1, MVP)

Ao conferir o orçamento, quero voltar um mês com um toque ou escolher diretamente um mês de outro ano. Quero reconhecer o mesmo comando no Início e na agenda de contas fixas.

1. Ao entrar sem período, vejo o mês atual em São Paulo. Na virada do ano, voltar uma vez a partir de janeiro seleciona dezembro do ano anterior.
2. Ao abrir o seletor pelo nome do mês, escolher fevereiro de 2024 e confirmar, vejo fevereiro. O recorte inclui os dias 1 e 29. Em fevereiro de 2025 termina no dia 28.
3. No Início, o mês aparece na primeira tela. Em “Mais filtros”, consigo escolher semana, ano ou intervalo personalizado, identificar o recorte aplicado e voltar ao mês. Os demais filtros válidos são preservados.
4. No Orçamento e na agenda, a escolha atualiza os dados do período. Uma composição ou edição aberta do orçamento anterior se encerra ao trocar de mês.
5. Consigo operar setas e escolha direta pelo teclado. Ao cancelar, o mês anterior continua selecionado e o foco volta ao botão. Com leitor de tela, identifico o comando e o mês resultante.

**Teste independente** · Abrir as três telas diretamente, escolher um mês com registros e um mês vazio. Conferir o período anunciado e verificar que só aparecem informações correspondentes ao recorte, inclusive ao recarregar.

### US2 · Buscar transações no mês ou em um intervalo livre (P1)

Quero pesquisar uma despesa no mês que estou conferindo e ampliar a busca quando precisar de um intervalo diferente.

1. Ao abrir Transações em novembro e buscar “café”, a lista e os totais usam novembro. Ao avançar para dezembro, mantenho o termo e demais filtros, volto à primeira página e começo com a seleção de linhas vazia.
2. Ao aplicar de 20 de novembro a 5 de dezembro em “Mais filtros”, vejo um único chip com o intervalo no lugar do seletor. Removê-lo recupera novembro e mantém a busca. Um link antigo com apenas uma das datas conserva o limite informado.
3. Ao escolher um mês nas barras de gastos de uma busca ou categoria, retorno à visão mensal daquele mês. O total reflete o recorte e a série histórica continua terminando no mês consultado.
4. Ao selecionar “Todo o histórico” em “Mais filtros”, a busca volta a alcançar o histórico disponível e o resumo identifica a cobertura dos últimos 12 meses. Posso retornar ao mês de referência.
5. Ao selecionar todos os resultados para uma ação em lote, a prévia considera a mesma busca e o mesmo período da lista, mesmo quando há várias páginas.

**Teste independente** · Usar lançamentos de dois meses e nos limites do intervalo. Conferir lista, totais apresentados pelo serviço, seleção em lote e retorno ao mês após remover o chip.

### US3 · Levar o mês entre destinos e recuperar uma consulta (P2)

Quero sair do Início, consultar outros destinos pelo menu e compartilhar um link que abra o mês escolhido.

1. Partindo de novembro no Início, abrir Transações, Orçamento, Contas fixas, Cartões e voltar ao Início pelo menu conserva novembro em cada endereço. Em Cartões, posso seguir pelo menu com o mesmo contexto.
2. Recarregar o endereço ou abri-lo em outra aba autenticada restaura o mês. Voltar e avançar pelo histórico restaura a combinação anterior de tela, mês e filtros registrada naquela entrada.
3. Ao sair de um intervalo personalizado, a próxima tela recebe o mês de referência. Busca, conta, categoria, seleção de linhas e datas livres pertencem à tela de origem. Um link direto para transação, composição ou fatura continua abrindo o item indicado.

**Teste independente** · Percorrer os cinco destinos em desktop e no menu móvel, abrir um endereço copiado e comparar mês, conteúdo e item de menu ativo ao voltar e avançar.

## Requisitos funcionais

| ID | Comportamento verificável |
| --- | --- |
| FR-001 | Usar o mês civil de São Paulo como padrão e representar o mês escolhido no endereço pelo parâmetro `month=YYYY-MM`. Um mês ausente ou inválido admite o padrão sem impedir a consulta. |
| FR-002 | Oferecer mês anterior, mês seguinte e escolha direta de mês e ano no Início, Transações em modo mensal, Orçamento e agenda de Contas fixas. Cada consulta mensal cobre do primeiro ao último dia inclusive. |
| FR-003 | Conservar semana, ano e intervalo do Início em “Mais filtros”, com indicação do modo ativo. |
| FR-004 | Em Transações, aceitar o intervalo livre em “Mais filtros” e apresentá-lo como um único chip removível. Preservar também o acesso explícito ao histórico completo. |
| FR-005 | Honrar limites válidos de links antigos com `from` e/ou `to`, inclusive na presença de `month`. Manter os links de detalhamento e os filtros não temporais compatíveis. |
| FR-006 | Fazer lista, total, composição e ações sobre o conjunto filtrado usarem o recorte correspondente. Trocar o período invalida página e seleção anteriores. A série de Transações mantém sua janela histórica. |
| FR-007 | Levar o mês pelo menu dos cinco destinos da US3, inclusive na versão móvel. Recarregar, abrir link, voltar e avançar devem reproduzir o estado do endereço. |
| FR-008 | Dar nomes acessíveis aos controles, indicar o mês com texto, manter foco visível, operar por teclado e ter alvos de pelo menos 44 px no celular. Comunicar carregamento, ausência de dados e falha referentes ao recorte consultado. |

## Casos de borda e premissas

- Uma data explícita válida mantém o modo de intervalo mesmo quando coincide com um mês completo. Sem um mês explícito válido, um link legado com datas usa como referência para a próxima navegação o mês da data inicial, ou o da final se ela for o único limite.
- Datas invertidas, impossíveis ou fora dos limites aceitos pela tela devem apresentar erro corrigível. Uma falha de consulta não deve aparecer como gasto zero. Os totais, moedas, exclusões e o mês de reconhecimento de compras no cartão seguem as regras financeiras do serviço.
- O titular autenticado consulta os próprios dados. O mês é uma preferência de navegação no endereço. Valores e descrições são dados financeiros protegidos e continuam sujeitos à máscara, à autorização e à política de registros do produto.
- “Início” corresponde ao Dashboard e “Contas fixas” à agenda hoje acessível em Previsões. Em Cartões, esta fase transporta o mês no menu. O conteúdo da fatura por mês, a reorganização do menu e a nova tela Início pertencem às fases seguintes.
- A entrega depende das consultas de leitura já existentes e dispensa novas integrações externas.

## Entidades do ponto de vista do titular

- **Mês de referência** · Mês e ano que acompanham a navegação e servem de retorno depois de uma consulta excepcional.
- **Período consultado** · Mês de referência por padrão, ou recorte avançado escolhido em uma tela. Determina quais registros ou totais o titular está consultando.

## Critérios de sucesso

- **SC-001** · Nas quatro telas com seletor, consultar o mês anterior exige uma ação a partir da visão mensal e dispensa abrir filtros.
- **SC-002** · Nos cinco destinos, 100% das transições do percurso da US3 preservam o mês, incluindo recarga e navegação pelo histórico.
- **SC-003** · Em todos os cenários da US2, os limites observados na lista, no total do período e na prévia de lote correspondem aos escolhidos. Os links antigos mantêm seus limites e itens de destino.
- **SC-004** · A jornada de escolher, confirmar, cancelar e reabrir um mês pode ser concluída pelo teclado e conferida por leitor de tela. Em 320, 375, 768 e 1280 px, o controle cabe na tela e os rótulos permanecem legíveis nos dois temas e com valores ocultos.
