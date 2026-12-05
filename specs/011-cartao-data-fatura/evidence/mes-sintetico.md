# Evidência · mês sintético antes e depois da F19

Dados 100% sintéticos, os mesmos do `CardDueDateDashboardIT` (G6). Relógio fixo em 22/10/2026.

## Cenário

- Cartão "Cartão Alfa" com fechamento no dia 25 e vencimento no dia 5.
- Compras no cartão: Mercado, 10/10, R$ 100,00 (Alimentação); Ônibus, 20/10, R$ 50,00 (Transporte); Padaria, 28/10, R$ 80,00 (Alimentação).
- Conta "Carteira F19": Feira, 12/11, R$ 40,00 (Alimentação).
- Fatura de 05/11 (ciclo 26/09–25/10) paga em 05/11 com R$ 150,00 da carteira.

## Despesas por mês

| Mês | Antes (data da compra) | Depois (vencimento da fatura) |
| --- | --- | --- |
| Outubro/2026 | R$ 230,00 | R$ 0,00 |
| Novembro/2026 | R$ 40,00 | R$ 190,00 (Alimentação 140, Transporte 50) |
| Dezembro/2026 | R$ 0,00 | R$ 80,00 (Padaria, fatura de 05/12) |
| **Soma** | **R$ 270,00** | **R$ 270,00** |

A coluna "Antes" aplica a regra anterior (FR-003 da F08) aos mesmos fatos. A coluna "Depois" é a que o IT verifica.

O pagamento de R$ 150,00 não soma nos dois casos: continua excluído como "Pagamento de fatura".

## Composição de novembro, depois

| Lançamento | Data exibida | Texto secundário |
| --- | --- | --- |
| Mercado | 10/10/2026 | Fatura vence 05/11 |
| Ônibus | 20/10/2026 | Fatura vence 05/11 |
| Feira | 12/11/2026 | — |

## Outros fatos verificados

- **Orçamento.** Com limite de R$ 120,00 em Alimentação, novembro mostra R$ 140,00 gastos e R$ −20,00 restantes, igual à categoria no Dashboard.
- **Estorno.** Um estorno de R$ 30,00 em 10/11, na fatura de 05/12, reduz dezembro (Alimentação R$ 50,00) e não altera novembro.
- **Fatura aberta.** Em 22/10, o resumo de outubro mostra "Fatura aberta do Cartão Alfa: R$ 150,00 · vence 05/11", fora dos totais. Depois do pagamento, a fatura some da lista.
- **Fatura só oficial.** Uma Bill de R$ 300,00 com vencimento em 05/02/2027, sem compras locais no ciclo, entra em fevereiro em "Cartão sem detalhamento" e não aceita limite. A Bill de 05/12, que tem a Padaria local, não soma de novo.
- **Isolamento.** Outro titular não vê nenhuma dessas linhas.
