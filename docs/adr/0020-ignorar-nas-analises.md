# ADR-0020 — Ignorar uma transação nas análises sem alterar o fato financeiro

**Status:** Aceita · **Data:** 06/12/2026 · **Contexto:** F15 / ADR-0016 / ADR-0017

## Contexto

O titular precisava ver o resultado pessoal sem as compras que não são suas, mantendo
a fatura, o saldo e o extrato como fatos do banco. Corrigir o valor ou excluir a
transação destruiria a rastreabilidade do consumo e da dívida. Reclassificar para
uma categoria sentinela contaminaria proveniência, relatórios e regras.

## Decisão

1. **Metadado local por transação.** `transaction.excluded_from_analysis` é booleano
   em claro, `false` por padrão. A escolha é do titular e não é sobrescrita pela
   importação. O valor permanece auditável e exportável.
2. **Exclusão na montagem, não no armazenamento.** `reporting` emite
   `IGNORED_BY_USER` antes de somar entradas, ratear créditos e calcular o
   orçamento. A fatura continua com seus itens e totais; somente as linhas
   analíticas somem.
3. **Espelhos seguem a origem.** Parcelas e compras de cartão usam a data de
   análise (vencimento) e consultam a marca da transação pai. Um reembolso
   vinculado a compra marcada deixa de abater outras despesas. A verificação de
   existência de compras no ciclo continua considerando todos os fatos, para a
   fatura oficial não reaparecer como despesa substituta.
4. **Ação reversível e auditada.** A mudança individual grava o campo editado e uma
   correção cifrada com valores anterior/próximo. Repetir o estado é no-op. Um
   PATCH misto mantém as validações financeiras e só dispara eventos de espelho
   quando há mudança financeira efetiva.
5. **Lote reutiliza o mecanismo existente.** `SET_EXCLUDED` congela o conjunto,
   guarda `previous_excluded_from_analysis`, protege candidatos já no alvo
   (`ALREADY_IN_STATE`) e desfaz apenas itens ainda compatíveis. Categoria e regra
   continuam propriedades independentes.
6. **Descoberta pelo mesmo recorte.** `excludedFromAnalysis` filtra lista e resumo
   antes da paginação, combina com busca e `toConfirm`, e a contagem usa origens
   distintas. A revisão opaca da projeção muda quando a composição muda.

## Consequências

- Extrato, saldo, fatura e histórico permanecem íntegros; o resultado pessoal fica
  rastreável e reversível.
- O índice parcial `(user_id) WHERE excluded_from_analysis` atende filtro e
  contagem sem varrer o histórico.
- A projeção precisa carregar a marca junto das origens e das parcelas; a
  contagem não pode depender da página visível.
- Rollback funcional volta a considerar os critérios anteriores e conserva as
  escolhas gravadas. A migração segue o runbook de backup cifrado.
