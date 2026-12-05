# Modelo de estado de navegação

A URL da tela autenticada representa o estado compartilhável. O servidor continua sendo a autoridade sobre dados e totais.

| Campo ou estado | Domínio | Transição e validade |
| --- | --- | --- |
| Mês de referência | `YYYY-MM`, ano 0001–9999 e mês 01–12 | Ler um mês válido ou resolver o padrão conforme o contrato. Desabilitar a seta que ultrapassaria os extremos representáveis. |
| Modo da consulta | Mensal, intervalo livre, semana/ano no Dashboard ou histórico completo em Transações | A escolha ocorre por tela. Somente o mês de referência acompanha um link de menu. |
| Limites | Datas civis ISO, inclusivas | O modo mensal produz primeiro e último dia. Um intervalo explícito admite apenas início, apenas fim ou ambos. Com ambos, início ≤ fim. Os limites e erros próprios de cada consulta continuam válidos. |
| Filtros de domínio | Busca, conta, categoria, tipo e demais critérios aceitos pela tela | Preservar filtros compatíveis ao trocar de mês. Em Dashboard, conservar múltiplos valores de `accountId`. |
| Estado transitório | Rascunho de escolha, seleção, cursor, detalhe, composição | Cancelar o seletor descarta o rascunho. Mudar o recorte reinicia paginação, lote e detalhe dependentes. Parâmetros explícitos de detalhe e retorno continuam válidos ao abrir um link existente. |

**Exemplo de transição** · Novembro com busca “café” → intervalo de 20/11 a 05/12 → remoção do chip → novembro com “café”. Voltar restaura o intervalo. Seguir dali pelo menu para Orçamento abre novembro.

**Persistência e acesso** · Cada aba lê seu endereço. A escolha de mês não cria registro financeiro, preferência persistente, dado de exportação ou permissão de acesso. O titular e a visibilidade dos valores continuam determinados pelos mecanismos existentes.
