# ADR 0024 — Simplificações de baixo risco e operações descontinuadas

**Status:** Aceita · **Data:** 2026-12-08 · **Feature:** F21 (`023-simplificacoes`)

## Contexto

Oito superfícies do produto existem para sustentar decisões manuais que o próprio
produto já sabe responder: a fatura do cartão importado era recalculada a partir
das compras locais e exigia uma conciliação auditada para mostrar o valor do
banco; o Orçamento e o Início reimplementavam a lista de Transações em drawers
com paginação própria; a aba Aportes repetia o número que Rendimento já calcula;
a conta pedia ao titular uma escolha de tratamento de saldo reservado que ele não
tem como decidir; o detalhe do lançamento expunha proveniência, prioridade e
versão de regra na primeira camada; a prévia de lote pedia revisão item por item
até em conjuntos de três lançamentos; criar uma regra exigia sair do lançamento
que motivou a decisão; e o patrimônio ainda dependia de captura manual.

A F21 remove ou recolhe essas superfícies. O risco real não é apagar código, e
sim remover algo que o titular usa e alterar um número em uso. Nenhuma das oito
áreas muda saldo, total de análise, provento ou patrimônio, com uma única
exceção declarada: o total exibido da fatura de cartão importado passa a vir do
banco.

## Decisão

1. **Total da fatura importada.** `Invoice.total` passa a ser exatamente o total
   informado pelo banco quando a fatura vem do provedor e é comparável;
   `Invoice.totalSource` (`PROVIDER_BILL` ou `LOCAL_ITEMS`) declara a origem.
   Fatura manual e fatura cuja informação do banco ainda não chegou continuam
   com `LOCAL_ITEMS`. O valor é derivado na leitura: nada novo é persistido e o
   total local continua gravado como está.
2. **Divergência derivada.** A diferença entre o banco e as compras conhecidas é
   lida de `ProviderBillView.totalDifference`, calculada em memória depois de
   decifrar. Não há coluna de divergência, não há campo novo em claro e a
   interface não recalcula o valor. Diferença zero não gera aviso.
3. **Ações restritas.** Item e pagamento manual passam a exigir `totalSource`
   `LOCAL_ITEMS`; em `PROVIDER_BILL` respondem `409 INVOICE_MANAGED_BY_PROVIDER`.
   Correção de categoria, nota e vínculo de estorno continuam aceitos nos dois
   casos. A conciliação entre total local e banco perde o último consumidor e
   fica obsoleta.
4. **Um só caminho para os lançamentos.** `client/src/lib/transaction-links.ts`
   traduz `{ categoria, tag, conta, mês }` nos parâmetros que `GET /transactions`
   já aceita. Orçamento e Início usam esse link e os três drawers de composição
   deixam de existir, preservando `month` como unidade de navegação.
5. **Efeito de reserva preservado no patrimônio.**
   `WealthService.addReservedBalances` continua somando a reserva como ativo
   separado quando o tratamento resolvido é `SEPARATE_ASSET`. O seletor e a série
   mensal deixam de existir, mas a consolidação em regra única fica para a
   limpeza técnica, com aviso e migração próprios. Fixar o tratamento agora
   reduziria o patrimônio exibido dessas contas.
6. **Operações obsoletas mantidas até a F18.** `POST /invoices/{id}/reconcile-provider`,
   `PUT /accounts/{id}/reserved-balance-treatment`,
   `GET /budgets/months/{month}/entries` e `GET /investments/contributions`
   recebem `deprecated: true`, com a substituição descrita, e continuam
   respondendo como hoje. A remoção física acompanha as colunas que perdem uso.
7. **Nenhuma migração.** Nenhuma tabela, coluna ou índice é criado ou removido.
   A última migração aplicada continua sendo `V039__goals_single_source.sql`.
   Série de reserva, snapshots patrimoniais e itens manuais em fatura importada
   permanecem consultáveis, exportáveis e sujeitos à exclusão de conta e à
   rotação de chaves.
8. **Publicação em commits isolados.** Cada área é um commit próprio, na ordem de
   risco crescente: detalhe técnico, drawers redundantes, aba Aportes, saldo
   reservado, regras e lote, fatura importada e patrimônio. Reverter uma área não
   exige reverter as outras.

## Alternativas consideradas

- **Somar um segundo campo de total oficial ao lado do local:** manteria dois
  números concorrentes na mesma tela, que é exatamente a decisão manual que a
  história remove.
- **Recalcular o total do banco a partir dos itens importados:** perderia o valor
  efetivamente cobrado quando houver encargo não detalhado.
- **Persistir a divergência:** duplicaria a fonte da verdade e exigiria tratamento
  na rotação de chaves, sem ganho de leitura.
- **Fixar o tratamento de reserva em incluído no saldo nesta entrega:** mudaria o
  patrimônio das contas hoje em `SEPARATE_ASSET`, violando a invariante de que
  nenhum total muda sem decisão explícita.
- **Remover as quatro rotas obsoletas agora:** produziria 404 em cliente anterior
  e quebraria a atualização fora de sincronia entre cliente e servidor.
- **Manter os drawers como caminho alternativo:** conservaria a divergência de
  total entre telas, que é o defeito que a F21 corrige.

## Consequências

- A fatura de cartão importado deixa de aceitar ajuste manual. Divergência passa
  a ser informativa e não altera transação efetivada nem projeção de gastos.
- O titular não escolhe mais o tratamento do saldo reservado; o número atual do
  patrimônio é preservado até a limpeza técnica, que exigirá aviso e migração.
- Toda leitura e ação tocada continua escopada pela sessão: recurso de outro
  titular responde 404 indistinguível, inclusive nas operações obsoletas.
- `npm run openapi:check` continua sendo o gate de contrato e `deprecated: true`
  passa a ser a única marcação de intenção de remoção; o contrato canônico deixa
  de ter zero ocorrências de `deprecated`.
- A comparação antes e depois por área fica registrada em
  `specs/023-simplificacoes/evidence/`, com os três recortes fixos da linha de
  base repetidos ao fim de cada área.
