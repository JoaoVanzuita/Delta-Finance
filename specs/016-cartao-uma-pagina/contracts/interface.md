# Contrato de interface

| Entrada | Resultado |
| --- | --- |
| Contas e cartões → cartão | Uma seleção abre /cards/:accountId?month=YYYY-MM com o mês do contexto. Na ausência de mês válido na navegação, aplicar o padrão de F09. |
| /cards/:accountId?month=YYYY-MM | Cabeçalho, seletor, resumo e ação, itens e pagamentos. Consulta mensal usa o cartão e o mês da URL. Trocar mês limpa invoiceId e destaques específicos do ciclo. |
| /cards/:id/invoices | Substituir a entrada de histórico pela página do cartão e preservar o mês válido. Tabs antigas de histórico, pendências e configurações levam ao seletor, à seção correspondente ou à engrenagem. |
| /invoices/:id | Resolver o detalhe autorizado por ID, inclusive officialOnly. Redirecionar com replace ao cartão e mês de dueDate, usando invoiceId para manter a identidade. Propagar itemId, paymentId e returnTo interno permitido. Uma falha transitória permite repetir. 404 não redireciona para cartão arbitrário. |
| /cards/:id com tab legado | Traduzir resumo e faturas para a página mensal, configurações para o drawer e transações para a consulta de movimentos do cartão. Preservar mês e Voltar. |
| Mês sem fatura | Manter cabeçalho e seletor operantes. A sugestão nomeia o vencimento e só muda a URL por ação do titular. Sem histórico, exibir orientação de primeira fatura. |
| Ciclos coincidentes | Identificar por vencimento e ciclo. Trocar o ciclo grava invoiceId na URL e reseta o alvo de pagamento e os destaques antigos. |

**Compras e pagamentos.** Exibir a data original e sinal do movimento. A seção de compras sem fatura usa a contagem do overview do cartão. Ao expandir, identificar o escopo do cartão e sinalizar amostra paginada. Manter créditos não alocados e parcelas acessíveis no contexto pertinente. Valores desconhecidos e estados oficiais sem itens recebem explicação. O ID selecionado comanda o diálogo de pagamento, sua chave de idempotência e a atualização das consultas após sucesso.

**Ajustes.** Exibir o editor de ciclo se a origem não for PROVIDER ou se faltar uma das datas. A origem e ambos os dias precisam estar carregados antes de habilitar o editor. Manter o nome de exibição nos cartões elegíveis e o ajuste de limite permitido pela tela atual. Uma edição só do limite deve conservar a proveniência e os dias do ciclo. Fechar o drawer devolve o foco à engrenagem.
