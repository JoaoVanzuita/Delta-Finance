# Modelo de apresentação

| Conceito | Identidade e relações | Regra |
| --- | --- | --- |
| Destino | Rótulo, rota de entrada, ícone, ordem e rotas pertencentes. Cada rota privada válida tem um destino. | Cinco itens de rotina e uma entrada administrativa. A URL define o único destino atual. |
| Seção ou aba | Pertence a um destino e tem caminho, busca ou fragmento que permite retomar o conteúdo. | Navegar entre abas cria histórico. Canonicalizar um alias substitui apenas a entrada atual. Estado de formulário continua sob responsabilidade da página existente. |
| Recorte de qualidade | Conexões do titular e resumo de saldo da seleção corrente. A conexão tem ID, nome de exibição, estado, ação e instantes opcionais. | No recorte global usar SyncStatus.overallQuality. Em seleção parcial, cruzar os IDs das conexões das contas selecionadas com connections[].quality e summary.balanceQuality do recorte. Seleção vazia tem estado próprio. |
| Estado do selo | Mensagem, prioridade visual, conexão alvo opcional e ação disponível. | Derivar a cada leitura ou mudança de seleção pelas regras do [contrato](contracts/interface.md). O detalhe é lido para o ID escolhido ao abrir o painel. |

O modelo usa os tipos gerados em `client/src/lib/api/schema.d.ts`. É estado de apresentação em memória ou na URL. A sessão delimita as consultas. Nomes de bancos, saldos e credenciais não entram em parâmetros novos, logs nem evidências. Os valores continuam vindo dos serviços atuais.
