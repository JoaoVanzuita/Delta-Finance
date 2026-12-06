# Baseline e medições · F10

Dados sintéticos. Ambiente local (Linux, JDK 25, PostgreSQL 18 em Testcontainers,
Node 24). A baseline anterior da F08 foi medida sobre `1e3f08d`; a árvore atual
contém F08, F09 e F19.

## Antes

`./mvnw verify` na baseline da F08: 286 unitários e 553 de integração. O resumo
do Dashboard com 2.000 lançamentos custava 97 consultas/42,9 ms; categorias
37/32,8 ms; lista de Transações 6/7,7 ms; busca 10/64,4 ms. A série temporal não
era medida separadamente na F08.

## Depois

- `./mvnw verify`: 570 testes de integração, 1 ignorado, sem falha; cobertura,
  Spotless, Checkstyle e SpotBugs verdes.
- `npm test`: 105 arquivos, 633 testes, sem falha.
- `npm run build`: cliente compila.
- Playwright focado: `dashboard.spec.ts` 7/7; `dashboard-skeleton.spec.ts` 2/2;
  `month-navigation.spec.ts` + `navigation.spec.ts` 17/17;
  `transactions-totals.spec.ts` + `a11y-dashboard.spec.ts` 16/16;
  `financial-regression.spec.ts` + `isolation.spec.ts` + `a11y.spec.ts` 41/41.

## Série mensal

O modo `bucket=MONTH` monta uma única leitura de entradas para a janela
(`ReportEntryAssembler.monthlyEntries`), particiona por `YearMonth` e aloca cada
mês com a mesma projeção do resumo. A qualidade das conexões também é lida uma
vez por requisição e reaproveitada nos seis pontos. Não há `SUM` em SQL nem
endpoint novo.

A medição instrumentada de consultas por janela deve ser repetida no ambiente
com dados reais; a estrutura da implementação evita seis chamadas completas de
`summaryWithRevision` e não recalcula saldo, faturas, investimentos ou
pendências por ponto.
