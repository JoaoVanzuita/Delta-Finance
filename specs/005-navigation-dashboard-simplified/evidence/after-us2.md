# Evidence — depois de US2 (navegação)

**Comando**: `cd client && npm run screenshots -- --grep "10-dashboard|10-navigation"`
**Resultado**: 51/51 capturas aprovadas (2026-11-23).

## Capturas de navegação mobile

| Arquivo | SHA-256 |
| --- | --- |
| `10-navigation-drawer--390-light.png` | `a17eb28580d0569a069eb5e9933ec08c8b5e593de96159c3bd443b8ff1b8ae4c` |
| `10-navigation-drawer--390-dark.png` | `23d0c64c75e60c7a013eb09a71714952939d44fbf7c79915380104a6f28dfcda` |

## Delivered

- Cinco grupos: Início, Movimentações, Contas e cartões, Planejamento, Configurações (`kind:
  admin` e separação visual ao final).
- 13 destinos preservados; nenhum Orçamento/Recorrência.
- Desktop sidebar completa; tablet rail com tooltip; mobile com grupos expansíveis e grupo da rota
  atual aberto.
- Badge de Reconciliação apenas com `pendingInternalMatches > 0`, nome acessível “Ação necessária”.
- `AuthenticatedLayout` consulta `syncStatus` (cache 30 s); erro/ausência resulta em zero.
- Deep links preservados; 26 rotas da tabela original intactas (`router.test.tsx`).
- E2E: `navigation.spec.ts` (desktop 1440, tablet 900, mobile 390) e regressão de transações.
