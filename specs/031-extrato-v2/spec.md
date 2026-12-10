# Especificação F31 — Extrato v2

**Feature** `031-extrato-v2` · **Data** 09/12/2026 · **Estado** Implementada · **Dependência** F25 (design system v2), F26 (shell), F27 (conta nos gastos), F28 (categorias), F30 (fatura = Bill) · **Plano** `docs/plans/Delta Finance — Refatoração de produto e UI (plano técnico).md`, seção 031 (R11, Q2, Q3, Q4)

O Extrato passa a ser uma lista de dias, não uma tela de filtros: um cabeçalho de mês, três totais fixos, a lista e, quando preciso, um painel de detalhe. O "+" vira um teclado numérico.

## Cenários de uso e aceitação

### US1 — Lista por dia com totais fixos (P1, MVP)

1. `MonthHeader` e, logo abaixo, barra fixa "↓ entradas · ↑ saídas · = resultado" (mesmo `GET /transactions/summary` da lista).
2. `ListSection` por dia ("Hoje", "Ontem", "seg, 14 out") com o saldo do dia; `ListRow` com descrição em até 2 linhas, conta no subtítulo, categoria como ícone. Pendente leva a marca discreta "Pendente" (Q4); lançamento fora dos gastos aparece esmaecido.
3. Busca é um ícone que expande; filtros (conta, categoria, tag, "A confirmar", "Não contam") ficam numa `Sheet`; só filtros ativos viram chip.

### US2 — Compras do cartão agrupadas por fatura (P1, Q3)

Compras de cartão (`invoiceDueDate` presente) de cada cartão e vencimento viram uma linha "Fatura <cartão> · vence dd/mm · N compras" no dia do vencimento, com o valor total, expansível para as compras.

### US3 — Detalhe, "Conta nos gastos" e seleção (P1)

1. Detalhe em `Sheet` (painel lateral no desktop): valor herói, categoria (toque troca e oferece regra), conta, data, notas, tags, chave "Conta nos gastos" via `PUT /transactions/{id}/analysis` (com "É entre minhas contas" quando há contraparte ou o tipo é transferência), "Detalhes técnicos" recolhido.
2. Seleção por toque longo (celular) ou "Selecionar" (desktop); sem checkbox permanente. Ações em lote existentes.

### US4 — "+" com teclado numérico (P1)

`QuickEntry` abre com `NumericKeypad`; Saída/Entrada/Transferência em `SegmentedControl` (envia `direction`); categoria em grade de ícones; "Mais opções" só para data e notas.

### US5 — Outras receitas (P2, pendência da F28)

O Extrato aberto em "Outras receitas" (`categoryId` de "Outros" com `type=CREDIT` ou `direction=IN`) também lista o Pix recebido.

## Fora de escopo

Servidor (nenhuma mudança de contrato nem migração), série mensal de 12 barras (removida do Extrato; a série é do Início), formulário completo `/transactions/new` (intacto).
