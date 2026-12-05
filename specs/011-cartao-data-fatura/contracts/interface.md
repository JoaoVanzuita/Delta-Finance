# Contrato de interface · F19

## 1 · Fatura aberta no Dashboard (FR-011)

- Lugar: logo abaixo dos indicadores do resumo (`DashboardHero`), antes de "Atenção". Fica fora dos números do período.
- Uma linha por item de `openInvoices`: **"Fatura aberta do {cardLabel}: {valor} · vence {dd/MM}"**.
- O valor é formatado na moeda do cartão. Com a máscara ativa, aparece como os demais valores mascarados, e o texto para leitor de tela também omite o valor.
- Sem itens, nada é renderizado: nem título, nem vazio.
- Cada linha é um link para o detalhe da fatura (`/cards?invoice={invoiceId}` ou a rota de fatura existente).
- Sem tooltip, sem descrição extra (FR-012 da F06, "um fato, um lugar").

## 2 · Composição (Dashboard e Orçamento) (FR-008)

- Data principal da linha: `occurredOn` (data da compra), como hoje.
- Texto secundário, apenas para `analysisDateSource ≠ POSTED`:
  - `INVOICE_DUE` → "Fatura vence {dd/MM}"
  - `PREDICTED_DUE` → "Vencimento previsto {dd/MM}"
  - `ESTIMATED_PURCHASE` → "Data estimada"
  - `OFFICIAL_DUE` → "Fatura do banco · vence {dd/MM}". Nesse caso a data principal é a de vencimento, porque não há compra.
- O link da linha continua levando à transação ou ao item de origem. Linhas `OFFICIAL_BILL` levam ao detalhe da fatura oficial.

## 3 · Detalhe da fatura (FR-012)

Sem mudança. Cada item continua mostrando a data da compra. O teste existente ganha um assert para isso.

## 4 · Asserts de copy

| Presente | Ausente |
| --- | --- |
| "Fatura aberta do Nubank: R$ 830,00 · vence 10/12" | qualquer linha de fatura aberta com total zero |
| "Fatura vence 05/11" na linha de cartão da composição | "Fatura vence" em linha de débito em conta |
| "Cartão sem detalhamento" em categorias quando há Bill órfã | "Cartão sem detalhamento" como opção de limite |

## 5 · Acessibilidade

A lista de faturas abertas usa `<ul>` com rótulo "Faturas abertas", e cada linha tem nome acessível completo. Teclado: cada link é focável na ordem visual. Axe sem violações no Dashboard e no Orçamento.
