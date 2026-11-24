# Contrato — Filtros do Dashboard na URL

**Feature**: `005-navigation-dashboard-simplified`
**Componentes**: `DashboardPage.tsx`, `DashboardFilters.tsx`, `dashboard/api.ts`
**Guardrails**: G8 (reuso), G9 (snapshot), G10 (fixtures)

## Fonte de verdade

A URL é a fonte de verdade dos filtros aplicados. Estado local só existe para rascunhos enquanto
um drawer está aberto (datas, filtros avançados). Nenhum filtro aplicado pode viver apenas em
`useState`, contexto ou `sessionStorage`.

## Parâmetros

| Parâmetro | Valores | Semântica | Preservação |
| --- | --- | --- | --- |
| `period` | `WEEK`, `MONTH`, `YEAR` | Default `MONTH`; semana segunda–domingo; mês/ano calendário | Visível; troca atualiza URL |
| `from`, `to` | ISO date | Intervalo personalizado; sobrepõe limites do período; máximo 366 dias | Visível; chips |
| `accountId` | uuid, repetível | Contas/cartões incluídos | Chips/drawer; resumo/gráfico/movimentos |
| `categoryId` | uuid | Categoria ou “Sem categoria” | Chips/drawer |
| `type` | string | Tipo de transação | Chips/drawer |
| `origin` | `MANUAL`, `IMPORTED` | Origem | Chips/drawer |
| `minAmount`, `maxAmount` | decimal string | Faixa inclusiva | Chips/drawer |
| `direction` | `EXPENSE`, `INCOME` | Somente drill-down de categoria | Mantido no drawer |

## Regras

1. `filtersFromSearchParams` e `searchParamsFromFilters` mantêm os nomes e a semântica atuais.
2. `applyFilters` usa `setSearchParams(next, { replace: false })` para preservar back/forward.
3. Recarregar, voltar/avançar, copiar link e abrir deep link restauram o mesmo recorte.
4. Valores inválidos caem em estado seguro (period default) sem descartar parâmetros válidos.
5. `from > to` ou intervalo > 366 dias: erro explicável, sem recorte silencioso.
6. O filtro de conta também recorta o saldo em contas; o rótulo do hero deve indicar “contas
   filtradas” quando aplicável.
7. Filtros não alteram a semântica financeira: o backend recebe os parâmetros e devolve os totais.

## Chaves de consulta

| Consulta | Chave |
| --- | --- |
| Summary | `['dashboard-summary', filters]` |
| Categorias | `['dashboard-categories', filters, 'EXPENSE' / 'INCOME']` |
| Série | `['dashboard-timeseries', filters]` |
| Entradas recentes | `['dashboard-entries', 'recent', filters]` |
| Drill-down | `['dashboard-entries', 'drill', filters]` |

- Alternar aba de gráfico ou abrir drawer não troca a chave do summary.
- Abrir drawer não refaz summary/categorias/série; `drill` só habilita com drawer aberto.
- `refresh()` invalida os prefixos `dashboardSummary`, `dashboardCategories`,
  `dashboardTimeseries`, `dashboardEntries` e `syncStatus`.

## Testes obrigatórios

- Aplicar período, conta, categoria, tipo e faixa; verificar URL e chamadas.
- Recarregar URL filtrada; verificar chips e chamadas.
- `goBack` remove o último filtro e restaura o anterior.
- Copiar URL em novo contexto restaura o estado.
- Nenhuma chamada de summary sem os parâmetros aplicados.
- `DashboardFilters` mantém chips removíveis e drawer avançado.
