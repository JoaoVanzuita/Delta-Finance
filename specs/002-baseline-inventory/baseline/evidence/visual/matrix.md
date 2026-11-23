# Evidência visual — matriz de rotas, viewports e temas

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura de `captures.ts`/`auditRoutes.ts`) — `observed`
**Referências**: FR-017, FR-021; US4 AC1, US4 AC5

## Expansão do harness

`expandCaptures` aplica:

| Modo | Pontos de viewport/tema | Variantes por entrada |
| --- | --- | --- |
| `route` | desktop 1280 claro; desktop-wide 1440 claro; tablet 768 claro; mobile-sm 360 claro; mobile 390 claro | 5 |
| `state` | desktop 1280 claro; mobile 390 claro | 2 |
| `dark: true` | acrescenta desktop 1280 escuro | +1 |

Total: **59 entradas → 230 variantes planejadas**.

## Distribuição

| Grupo | Entradas | Variantes |
| --- | --- | --- |
| Públicas (home, login, register, 404, estados de login) | 7 | 24 |
| Dashboard | 6 | 17 |
| Contas | 10 | 31 |
| Cartões | 2 | 11 |
| Faturas | 7 | 24 |
| Transações | 6 | 24 |
| Categorias | 3 | 9 |
| Reconciliação | 1 | 5 |
| Investimentos | 10 | 28 |
| Patrimônio | 3 | 10 |
| Metas | 2 | 8 |
| Configurações/privacidade/conta | 5 | 39 |
| **Total** | **59** | **230** |

## Rotas de auditoria (`client/e2e/auditRoutes.ts`)

27 rotas: `/`, `/login`, `/register`, `/rota-inexistente` (público),
`/dashboard`, `/accounts`, `/accounts/acc-cash`, `/accounts/acc-bank`,
`/accounts/new`, `/accounts/acc-cash/edit`, `/cards`, `/cards/acc-card`,
`/cards/acc-card/invoices`, `/invoices/inv-open`, `/invoices/inv-paid`,
`/transactions`, `/transactions/new`, `/categories`, `/reconciliation`,
`/investments`, `/wealth`, `/goals`, `/settings/preferences`,
`/settings/integration`, `/settings/privacy`, `/account`, `/rota-inexistente`
(autenticado).

## Cobertura de tema escuro

Tema escuro é gerado somente para entradas marcadas `dark: true`:

`01-home`, `02-login`, `10-dashboard`, `10-dashboard-drilldown`, `11-accounts`,
`17-cards`, `20-invoice-open`, `20-invoice-open-item-dialog`,
`22-transactions`, `22-transactions-actions`, `22-transactions-detail`,
`26-investments`, `27-wealth`, `28-goals`, `29-preferences`, `29-integration`,
`30-privacy`, `30-privacy-delete-dialog`, `31-account-settings`.

### Exceções de tema escuro (rotas principais sem variante)

| Rota | Motivo | Próximo passo |
| --- | --- | --- |
| `/register` | Harness não marca `dark` | Atualizar harness em F03/F05 se necessário |
| `/cards/:accountId` | Harness não marca `dark` | Idem |
| `/cards/:accountId/invoices` | Harness não marca `dark` | Idem |
| `/invoices/:id` (fatura paga) | Harness não marca `dark` | Idem |
| `/categories` | Harness não marca `dark` | Idem |
| `/reconciliation` | Harness não marca `dark` | Idem |
| `/transactions/new` | Harness não marca `dark` | Idem |
| `/accounts/:id` (manual/importada) | Harness não marca `dark` | Idem |
| `/accounts/new`, `/accounts/:id/edit` | Harness não marca `dark` | Idem |

A F00 **não altera o harness nem a UI**; as exceções ficam registradas no
manifesto.

## Viewports

| ID | Largura × altura |
| --- | --- |
| `desktop` | 1280 × 900 |
| `desktop-wide` | 1440 × 900 |
| `tablet` | 768 × 1024 |
| `mobile-sm` | 360 × 800 |
| `mobile` | 390 × 844 |

## Observações

- Estados incluem loading, validação, submitting, drawers, diálogos, correção,
  pagamento de fatura, conciliação e privacidade.
- Não há captura de feature inexistente (orçamento/recorrência).
- A matriz completa é reproduzível por `cd client && npm run screenshots`.
