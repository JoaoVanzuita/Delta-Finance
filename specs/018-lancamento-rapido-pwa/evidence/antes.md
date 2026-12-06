# Evidência — fluxo antes do painel rápido (T001)

Data: 06/12/2026. Recorte sintético, com valores fictícios. Baseline medido sobre a
navegação da F11 já presente na branch `feature/simplificacao-conveniencia`.

## Tarefa observada

Registrar um café de **R$ 12,50** na conta manual ativa **Carteira**, sem categoria,
com data de hoje (06/12/2026, calendário de America/Sao_Paulo), partindo do Início e
de Transações.

| Origem | Largura | Passos até registrar | Destinos intermediários | Conceitos técnicos na primeira dobra |
| --- | --- | --- | --- | --- |
| Início (`/dashboard`) | 375 px | 6 (Início → Transações → Novo lançamento → conta → valor → descrição → registrar) | Transações, formulário completo | Nenhum termo de API aparece; a pessoa vê filtros de mês, gráficos e a CTA “Novo lançamento” |
| Início (`/dashboard`) | 1280 px | 5 (Início → Transações → Novo lançamento → conta/valor/descrição → registrar) | Transações, formulário completo | Nenhum termo de API; menu lateral expõe seis seções e a CTA local |
| Transações (`/transactions`) | 375 px | 4 (Transações → Novo lançamento → campos → registrar) | formulário completo | Nenhum termo de API; filtros e busca acima da CTA |
| Transações (`/transactions`) | 1280 px | 3 (Transações → Novo lançamento → campos → registrar) | formulário completo | Nenhum termo de API; tabela e filtros na primeira dobra |

Observações:

- O formulário completo exige rolagem até “Registrar lançamento” em 375 px.
- O retorno após salvar permanece no formulário; voltar a Início/Transações exige
  navegação adicional e pode perder o mês/filtros caso a pessoa não use o link de volta.
- Não há acionador global nem atalho de teclado; a ação de criação existe apenas na
  página de Transações.

## Valores sintéticos para comparação de saldos e totais

| Conta | Origem | Moeda | Saldo de referência | Saldo exibido (baseline) |
| --- | --- | --- | --- | --- |
| Carteira | MANUAL | BRL | R$ 100,00 | R$ 87,50 após a despesa de R$ 12,50 |
| Conta Casa | MANUAL | BRL | R$ 500,00 | R$ 500,00 |
| Conta Banco | IMPORTED | BRL | R$ 900,00 | R$ 900,00 (saldo do banco; não ajustado pelo manual) |

Totais esperados no mês 2026-12: receitas R$ 0,00; despesas R$ 12,50; consolidado
−R$ 12,50. Uma receita de R$ 30,00 e uma transferência de R$ 100,00 (Carteira → Conta
Casa) devem manter a variação consolidada de receitas e despesas em R$ 0,00.
