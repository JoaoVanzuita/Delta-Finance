# Evidence — depois de US1 (hero e confiança)

**Comando**: `cd client && npm run screenshots -- --grep "10-dashboard|10-navigation"`
**Resultado**: 51/51 capturas aprovadas (2026-11-23).

## Capturas F03 (1440 / 1024 / 390, light/dark)

| Arquivo | SHA-256 |
| --- | --- |
| `10-dashboard-f03--1440-light.png` | `0b58d7462376ac55f23cab85c587ab52ad42d0c6ca357cfcf74434ef45ba1413` |
| `10-dashboard-f03--1024-light.png` | `b735a733367b31c987555e9917f562e7c4b1d5193af60114db620576ea7464af` |
| `10-dashboard-f03--390-light.png` | `22aa2818ed2bf08deefaf120e36f7cbac53bf8d6939ae7d4e0bb946ec58c44f3` |
| `10-dashboard-f03--1440-dark.png` | `1204a58dee12312c29b24aa035aa06819cbfd6715f414fb4d9285d12dcb940ce` |
| `10-dashboard-f03--1024-dark.png` | `f46a4bd22eb19a9211a3671eafa7ebe251eacdc24d6af4cbd1b5bcb7fe8ba8af` |
| `10-dashboard-f03--390-dark.png` | `5ee006648bb27832ddf8baaf645fdb68aa8f998f657f4b5baf0636b7f50294ca` |

## `VIS-004`

Referência do saldo e frescor agora renderizam na mesma linha com quebra controlada
(`BalanceStatus` no hero); o selo “Desatualizado” não fica órfão. Cobertura é um estado separado,
com os rótulos “Cobertura completa/parcial/desconhecida/com erro” e ações distintas
(“Revisar cobertura” × “Verificar dados”). Nenhum rótulo usa “saldo total”.

## Delivered

- `DashboardHero` com saldo-âncora, composição do resultado em `dl`, legenda “O que entra neste
  saldo?” e dívida de cartões secundária.
- Faixa de aportes removida da primeira dobra.
- `data-dashboard-block` no hero/atenção/gráfico/movimentações para medir até quatro blocos.
- Testes: `DashboardHero.test.tsx`, `Dashboard.test.tsx`, `e2e/dashboard.spec.ts`.
