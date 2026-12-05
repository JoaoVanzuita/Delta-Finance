# Baseline e medições · F08

Dados sintéticos. Ambiente local (Linux, JDK 25, PostgreSQL 18 em Testcontainers).

## Antes (`1e3f08d`)

`./mvnw verify`: 286 testes unitários e 553 de integração, sem falha (1 ignorado).

`QueryBudgetIT`, cenário de 2.000 lançamentos em 12 meses, 3 cartões e 1 conta, medido na segunda chamada:

| Leitura | Consultas | Tempo |
| --- | --- | --- |
| Resumo do Dashboard (mês) | 97 | 42,9 ms |
| Resumo do Dashboard com `accountId` da conta corrente | 72 | 22,0 ms |
| Categorias do Dashboard | 37 | 32,8 ms |
| Orçamento do mês | 66 | 27,1 ms |
| Lista de Transações (50, com período) | 6 | 7,7 ms |
| Lista de Transações com `q` (50, com período) | 10 | 64,4 ms |

## Depois (árvore de trabalho sobre `1e3f08d`)

Mesmo cenário de 2.000 lançamentos, segunda chamada. Os tempos variam entre execuções; a contagem de consultas é estável.

| Leitura | Consultas antes → depois | Tempo depois |
| --- | --- | --- |
| Resumo do Dashboard (mês) | 97 → 97 | 39,2 ms |
| Resumo do Dashboard com `accountId` | 72 → 72 | 20,6 ms |
| Categorias do Dashboard | 37 → 37 | 32,0 ms |
| Orçamento do mês | 66 → 66 | 28,1 ms |
| Lista (50, com período) | 6 → 7 (vencimento das faturas da página) | 21,2 ms |
| Lista com `q` | 10 → 11 | 46,8 ms |
| Totais do filtro (mês) | nova: 68 | 94,5 ms |
| Totais com `q`, sem período | nova: 72 | 209,3 ms |

- SC-005: o resumo do Dashboard filtrado por conta não ganhou consulta e ficou dentro de 20% da baseline.
- SC-004: com 2.000 lançamentos, os totais saem em menos de 1 s. Com 19.900 lançamentos importados (medição temporária, fora da suíte), 200 em 1,4 s com e sem `q`. Acima de 20.000, a resposta é `409 SUMMARY_TOO_LARGE`.

### Plano da lista com o recorte por vencimento

`EXPLAIN ANALYZE`, 19.900 lançamentos, mês de três meses atrás, `limit 51`: 21 ms. O plano continua no índice `transaction_user_posted_ix`, que entrega a ordem. O período passou a ser filtro, não condição do índice: 3.841 linhas descartadas até chegar ao mês. A busca do vencimento é feita por linha (tabela `invoice` pequena). Não foi criada migration; se o histórico crescer muito, o primeiro ajuste é voltar a limitar `posted_on` por uma janela larga.
