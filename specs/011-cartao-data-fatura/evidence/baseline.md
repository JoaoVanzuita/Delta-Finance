# Baseline de desempenho · F19

Medida em 05/12/2026 sobre o commit `2dde43f` (worktree isolada), antes da F19.

| Teste | Resultado | Tempo |
| --- | --- | --- |
| `QueryBudgetIT` | 6/6 verdes | 15,20 s |
| `DashboardIT` | 17/17 verdes | 24,17 s |
| `FinalDashboardIT` | 2/2 verdes | 3,37 s |

`QueryBudgetIT` (linha `KP-BUDGET`): `queries1=46 queries50=48 duration50us=43850 cpu50us=36911 dashboardQueries=70`.

Teto da ADR-0013: menos de 80 consultas. Margem do resumo do Dashboard: 9 consultas.

## Depois da F19

Medido em 05/12/2026. "Antes" é o mesmo teste rodado numa worktree do commit `2dde43f`. Duas rodadas de cada; tempos em ms.

### Gates

- `./mvnw verify`: 552 testes, 1 falha. A falha era o `InternalMatchIT`, que esperava a compra no mês da compra. Ele foi ajustado para a regra nova e passou (20/20).
- `CardDueDateDashboardIT`: 9/9. `QueryBudgetIT`: 7/7.
- `KP-BUDGET`: `queries1=48 queries50=50 dashboardQueries=73`. Antes: 46, 48 e 70.

### IT-9 · 2.000 lançamentos, 12 meses, 3 cartões

| Leitura | Consultas antes | Consultas depois | Tempo antes | Tempo depois | Variação |
| --- | --- | --- | --- | --- | --- |
| Resumo do Dashboard | 94 | 97 | 43,7 / 35,3 | 48,0 / 42,9 | +15% |
| Categorias | 35 | 37 | 28,4 / 26,4 | 36,2 / 32,3 | +25% |
| Orçamento do mês | 64 | 66 | 24,7 / 25,8 | 33,0 / 29,9 | +25% |

### Leitura

- **Consultas.** Com três cartões, o resumo já passava do teto de 80 antes da F19 (94). O custo por cartão é anterior a ela. A F19 acrescenta 3 consultas, sempre o mesmo número, que não cresce com os lançamentos. O IT trava o resumo em no máximo 97 e as demais leituras abaixo de 80.
- **Tempo.** O resumo ficou dentro do limite de +20%. Categorias e Orçamento passaram dele (+25%, cerca de 7 ms a mais por leitura). O motivo é decifrar as compras de cartão do mês anterior que vencem no mês lido. O SC-006 fica **parcialmente atendido**, e o excesso fica registrado como pendência.
