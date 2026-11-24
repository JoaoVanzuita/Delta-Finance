# Route Inventory — Navegação e Dashboard simplificados (F03)

**Feature**: `005-navigation-dashboard-simplified`
**Snapshot histórico**: `specs/002-baseline-inventory/baseline/` (2026-11-22, `a6eef76`), `INV-017`
registrava 24 entradas em `related.routes` (sem o wildcard `*`).
**HEAD conferido**: `3e2c633` (F01/F02). O delta de F02 é registrado, não presumido.

## Inventário atual (`client/src/app/router.tsx`)

| # | Caminho | Tipo | Menu? | Observação |
| --- | --- | --- | --- | --- |
| 1 | `/` (index) | pública | não | `HomeRoute`; autenticado redireciona a `/dashboard`. |
| 2 | `/login` | pública | não | Login. |
| 3 | `/register` | pública | não | Cadastro. |
| 4 | `/dashboard` | autenticada | sim | Início. |
| 5 | `/accounts` | autenticada | sim | Contas e cartões. |
| 6 | `/accounts/new` | contextual | não | Criação de conta manual. |
| 7 | `/accounts/:id` | contextual | não | Detalhe da conta. |
| 8 | `/accounts/:id/edit` | contextual | não | Edição de conta manual. |
| 9 | `/cards` | autenticada | sim | Contas e cartões. |
| 10 | `/cards/:accountId` | contextual | não | Detalhe do cartão. |
| 11 | `/cards/:accountId/invoices` | contextual | não | Faturas permanecem no contexto do cartão. |
| 12 | `/invoices/:id` | contextual | não | Detalhe da fatura. |
| 13 | `/transactions` | autenticada | sim | Movimentações. |
| 14 | `/transactions/new` | contextual | não | Novo lançamento manual. |
| 15 | `/categories` | autenticada | sim | Configurações (administração). |
| 16 | `/reconciliation` | autenticada | sim | Movimentações. |
| 17 | `/investments` | autenticada | sim | Planejamento. |
| 18 | `/wealth` | autenticada | sim | Planejamento. |
| 19 | `/goals` | autenticada | sim | Planejamento. |
| 20 | `/settings` | redirect | não | Redirect para `/settings/preferences`. |
| 21 | `/settings/preferences` | autenticada | sim | Configurações. |
| 22 | `/settings/integration` | autenticada | sim | Configurações (“Instituições conectadas”). |
| 23 | `/settings/integration/connect` | contextual | não | Wizard de conexão. |
| 24 | `/settings/privacy` | autenticada | sim | Configurações. |
| 25 | `/account` | autenticada | sim | Configurações. |
| 26 | `*` | pública/autenticada | não | 404 escolhe o layout pela sessão. |

**Total atual: 26 entradas**, incluindo o wildcard `*`.

**Delta `24 → 26` — convenção de contagem**: `INV-017` lista 24 caminhos em `related.routes` e não
inclui o wildcard. O router atual tem 26 entradas contando `*`; comparando a mesma base sem `*`, são
25 caminhos. O único caminho novo é `/settings/integration/connect` (wizard de conexão da F02); a
diferença restante é a inclusão de `*`, não uma segunda rota criada. Nenhuma URL anterior foi
removida ou renomeada. As rotas `/accounts`, `/accounts/new`, `/accounts/:id` e
`/accounts/:id/edit` já constavam da baseline.

## Destinos de menu (13)

| Destino | URL | Grupo anterior | Grupo novo |
| --- | --- | --- | --- |
| Dashboard | `/dashboard` | Visão geral | Início |
| Transações | `/transactions` | Meu dinheiro | Movimentações |
| Reconciliação | `/reconciliation` | Organizar | Movimentações |
| Contas | `/accounts` | Meu dinheiro | Contas e cartões |
| Cartões | `/cards` | Meu dinheiro | Contas e cartões |
| Metas | `/goals` | Planejar | Planejamento |
| Investimentos | `/investments` | Planejar | Planejamento |
| Patrimônio | `/wealth` | Planejar | Planejamento |
| Instituições conectadas | `/settings/integration` | Configurações | Configurações |
| Categorias | `/categories` | Organizar | Configurações |
| Preferências | `/settings/preferences` | Configurações | Configurações |
| Privacidade | `/settings/privacy` | Configurações | Configurações |
| Conta | `/account` | Configurações | Configurações |

## Rotas contextuais/públicas sem destino de menu (preservar)

`/`, `/login`, `/register`, `/accounts/new`, `/accounts/:id`, `/accounts/:id/edit`,
`/cards/:accountId`, `/cards/:accountId/invoices`, `/invoices/:id`, `/transactions/new`,
`/settings` (redirect para `/settings/preferences`), `/settings/integration/connect`, `*` (404).

## Regra de preservação

Nenhuma URL pode ser removida ou renomeada. Faturas permanecem no contexto do cartão. Nenhum
destino de Orçamentos (F06) ou Recorrências (F07) é criado. Se alguma migração futura for
inevitável, ela exige redirect + teste explícito (`FR-004`, `FR-005`, `SC-003`, `G9`).

`client/src/app/__tests__/router.test.tsx` achata as rotas e falha se qualquer uma das 26 entradas
desaparecer ou duplicar.
