# ADR-0025 — Uma ação para não contar nos gastos

**Status:** Aceita · **Data:** 09/12/2026 · **Contexto:** F27 / ADR-0013 / ADR-0016 / ADR-0020

## Contexto

Para o titular, três caminhos levam ao mesmo efeito — marcar como transferência minha, ignorar nas análises e classificar em Transferências — e a apuração distingue nove motivos de exclusão (`PENDING_PURCHASE`, `OWN_TRANSFER`, `INVOICE_PAYMENT`, `INVESTMENT_MOVEMENT`, `IGNORED_BY_USER`, `FOREIGN_CURRENCY`, `SOURCE_REMOVED`, `UNLINKED_REFUND`, `NO_EXPENSE_EFFECT`). A compra pendente de cartão ficava fora do mês e da fatura mesmo sendo gasto já comprometido, e gerava um item em "Precisa de atenção" que não pede ação. Lançamentos removidos na origem poluíam a lista, e o lançamento manual tinha duas fontes para a direção (`type` e o sinal).

## Decisão

1. **Uma ação.** `PUT /api/v1/transactions/{id}/analysis` com `{ counts, ownTransfer? }`. `counts=false` reutiliza `excludedFromAnalysis` (F15); `ownTransfer` reutiliza a escolha manual de transferência (F13), com ou sem contraparte. `counts=true` desfaz a marca e um reconhecimento automático; a escolha do titular não tem desfazer e responde `409 TRANSFER_CHOICE_CONFIRMED` em vez de reverter em silêncio. Os caminhos antigos continuam funcionando e ficam `deprecated` até a F35.
2. **Os nove motivos continuam no backend.** `SpendingExclusion` e o item de exclusão do orçamento expõem `reasonGroup` (`NOT_SPENDING`, `PENDING`, `OTHER_CURRENCY`) para a interface mostrar um único ícone; o motivo exato fica em `reasonCode`, no detalhe. O grupo `PENDING` permanece porque pendentes de conta que não é cartão seguem fora dos totais.
3. **Compra pendente de cartão conta (R3).** `PENDING_PURCHASE` deixa de excluir débitos pendentes de conta de cartão; resumo, orçamento, Início e fatura os contam, no mês do vencimento (ADR-0016). A fatura espelha a compra pendente; `PENDING→POSTED` atualiza o mesmo registro e o mesmo item, e o `fingerprint` reconcilia a troca de id externo, de modo que não há dupla contagem. Créditos pendentes (pagamento, estorno) e pendentes de conta bancária continuam fora até a efetivação. O status `PENDING` já é exposto na transação e vira a marca discreta na interface; o item "Transações pendentes" sai de "Precisa de atenção".
4. **Lista sem ruído (R4).** `GET /transactions` sem `status` não devolve `SOURCE_REMOVED`; `status=ALL` devolve tudo.
5. **Direção no lançamento manual (R9).** `POST /transactions` aceita `direction: IN|OUT|TRANSFER`; `type` continua aceito, inclusive `REFUND` e `CHARGEBACK`; informados juntos, precisam ser coerentes.

## Alternativas consideradas

- **Reverter o par em `counts=true` também para escolha do titular.** Exigiria um desfazer de correspondência confirmada por usuário que o produto nunca teve (ADR de reconciliação); preferiu-se recusar com erro explícito.
- **Contar pendentes de qualquer conta.** Débitos pendentes de conta bancária mudam de valor e de identidade com mais frequência; ficam fora até a efetivação.
- **Remover os endpoints antigos já.** A interface atual ainda os usa; saem na F35, na mesma versão.

## Consequências

- A regra de apuração tem um ponto único (`ReportEntryAssembler.countsWhilePending`) usado por Início, Extrato, Orçamento e fatura; a invariante "três totais iguais antes e depois de `PENDING→POSTED`, com ou sem troca de id externo" é protegida por `PendingCardSpendingIT`.
- Sem migração de esquema; os dados existentes não são reescritos.
- A interface nova da chave ("Conta nos gastos") vem na F31; a leitura do estado atual da chave a partir da transação (`counts`) é decisão dela.
