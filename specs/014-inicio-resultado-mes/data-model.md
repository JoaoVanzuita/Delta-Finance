# Modelo de leitura · Resultado do mês

| Objeto de leitura | Campos e restrições | Uso |
| --- | --- | --- |
| Resumo de um recorte | `periodStart` e `periodEnd` inclusivos. `income`, `expenses` e `periodResult` são decimais BRL retornados pelo serviço. `periodResult = income − expenses`. | Formatar o veredito pelo sinal do resultado. No negativo, a frase usa a magnitude e a linha Sobrou mantém o sinal. |
| Qualidade das despesas | `coverage` assume `COMPLETE`, `PARTIAL` ou `UNKNOWN`. A origem é a qualidade de despesas do relatório. | COMPLETE permite afirmar o resultado. PARTIAL qualifica os valores disponíveis. UNKNOWN suprime o montante de Saiu e Sobrou e o veredito numérico. |
| Posição atual | `currentBalance`, `cardOutstandingBalance`, `balanceQuality`, `lastSuccessfulSyncAt` e `openInvoices`. A lista pode estar vazia. | Saldo indisponível se não houver contas elegíveis. Cada fatura usa o próprio cartão, total e vencimento. Não entra uma segunda vez no resultado. |
| Ponto mensal | Mês civil em São Paulo. `start` inclusivo, `end` exclusivo, valores do resumo mensal. `expenseCoverage` é obrigatório no modo mensal explícito e opcional na resposta legada. | Uma posição por mês válido da janela, em ordem crescente. O mês ativo vem da URL. Sem fatos e com cobertura completa, o ponto vale zero; UNKNOWN tem rótulo de indisponibilidade. |
| Despesa atribuída | `categoryId`, `categoryName`, `amount` e `transactionCount` de `DashboardCategory`. A lista de despesas inclui montantes positivos. | Usar o nome e valor atribuídos pelo serviço. “Sem categoria” e “Cartão sem detalhamento” têm identidades públicas distintas. |
| Referência de navegação | `month=YYYY-MM`. Datas explícitas e modos avançados obedecem à F09. | Uma escolha efetiva de barra atualiza a URL, preserva filtros compatíveis e reinicia os detalhes. Voltar e Avançar restauram a seleção. |

## Estados da tela

Resolver primeiro sessão, validade do período, carregamento e falha do resumo. Confirmar o onboarding pela ausência de contas e conexões. Em seguida, aplicar a qualidade das despesas antes de interpretar zeros. Para declarar o vazio, exigir cobertura completa, ausência de entradas, saídas, pendências, aportes e retiradas e confirmação de ausência de lançamentos. Com atividade e diferença zero, mostrar equilíbrio. Se a prova de vazio falhar, oferecer retentativa sem afirmar ausência.

Histórico, categorias e atualização têm estados próprios de carregamento, sucesso e falha. No mês vazio, o histórico continua navegável. Uma nova seleção fecha o detalhe anterior e só apresenta respostas correspondentes à nova chave. A máscara por titular afeta o que é desenhado e anunciado, inclusive proporções das barras e a frase sobre o sinal do resultado.

A feature trata dados de leitura existentes. A persistência continua a cargo dos recursos de origem.
