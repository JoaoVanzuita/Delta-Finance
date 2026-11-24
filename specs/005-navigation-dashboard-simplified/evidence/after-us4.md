# Evidence — depois de US4 (gráfico e detalhes)

**Comando**: `cd client && npm run screenshots -- --grep "10-dashboard|10-navigation"`
**Resultado**: 51/51 capturas aprovadas (2026-11-23).

## Capturas relacionadas

| Arquivo | SHA-256 |
| --- | --- |
| `10-dashboard-f03--1440-light.png` | `0b58d7462376ac55f23cab85c587ab52ad42d0c6ca357cfcf74434ef45ba1413` |
| `10-dashboard-income-categories.png` | gerado pelo harness (receitas por categoria) |
| `10-dashboard-drilldown.png` | gerado pelo harness (drill-down por categoria) |
| `10-dashboard-empty--1440-light.png` | `8493ec9d400d37a149ad6abf36fd04c2b1619143bad8d20ae7c1d545f23d62cc` |

## Delivered

- `DashboardPrimaryChart` com abas Evolução/Despesas/Receitas; apenas o painel ativo é montado.
- `timeseries` só habilita na aba Evolução; categorias de despesa/receita apenas na aba
  correspondente. Trocar de aba não refaz o resumo.
- `recent` só habilita após sucesso do summary; `drill` apenas com drawer aberto.
- `CategoryChart` deixou de repetir o total do período no cabeçalho e no centro do donut;
  `aria-label` não contém montante.
- Filtros continuam na URL; back/forward/reload restauram o recorte.
- Drawers usam descrição estruturada (valor, contagem, participação, período), sem `formatMoney`
  congelado.
- Testes: `DashboardPrimaryChart.test.tsx`, `Dashboard.test.tsx`, `e2e/dashboard.spec.ts`.
