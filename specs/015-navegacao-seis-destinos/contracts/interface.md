# Contrato de navegação e atualização

O ponto de entrada autenticado continua em /dashboard. A tabela cobre as rotas privadas do roteador atual. A busca existente acompanha o caminho compatível, inclusive month, tab e parâmetros de retorno do fluxo de instituições.

| Entrada | Destino ativo | Conteúdo ao abrir diretamente ou recarregar |
| --- | --- | --- |
| /dashboard | Início | Resultado do mês |
| /transactions, /transactions/new | Transações | Lista com filtros ou criação manual |
| /reconciliation | Transações | Confirmar transferências na tela atual, também acessível por atenção no Início |
| /accounts, /accounts/new, /accounts/:id, /accounts/:id/edit | Contas e cartões | Listas, criação, detalhe ou edição, conforme o caminho |
| /cards | Contas e cartões | Redirecionar com replace para /accounts#cartoes. Com busca, por exemplo /accounts?month=2026-11#cartoes. Rolar e focar a seção inclusive após carregamento. |
| /cards/:accountId, /cards/:accountId/invoices, /invoices/:id | Contas e cartões | Detalhe do cartão, lista de faturas ou detalhe da fatura |
| /budgets, /recurring, /goals | Planejamento | Respectivamente Orçamento, Contas fixas e Metas |
| /investments, /investments?tab=positions, /investments?tab=income, /investments?tab=contributions | Investimentos | Resumo, Posições, Proventos ou Aportes |
| /wealth | Investimentos | Patrimônio |
| /settings | Configurações | Índice ancorado com as cinco seções |
| /settings/integration, /settings/integration/connect | Configurações | Instituições ou etapa de conexão com contexto de retorno |
| /categories, /categories/rules | Configurações | Categorias e regras, na vista correspondente |
| /settings/preferences, /settings/privacy, /account | Configurações | Preferências, Privacidade ou Conta |

A lateral e a barra inferior expõem cinco links. O avatar abre o menu com Configurações. Em uma subrota administrativa, o avatar identifica o contexto atual. A navegação mensal segue a semântica de F09. Links entre destinos levam o mês aplicável, enquanto filtros específicos continuam pertencendo à respectiva tela. Rotas públicas, proteção da sessão e página de endereço desconhecido seguem o comportamento do roteador.

## Seleção do selo

Avaliar apenas o recorte exibido. Exibir carregamento ou indisponibilidade com repetição quando faltar a leitura necessária. Dados manuais e seleção vazia têm mensagens próprias. Com leitura disponível, aplicar a primeira condição pertinente.

| Condição | Mensagem e interação |
| --- | --- |
| Ação exigida | Vermelho, “Reconectar {instituição}” para consentimento ou credenciais. Abrir o painel da conexão com acesso à ação existente em Instituições. Outras ações usam o motivo correspondente. |
| Ao menos uma conexão com idade superior a 36 h | Amarelo, “{instituição} sem dados há N dias”, com singular quando aplicável. Abrir o painel da conexão mais atrasada. |
| Parcial, pendente, erro ou data desconhecida | Nomear a condição e oferecer o detalhe disponível. Um agregado sem ID leva a Instituições, sem atribuir o problema a um banco arbitrário. |
| Todas completas, com data válida e idade até 36 h | Cinza, “Atualizado hoje” ou “Atualizado ontem”, pela data mais antiga do conjunto. Fora desses dias civis, usar a data. Ao acionar, abrir o detalhe da conexão usada. |

Idade é a diferença exata entre instantes. Para a origem, usar providerLastUpdatedAt (sincronização informada pelo provedor). Datas futuras, inválidas ou ausentes não comprovam atualização. A última tentativa e o sucesso de importação local são informações distintas no detalhe. Desempatar conexões da mesma prioridade e idade por ID estável. Fechar o painel devolve foco ao selo. As leituras consomem contratos existentes em [OpenAPI](../../001-finance/contracts/openapi.yaml).
