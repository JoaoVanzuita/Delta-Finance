# Contrato de interface e consultas · F10

Este recorte guia a futura alteração aditiva no [OpenAPI canônico](../../001-finance/contracts/openapi.yaml). A rota de interface permanece `/dashboard`, com rótulo “Início”.

## Consultas

| Finalidade | Contrato |
| --- | --- |
| Veredito | `GET /dashboard/summary?period=MONTH&from=2026-11-01&to=2026-11-30`, com filtros ativos. Consumir Entrou de `income`, Saiu de `expenses` e Sobrou de `periodResult`. Em modo avançado, seguir os limites efetivos retornados. |
| Histórico proposto | `GET /dashboard/timeseries?period=MONTH&bucket=MONTH&from=2026-06-01&to=2026-11-30`, com os mesmos filtros não temporais. `bucket` é opcional e aceita o valor `MONTH`. Neste modo, exigir `period=MONTH` e datas explícitas de meses civis completos, dentro do limite existente da consulta. Combinações inválidas seguem a validação de campos (422). A tela pede M−5 a M, truncando na primeira competência civil suportada. |
| Resposta mensal | Preservar o array `DashboardBucket` e os campos `label, start, end, income, expenses, result`. Acrescentar `expenseCoverage` (`COMPLETE, PARTIAL, UNKNOWN`) a cada ponto desse modo. Datas de entrada são inclusivas, `end` na resposta é exclusivo. Exemplo de novembro equilibrado com atividade: `{"label":"11/2026","start":"2026-11-01","end":"2026-12-01","income":"900.00","expenses":"900.00","result":"0.00","expenseCoverage":"COMPLETE"}`. A identidade da barra vem de `start`. |
| Série legada | Ao omitir `bucket`, manter o contrato de granularidade e cálculo já consumido por “Ver análise”. Em todas as chamadas, usar os mesmos controles de autenticação, isolamento e limites do reporting. |
| Gastos por categoria | `GET /dashboard/categories` com os filtros do resumo e `direction=EXPENSE`. O primeiro bloco de categorias carrega mesmo com a análise fechada. A consulta de receitas e a série legada só são necessárias quando solicitadas. |
| Conferência | `GET /transactions/summary` continua retornando o total F08. Aceitar o grupo virtual de fatura oficial como categoria de destino. Uma fatura sem itens pode gerar despesa positiva com lista de transações individuais vazia. Manter textos de cobertura parcial, erro e limite de consulta da F08. |

Para cada mês da série explícita, `income`, `expenses`, `result` e a cobertura devem coincidir com o resumo isolado do mês sob os mesmos filtros e a mesma versão dos dados. Agrupar pela data de análise da F19 e aplicar a alocação dentro de cada mês, inclusive com categoria filtrada. Distinguir a chave desse histórico da chave da análise legada.

## Ações e destinos

| Ação/contexto | Destino ou efeito |
| --- | --- |
| Escolher a barra de novembro | Selecionar `month=2026-11` pelo controle da F09. Não criar nova entrada no histórico ao escolher o mês já ativo. |
| Categoria cadastrada | `/transactions?month=2026-11&categoryId=<id>`. Comparar o indicador de **despesas** do destino. |
| Sem categoria | `/transactions?month=2026-11&uncategorized=true`. Omitir `categoryId`. |
| Cartão sem detalhamento | `/transactions?month=2026-11&categoryId=00000000-0000-0000-0000-00000000ca7d`. Mostrar o nome público do grupo e a explicação de fatura sem compras individuais. |
| Ver transações do mês | `/transactions?month=2026-11`, acrescentando os filtros compartilhados ativos. Em modo avançado, usar “Ver transações do período” e enviar `from` e `to` efetivos, conforme F09. |
| Filtros do detalhe | Preservar uma conta, origem, tipo e faixa de valor quando presentes. A categoria clicada é a de destino. Com várias contas, abrir a composição local na revisão exibida. O atalho de lista mais amplo deve dizer “Ver transações de todas as contas” e levar os demais filtros aplicáveis. |
| Ver análise | Abrir modal amplo com evolução e distribuições de receitas e despesas. Reutilizar os detalhes da análise com o recorte e a revisão aplicáveis, permitir Escape e restaurar o foco, inclusive ao fechar detalhe aninhado. |

## Qualidade e privacidade

Selo local único com estado legível. Priorizar ação necessária, atraso conhecido e informação de atualização confiável. Em fonte exclusivamente manual, identificar origem manual. Em estado desconhecido ou falha, informar indisponibilidade. O selo pode abrir os detalhes ou a ação de conexão existente. As pendências de correspondência continuam globais e identificadas como tais.

Com a máscara ativa, usar valores ocultos, veredito neutro e representação sem escala monetária identificável. Aplicar o mesmo cuidado a títulos, texto alternativo, atributos acessíveis, tooltips, gráficos do modal e anúncios dinâmicos. Os meses e os comandos continuam operáveis.
