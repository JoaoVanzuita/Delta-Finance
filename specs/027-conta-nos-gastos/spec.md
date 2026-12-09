# Especificação F27 — Regras de "conta nos gastos"

**Feature** `027-conta-nos-gastos` · **Data** 09/12/2026 · **Estado** Especificada · **Dependência** F13, F15, F17 e ADR-0013/0016/0020 · **Plano** `docs/plans/Delta Finance — Refatoração de produto e UI (plano técnico).md`, seção 027

O titular precisa de uma única pergunta para decidir o efeito de um lançamento no resultado do mês: "isto conta nos gastos?". Hoje há três caminhos que levam ao mesmo efeito (transferência minha, ignorar, categoria Transferências), nove motivos de exclusão, compras pendentes de cartão que ficam fora do mês e da fatura, lançamentos removidos na origem que poluem a lista e dois campos para a direção de um lançamento manual. Esta entrega concentra a regra no backend e no contrato; a interface nova da chave vem na F31.

## Cenários de uso e aceitação

### US1 — Uma ação para não contar nos gastos (P1, MVP)

O titular liga ou desliga "Conta nos gastos" em um lançamento. Quando o lançamento tem uma contraparte, escolhe "é entre minhas contas". **Teste independente:** chamar `PUT /transactions/{id}/analysis` nos quatro caminhos (contar, não contar, não contar como transferência sem contraparte, não contar como transferência com contraparte) e conferir resumo, orçamento e lista.

1. `{ counts: false }` marca o lançamento como fora da análise (mesmo efeito de `excludedFromAnalysis=true`).
2. `{ counts: true }` desfaz a marca e, se o lançamento era uma transferência própria registrada por esta ação, desfaz a correspondência.
3. `{ counts: false, ownTransfer: {} }` registra transferência própria sem contraparte (categoria canônica de transferência).
4. `{ counts: false, ownTransfer: { counterpartId } }` confirma a correspondência com a contraparte escolhida.
5. `ownTransfer` com `counts: true` é recusado (422). Repetir o mesmo estado é no-op e responde 200 com a transação.
6. Os endpoints antigos (`PATCH excludedFromAnalysis`, `POST /internal-matches`) continuam funcionando e ficam `deprecated` até a F35.

### US2 — Compras pendentes de cartão contam (P1)

**Teste independente:** importar uma compra de cartão `PENDING`, conferir o mês, a fatura e o orçamento; confirmá-la (`POSTED`), inclusive com troca do id externo, e conferir que o total não muda e não duplica.

1. Compra de cartão pendente soma em Início, Extrato (resumo) e Orçamento do mês do vencimento da fatura (ADR-0016), igual a uma compra efetivada.
2. A compra pendente integra o total da fatura e é identificável como pendente (`status = PENDING` já exposto) para a marca discreta.
3. Os três totais coincidem para o mesmo recorte antes e depois de `PENDING→POSTED`, e quando o provedor troca o id externo (o `fingerprint` reconcilia e o registro é o mesmo).
4. Pendentes de cartão deixam de aparecer em "Precisa de atenção" no Início.
5. Pendentes de conta bancária continuam fora dos totais (decisão desta spec; ver Decisões).

### US3 — Agrupamento público dos motivos (P2)

`SpendingExclusion` e o item de exclusão do orçamento ganham `reasonGroup` (`NOT_SPENDING`, `PENDING`, `OTHER_CURRENCY`). Os nove motivos continuam em `reasonCode`.

### US4 — Lista sem ruído e lançamento por direção (P2)

1. `GET /transactions` sem `status` não devolve lançamentos `SOURCE_REMOVED`; `status=ALL` devolve todos; `status=SOURCE_REMOVED` continua filtrando só eles.
2. `POST /transactions` aceita `direction: IN|OUT|TRANSFER` no lugar de `type`; `type` (inclusive `REFUND` e `CHARGEBACK`) continua aceito.

## Requisitos

- **FR-001** `PUT /transactions/{id}/analysis` reutiliza `excludedFromAnalysis` (F15) e `POST /internal-matches` (F13) sem duplicar regra; exige `Idempotency-Key` e sessão/CSRF como as demais mutações.
- **FR-002** Os endpoints e campos antigos permanecem funcionais e marcados `deprecated` no contrato; remoção na F35.
- **FR-003** `PENDING_PURCHASE` deixa de excluir compras e estornos pendentes de conta de cartão; resumo, orçamento, Início, detalhe e fatura os contam.
- **FR-004** Transações pendentes de contas que não são cartão seguem excluídas com `PENDING_PURCHASE`; o grupo `PENDING` permanece por isso.
- **FR-005** A soma de `/dashboard/summary`, `/transactions/summary` e `/budgets/months/{m}` coincide para o mesmo recorte antes e depois de `PENDING→POSTED`, com ou sem troca de id externo, sem dupla contagem.
- **FR-006** O item "Transações pendentes" sai de "Precisa de atenção".
- **FR-007** `SpendingExclusion.reasonGroup` e `BudgetEntry.reasonGroup` expõem o agrupamento; mapeamento fixo e testado.
- **FR-008** `status` ausente em `GET /transactions` exclui `SOURCE_REMOVED` na lista, na contagem e na busca; `ALL` inclui tudo.
- **FR-009** `POST /transactions` aceita `direction`; `type` e `direction` incoerentes são recusados (422).
- **FR-010** Nenhuma migração de esquema; nenhum dado é reescrito.

## Critérios de sucesso

- **SC-001** Teste de invariante: três totais iguais ao centavo antes/depois de `PENDING→POSTED` e após troca de id externo.
- **SC-002** Cada um dos quatro corpos de `PUT /analysis` produz o mesmo efeito que o caminho antigo equivalente.
- **SC-003** `npm run openapi:check` sem diff; gates do servidor e do cliente verdes.

## Decisões registradas (sem consulta ao titular)

| # | Decisão | Motivo |
| --- | --- | --- |
| D1 | Só compras de **conta de cartão** passam a contar quando pendentes; pendentes de conta bancária continuam fora | Q4 fala de "pendentes de cartão"; débito pendente em conta ainda pode ser reclassificado ou duplicado pelo banco ao efetivar |
| D2 | O grupo `PENDING` é mantido em `reasonGroup` | Existe para as pendentes de conta bancária; some da UI quando não houver |
| D3 | `PUT /analysis` com `counts:true` desfaz a marca e a correspondência própria registrada | Uma chave liga/desliga precisa ser reversível |
| D4 | `status=ALL` como valor novo do filtro (R4 "só no filtro Todas") | O enum não tinha valor para "todos" |
| D5 | O resumo de pendentes do Início (`pendingCount/Income/Expenses`) passa a refletir só pendentes que ainda não contam (contas que não são cartão); o cliente deixa de exibir o item em "Precisa de atenção" | R25 só admite itens que exigem ação |
| D6 | `direction` e `type` juntos devem ser coerentes; `ADJUSTMENT` só por `type` | Evita duas fontes de verdade contraditórias (R9) |
