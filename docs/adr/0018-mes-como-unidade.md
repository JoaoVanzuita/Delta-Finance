# ADR 0018 · Mês civil no endereço

## Contexto

Dashboard, Transações, Orçamento e Previsões precisam abrir o mesmo mês ao navegar
e reproduzir a consulta ao recarregar ou voltar no histórico.

## Decisão

O parâmetro `month=YYYY-MM` guarda o mês de referência da aba. Dashboard e
Transações aceitam os limites explícitos de links existentes, inclusive um
limite isolado. Na ausência de um mês válido, usam o mês da primeira data
válida do intervalo ou o mês civil atual em São Paulo. Orçamento e Previsões
usam diretamente o mês válido ou o padrão.

As telas mensais convertem a referência em limites inclusivos ou na chave
mensal que a API já recebe. Datas livres prevalecem sobre os modos avançados
isolados. O Dashboard mantém semana e ano e Transações mantém o histórico
completo, com resumo limitado aos últimos 12 meses nesse modo.

Trocar o mês ou aplicar um recorte registra uma entrada no histórico. Digitar
na busca atualiza a entrada após 300 ms. Os cinco links mensais levam somente
a referência. Cartões conserva a referência para a próxima navegação.

## Alternativas e consequências

Um contexto global ou preferência persistida faria abas e links dependerem de
estado externo ao endereço. O parâmetro torna a consulta reproduzível e permite
mês independente por aba. A URL guarda os filtros de cada tela. Os limites
derivados participam das consultas e de suas chaves de cache. O backend continua
calculando totais, cobertura, contribuições e classificação.
