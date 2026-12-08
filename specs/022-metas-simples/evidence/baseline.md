# Linha de base — Metas antes da F20

Coleta em 2026-12-07, antes da implementação, por inspeção do código em
`feature/simplificacao-conveniencia` (F11) e do comportamento observável da tela.

## Criação de uma meta

1. Planejamento → Metas → **Nova meta**.
2. Preencher nome, tipo (`EMERGENCY_FUND`, `TRAVEL`, `PLANNED_PURCHASE` ou
   `NET_WORTH`), valor-alvo, data opcional e regra de progresso
   (`ALLOCATIONS` ou `NET_WORTH`).
3. Na regra por alocações, adicionar uma ou mais alocações, escolhendo origem
   (`MANUAL`, `ACCOUNT`, `INVESTMENT`, `MANUAL_ASSET`), modo
   (`FIXED_AMOUNT`/`PERCENTAGE`) e valor ou percentual.
4. Descrição e observações ficavam em seções opcionais.
5. Enviar `POST /api/v1/goals` com tipo, regra e lista de alocações.

## Leitura do guardado

- `GoalProgressService` somava as contribuições planejadas das alocações.
- Percentuais usavam `floor(alvo × percentual)` e o resíduo ficava na última
  alocação percentual.
- A capacidade de cada fonte era descontada pelas metas mais antigas do mesmo
  titular; uma mesma conta podia ser repartida entre metas até o saldo.
- Fontes manuais não tinham saldo e não participavam da checagem de capacidade.
- Metas de patrimônio líquido usavam a visão patrimonial atual e ignoravam
  alocações.

## Histórico

- `GET /api/v1/goals/{id}/progress?cursor&limit` devolvia uma página do histórico
  diário, mais recente primeiro, com até 100 itens (50 por padrão).
- O próprio `GET` da meta gravava ou atualizava `goal_progress_snapshot` para o dia
  corrente. Dias sem consulta não geravam ponto.
- Metas pausadas/arquivadas liam o último snapshot diário para congelar o valor.

## Conceitos visíveis

- Tipo de objetivo e regra de progresso.
- Lista de alocações, modo (valor fixo/percentual), contribuição e aviso de
  capacidade excedida.
- Saldo não alocado e excesso sobre o alvo.
- Histórico diário paginado.
- Status `ACTIVE`, `ACHIEVED`, `PAUSED`, `ARCHIVED`, `OVERDUE` e `CHANGED`.

## Consumidores identificados

- `GoalForm` consultava contas, holdings e ativos manuais de Patrimônio.
- `GoalsPage` usava tipo, regra, alocações, saldo não alocado e excesso.
- `GoalDetailDrawer` paginava o diário e exibia alocações e capacidade.
- Exportação pessoal, exclusão de conta e rotação de chave já cobriam
  `financial_goal`, `goal_allocation` e `goal_progress_snapshot`.

## Limitações da linha de base

- Não havia medição de contagem de consultas por número de metas; o histórico era
  carregado sob demanda.
- A captura de tela e os passos acima refletem o código e os testes existentes,
  não uma sessão manual com dados reais.
