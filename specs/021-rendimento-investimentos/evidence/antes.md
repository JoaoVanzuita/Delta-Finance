# Evidência — antes da F17

**Data:** 07/12/2026 · **Feature:** 021-rendimento-investimentos · **Branch:** `feature/simplificacao-conveniencia`

Registro do estado observado antes da implementação. Dados sintéticos da fixture local; nenhum
valor de usuário real.

## Rotas e destinos

| Rota | Conteúdo |
| --- | --- |
| `/investments` (sem `tab`) | Abria a aba **Resumo** |
| `/investments?tab=positions` | Posições importadas |
| `/investments?tab=contributions` | Aportes |
| `/investments?tab=income` | Proventos |
| `/wealth` | Patrimônio, com Investimentos como aba irmã em `section-layouts` |

- A navegação global levava a Investimentos por `/investments` (sem mês).
- A aba irmã Patrimônio não preservava `month` nem `tab` ao alternar.
- O seletor de mês de F09 existia em Dashboard, Transações, Orçamento e Contas fixas, mas não em
  Investimentos.

## Passos para ver rendimento

1. Abrir `/investments`.
2. Ler “Valor atual” e “Proventos recebidos (12 meses)”.
3. Abrir uma posição para ver “Resultado da instituição” e “Resultado estimado”.
4. Abrir Proventos para ver os pagamentos do período.

Não havia taxa mensal da carteira, série de ganho, capital ponderado, acumulado, referência
pessoal, diferença em pontos percentuais, filtro de classe sobre o rendimento nem sugestão de conta
do perímetro na própria tela.

## Conceitos visíveis na primeira dobra

- **Resumo** mostrava: valor atual, proventos dos últimos 12 meses, resultado informado pela
  instituição, resultado estimado e posições não disponíveis.
- A palavra “rendimento” aparecia como origem de provento (`INTEREST`, conta de investimento,
  manual), nunca como resultado mensal da carteira.
- Não havia indicação “até hoje”, data de corte, cobertura por mês ou motivo de indisponibilidade
  do resultado.
- A ausência de uma taxa mensal era total: nenhum campo, endpoint ou tabela de referência.

## Dados de teste

- Fixture sintética com posições em BRL e USD, proventos da instituição, manuais e créditos de
  conta marcada.
- Snapshots patrimoniais datados disponíveis somente quando capturados; não havia reconstrução
  retroativa.
- A ausência de uma conta bancária marcada exibia `NOT_CONFIGURED` em Aportes, sem sugerir a conta
  na tela de Investimentos.
