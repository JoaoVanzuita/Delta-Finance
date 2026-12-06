# Validação · F10

## Backend

`cd server && ./mvnw verify` — **BUILD SUCCESS**. 570 testes de integração, 1
ignorado; cobertura JaCoCo atendida; Spotless, Checkstyle e SpotBugs sem
violações. `DashboardIT` cobre a série mensal explícita contra o resumo isolado e
a série legada; `CardDueDateDashboardIT` cobre o grupo público de fatura sem
detalhamento no resumo e na lista; `ReportingServiceTimeseriesTest` cobre a
validação de `bucket`.

## Cliente

- `npm run typecheck` — sem erros.
- `npm run lint` — 0 erros; 3 avisos preexistentes de `react-refresh`.
- `npm test` — 105 arquivos, 633 testes, sem falha.
- `npm run build` — concluído.
- `npm run format:check` — todos os arquivos formatados.
- `npm run openapi:lint` — contrato válido; 1 aviso preexistente de paths
  ambíguos (`/transactions/{id}/category-history` ×
  `/transactions/category-batches/{id}`).
- `npm run openapi:check` — a comparação com o HEAD acusa apenas o diff esperado
  de `client/src/lib/api/schema.d.ts` (campo `expenseCoverage` e parâmetro
  `bucket`); deve ser reexecutado depois do commit.

## Playwright

- `dashboard.spec.ts` — 7/7.
- `dashboard-skeleton.spec.ts` — 2/2.
- `month-navigation.spec.ts` + `navigation.spec.ts` — 17/17.
- `transactions-totals.spec.ts` + `a11y-dashboard.spec.ts` — 16/16.
- `financial-regression.spec.ts` + `isolation.spec.ts` + `a11y.spec.ts` — 41/41.

## Invariantes verificadas

- Cada ponto de `bucket=MONTH` coincide com `GET /dashboard/summary` do mesmo
  mês, filtros e revisão, inclusive com mês vazio, categoria e estorno.
- A lista legada sem `bucket` mantém a granularidade anterior.
- O total da fatura oficial sem itens aparece em `/transactions/summary` com o
  UUID público e a lista de Transações responde vazia, sem duplicar o valor.
- A máscara remove valores reais de veredito, montantes, barras, gráficos e
  atributos acessíveis.
- O recorte de categoria do Início abre Transações no mesmo mês; várias contas
  usam o detalhe local identificado.
