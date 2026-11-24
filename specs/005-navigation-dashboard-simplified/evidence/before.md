# Evidence — antes (F03)

**Feature**: `005-navigation-dashboard-simplified`
**Baseline**: snapshot de 2026-11-22 (`a6eef76`), preservado em
`specs/002-baseline-inventory/baseline/`. Nenhuma imagem histórica foi sobrescrita (`G9`, `QA-013`).

## Harness antes

- `client/screenshots/captures.ts` + `playwright.screenshots.config.ts` geraram 17/17 capturas de
  Dashboard em 2026-11-23, reproduzindo `VIS-004`.
- O defeito: em `DashboardStates.tsx` (`BalanceReference`), a referência do saldo e o selo
  “desatualizado” ficavam no rodapé do card de 4 colunas; em 1280 px a nota quebrava e o selo ficava
  órfão.

## Hashes da baseline (SHA-256)

| Arquivo | Hash |
| --- | --- |
| `baseline/visual/10-dashboard.png` (1280 claro) | `496c207fec586a6d9c6947b8a32366a3f83d30b3aba443859f4f182f76d242e4` |
| `baseline/visual/10-dashboard--390-light.png` | `9c61dfb4d69e699dbca8138861fa68a620fadd55a0a4024fa0edf2ae4bacd9e0` |
| `baseline/visual/10-dashboard--1280-dark.png` | `edcc6141bc0a23475d5876608b7cea78029e099ff09f5152ec1d7330a5052ee2` |

## Viewports/temas necessários para a F03

As capturas da F03 usam `1440`, `1024` (novo preset `tablet-wide`) e `390`, em `light` e `dark`.
O harness continua cobrindo 1280/768/360 para as demais páginas; a matriz não foi ampliada fora de
Dashboard/navegação.

**Limitação registrada**: a baseline preservada contém apenas 1280 claro, 1280 escuro e 390 claro
para o Dashboard. Não existem capturas “antes” em 1440/1024, porque esses viewports foram
introduzidos na F03. A comparação `after.md` usa as três capturas históricas disponíveis e registra
essa lacuna explicitamente; nenhuma imagem histórica foi recriada ou editada.
