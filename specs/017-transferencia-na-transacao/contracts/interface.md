# Contrato de interface — F13

| Ponto da jornada | Comportamento de aceitação |
| --- | --- |
| Transações | Chip “A confirmar (N)” visível quando N > 0, com estado selecionado anunciado. Alterá-lo preserva mês, busca, conta e demais filtros e reinicia o cursor. O total filtrado vem da F08. Lista vazia por resolução informa que está em dia e permite retirar o filtro. |
| Início e favoritos | Card em Início somente para N > 0, com link a Transações no mesmo período. Se houver uma conta selecionada, levar essa conta. Para seleção múltipla, o card identifica “Todas as contas” e conta o conjunto integral do período que o destino consegue abrir. `/reconciliation` usa redirect com substituição para `/transactions?toConfirm=true`. Para favorito antigo sem período explícito, a revisão abre todo o histórico para recuperar casos antigos. Uma entrada proveniente do Início leva mês/intervalo explícito. |
| Detalhe de uma transação | Exibir “Entre suas contas” ou “Pagamento de fatura” e origem da decisão. Para AUTO, “Não é” desfaz e confirma a atualização. “É transferência minha” oferece os lançamentos elegíveis e uma escolha explícita para conta não conectada. Não interpretar falha ao carregar candidatos como escolha unilateral. |
| Dúvidas | Apresentar conta/cartão, data, moeda e valor de cada opção. Permitir escolher ou rejeitar. Um vínculo com fatura mostra o ciclo correspondente. Em caso de conflito, manter o drawer aberto, atualizar as opções e explicar que a seleção mudou. A pontuação interna e os critérios de classificação ficam fora do painel. |
| Agenda | Mostrar “Paga · associada automaticamente” na despesa, linguagem equivalente de recebimento na receita e “Desfazer”. Manter revisão manual para valor variável ou ambiguidade em drawer que reutiliza as decisões F07. Preservar pesquisa manual em casos sem candidato sugerido. |
| Operação | Exibir carregamento, falha com nova tentativa, sessão expirada, lista vazia e importação em andamento. Respeitar máscara de valores em linhas, opções e feedback. Devolver foco ao acionador ou à lista quando a linha desaparecer. Alvos de toque de pelo menos 44 px, navegação por teclado, nome e estado acessíveis, temas claro e escuro. |

A remoção do componente legado em disco pertence à F18. Atalhos de atenção devem abrir uma revisão utilizável também em URLs diretas e depois de atualizar o navegador.
