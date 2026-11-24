# Evidence — depois de US3 (atenção acionável)

**Comando**: `cd client && npm run screenshots -- --grep "10-dashboard|10-navigation"`
**Resultado**: 51/51 capturas aprovadas (2026-11-23), incluindo o estado normal com atenção e o
estado “em dia” coberto pelos testes.

## Capturas relacionadas

| Arquivo | SHA-256 |
| --- | --- |
| `10-dashboard-f03--1440-light.png` | `0b58d7462376ac55f23cab85c587ab52ad42d0c6ca357cfcf74434ef45ba1413` |
| `10-dashboard-f03--390-light.png` | `22aa2818ed2bf08deefaf120e36f7cbac53bf8d6939ae7d4e0bb946ec58c44f3` |
| `10-dashboard-f03--390-dark.png` | `5ee006648bb27832ddf8baaf645fdb68aa8f998f657f4b5baf0636b7f50294ca` |
| `10-dashboard-all-clear--1440-light.png` | `33275107abbc244374fc2259aa282e373b4b6a22841655d9ad124ead48caea3f` |
| `10-dashboard-all-clear--390-light.png` | `6cda36638885136dd85539d7ecf99d049fe5d8369dda3292f796ed55445bb926` |

## Delivered

- Lista tipada de itens: transações pendentes, movimentos internos, fatura próxima/vencida,
  conexão com ação, cobertura incompleta, falha temporária e status de sincronização indisponível.
- Cada item tem uma única ação; o link global “Abrir transações” foi removido.
- Sem itens, apenas a linha compacta “Tudo em dia · última sincronização …”, sem `Alert` de
  sucesso, card, heading ou `data-dashboard-block`.
- “Sem categoria” não entra na atenção: permanece no gráfico/tabela de categorias.
- `DashboardBalanceQuality`/`nextInvoice` vêm do backend; a janela de 7 dias é decidida no servidor.
- Testes: `Dashboard.test.tsx`, `e2e/dashboard.spec.ts`; backend em `DashboardIT`.
