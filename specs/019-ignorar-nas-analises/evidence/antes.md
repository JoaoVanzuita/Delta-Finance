# Evidência — fluxo antes da F15

Registro levantado na branch `feature/simplificacao-conveniencia` antes da
mudança. Valores sintéticos: duas compras efetivas de **R$ 80** e **R$ 20** na
mesma categoria (`Café`) e na mesma fatura de **R$ 100**; orçamento de **R$ 150**
na categoria; nenhuma outra despesa no recorte.

## Fluxo observado (linha e detalhe)

1. Abrir **Transações** (`/transactions`) pelo menu principal (6º destino).
2. A lista abre no mês corrente; o usuário troca o mês no seletor superior.
3. Cada linha mostra descrição, categoria, data/conta, tipo e valor assinado. O
   menu de ações (`⋯`) oferece **Ver detalhes**, **Corrigir transação** e a
   **Categoria rápida**.
4. **Ver detalhes** abre o drawer lateral: valor, status, origem (Importada ou
   Manual), categoria e proveniência, regra aplicada, ID externo mascarado,
   fatura, conciliação, histórico de categoria e exclusão de lançamento manual.
5. **Corrigir transação** abre o diálogo de correção (descrição, data, valor,
   categoria, vínculo de reembolso, observações e motivo).
6. Não existia ação para retirar uma movimentação do resultado pessoal sem
   alterar valor, categoria, vínculo ou excluir a linha.

## Navegação e leitura dos indicadores

| Tela | Rota | Como o valor era lido antes |
| --- | --- | --- |
| Transações | `/transactions` | Lista paginada com busca e filtros; barra de totais do recorte. |
| Início | `/dashboard` | Receitas, despesas, resultado, categorias, série e composições. |
| Orçamento | `/budgets` | Limite da categoria, realizado e disponível; detalhe por competência. |
| Categoria/composição | drawer de drill-down | Linhas e motivos de exclusão (`OWN_TRANSFER`, `INVOICE_PAYMENT`, `PENDING`, `FOREIGN_CURRENCY`, `OTHER`). |
| Fatura | `/invoices/:id` | Itens e total oficial; a compra compõe a dívida real. |

## Conceitos técnicos visíveis antes

- “Importada”/“Manual”; “Pendente”/“Removida na origem”.
- “Origem da categoria”, “Regra aplicada”, “ID externo”, “Conciliação”.
- Totais: “Entradas”, “Saídas”, “Resultado”, “fora do resultado”, “em outra
  moeda”.
- Nenhum rótulo **Ignorada**, nenhum filtro de participação nas análises e
  nenhuma ação inversa.

## Comportamento financeiro de referência

- Compras: R$ 100 na fatura e no extrato.
- Despesas analisadas: R$ 100; disponível do orçamento: R$ 50.
- A fatura permanece R$ 100 independentemente de correções analíticas.
- Destinos de navegação: Início, Transações, Carteira/Contas, Orçamento,
  Categorias e Configurações (seis destinos; a fatura é acessada pelo cartão).
