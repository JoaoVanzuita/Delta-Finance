# Contrato de navegação e consultas · F09

## Resolução do período

Aplicar as linhas em ordem na tela que suporta o parâmetro. A referência é o `month` válido da URL, depois o mês de `from` ou `to` válido nos links legados de intervalo, por fim o mês civil atual em `America/Sao_Paulo`. Esta derivação de datas vale em Dashboard e Transações. Um mês inválido isolado pode ser normalizado com `replace`. O carregamento de um endereço não cria entradas adicionais no histórico.

| Endereço de exemplo | Estado visível | Parâmetros temporais das consultas existentes |
| --- | --- | --- |
| `/transactions?month=2026-11&from=2026-11-20&to=2026-12-05&q=café` | Chip com as duas datas. Removê-lo recupera novembro. | Encaminhar os dois limites e a busca. |
| `/transactions?to=2026-10-05` | Chip “Até 05/10/2026”. A referência é outubro. | Encaminhar somente `to`. Com apenas `from`, aplicar a regra simétrica. |
| `/dashboard?period=YEAR&from=2026-03-10` | Intervalo avançado, com período legado anual. | Encaminhar `period=YEAR` e apenas `from`. A resolução do limite ausente pertence ao serviço. |
| `/dashboard?month=2026-11&period=WEEK` | Semana ativa. Novembro permanece disponível para retorno ao modo mensal. | Enviar `period=WEEK` sem datas como hoje. `YEAR` segue a mesma regra. |
| `/transactions?month=2026-11&range=all` | “Todo o histórico”, removível. | Omitir datas em lista, lote e resumo. O resumo informa sua cobertura de 12 meses. `range` é exclusivo da URL da tela. |
| `/dashboard?month=2024-02` | Fevereiro de 2024 | Enviar `period=MONTH`, `from=2024-02-01` e `to=2024-02-29`. |
| `/transactions?month=2024-02&categoryId=…` | Fevereiro de 2024 e categoria selecionada | Enviar os dois limites de fevereiro e a categoria na lista, no total e no lote por filtro. |
| `/budgets?month=2024-02` e `/recurring?month=2024-02` | Orçamento e agenda em fevereiro | Orçamento consome a chave de mês já existente. Agenda e resumo de recorrência recebem os limites inclusivos. |
| `/cards?month=2024-02` | Lista de cartões atual, com fevereiro disponível nos links do menu | Manter as chamadas atuais da lista de cartões. |

Sem parâmetros, Dashboard e Transações entram em modo mensal. `period=MONTH` isolado também abre esse modo. Datas explícitas prevalecem inclusive sobre `range=all`. Datas inválidas geram erro acionável antes de aplicar o recorte, sem substituição silenciosa por outro período. A série de 12 meses e os detalhes por identificador seguem seus próprios contratos.

## Escrita, histórico e escopo

- Concluir uma escolha de mês escreve `month` e remove `from`, `to` e o modo avançado temporal. Confirmar o mês já ativo ou cancelar não acrescenta uma entrada. Trocas efetivas e aplicação/remoção de intervalo usam `push`. Debounce de busca e correção de formato usam `replace`.
- Aplicar intervalo preserva a referência em `month`. Remover o chip remove os limites juntos. Ao receber um link legado, resolver a referência antes de remover o limite que lhe deu origem.
- Mudança efetiva de recorte reinicia `page`, cursores e seleção em Transações. No Orçamento, fecha o editor e remove `drawer`, `scope`, `categoryId`, `focusLineId` e `pages` da composição anterior. Ao retornar pelo histórico, reidratar os parâmetros presentes na entrada.
- Formar links de menu para `/dashboard`, `/transactions`, `/budgets`, `/recurring` e `/cards` com o mês resolvido. O menu transporta somente `month`. Os demais destinos conservam os seus links atuais. O item ativo continua determinado pelo caminho, inclusive no contexto de faturas.
- Em links específicos de conteúdo, preservar parâmetros como `transactionId`, `returnTo`, `itemId` e `paymentId`. Em modo mensal o atalho do Dashboard para a lista leva `month` e os filtros aplicáveis. Em modo avançado o atalho leva o recorte efetivo.
- Chaves de cache e argumentos das chamadas usam o mesmo recorte efetivo. Um retorno tardio de outro mês não pode substituir a visão atual. Os parâmetros de interface `range` e `month` não passam a integrar o contrato HTTP de Transações ou do Dashboard.
