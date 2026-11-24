# Evidence — depois de US5 (ocultação de valores)

**Comando**: `cd client && npm run screenshots -- --grep "10-dashboard|10-navigation"`
**Resultado**: 51/51 capturas aprovadas (2026-11-23), incluindo `10-dashboard-values-hidden`.

## Capturas de valores ocultos

| Arquivo | SHA-256 |
| --- | --- |
| `10-dashboard-values-hidden--1440-light.png` | `ce653806b01c41334335fabe66793841a9d21494f69e74d98ee8c2ecde0ae3ea` |
| `10-dashboard-values-hidden--1024-light.png` | `170c6862bd72e2dd7c1e5df94df7a981b8c72575856ab8fa12bcb4f81cf20728` |
| `10-dashboard-values-hidden--390-light.png` | `efd57115c451f992d689e0656083b5ee3cd800476cd20c6717469f86895050ce` |
| `10-dashboard-values-hidden--390-dark.png` | `63f2a81f734e7c5de0bc7f198a56936aaf0eefc164b03a7cfad8fe2749aba734` |

## Delivered

- `ValueVisibilityProvider`/`useValueVisibility`/`MoneyText` com máscara `R$ ••••` e nome acessível
  “Valor oculto”; persistência local apenas do booleano, namespaced por usuário ativo.
- Toggle Eye/EyeOff no `PageHeader.actions`: `aria-pressed`, rótulo
  “Ocultar valores”/“Mostrar valores”, 44 px, sem refetch, sem URL.
- Superfícies cobertas: hero, composição, dívida, atenção, chips de faixa, eixos compactos,
  tooltip, botões de ponto, `aria-label` do SVG, tabelas, donut, movimentações, drawers e região
  viva.
- Região viva anuncia “Dashboard atualizado. Valores ocultos.” sem montantes.
- Testes: `ValueVisibility.test.tsx`, `Dashboard.test.tsx`, `e2e/dashboard.spec.ts`; a captura
  dedicada confirma visualmente a máscara em três larguras/temas.
