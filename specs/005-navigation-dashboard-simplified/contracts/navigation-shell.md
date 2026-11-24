# Contrato — Navegação e shell autenticado

**Feature**: `005-navigation-dashboard-simplified`
**Componentes**: `navigation.ts`, `AppShell.tsx`, `layouts.tsx`, `router.tsx`
**Guardrails**: G5 (isolamento), G7 (contrato de status), G8 (reuso), G9 (snapshot)

## Grupos e destinos

| Ordem | Grupo | `kind` | Destinos (URL preservada) |
| --- | --- | --- | --- |
| 1 | Início | `routine` | Dashboard (`/dashboard`, `end`) |
| 2 | Movimentações | `routine` | Transações (`/transactions`), Reconciliação (`/reconciliation`) |
| 3 | Contas e cartões | `routine` | Contas (`/accounts`), Cartões (`/cards`) |
| 4 | Planejamento | `routine` | Metas (`/goals`), Investimentos (`/investments`), Patrimônio (`/wealth`) |
| 5 | Configurações | `admin` | Instituições conectadas (`/settings/integration`), Categorias (`/categories`), Preferências (`/settings/preferences`), Privacidade (`/settings/privacy`), Conta (`/account`) |

- Total: **13 destinos**, todos os atuais.
- Faturas permanecem no contexto do cartão; não há destino de topo para faturas.
- Nenhum destino de Orçamentos/Recorrências é criado.
- O grupo Configurações é o último e recebe separação visual secundária, sem CTA/badge promocional.

## Responsividade

| Viewport | Comportamento |
| --- | --- |
| Desktop ≥ 1024 px | Sidebar com todos os grupos e rótulos; Configurações separado e ao final. |
| Tablet 768–1023 px | Rail de ícones com tooltip; grupo/rótulo visualmente oculto, mas acessível. |
| Mobile < 768 px | Top bar + drawer; grupos expansíveis, grupo da rota atual aberto por padrão; demais acessíveis em até duas interações. |

- Drawer: Escape fecha e devolve foco ao gatilho; navegar fecha o drawer.
- Alvos de toque ≥ 44 px; foco visível; `aria-current="page"` no destino ativo.
- O tema e a navegação secundária de settings permanecem.

## Contadores de ação

| Destino | Fonte | Regra |
| --- | --- | --- |
| `/reconciliation` | `SyncStatus.pendingInternalMatches` | Badge apenas se `> 0`; zero/erro não renderiza |

- `AuthenticatedLayout` consulta `syncStatus` (query key existente, cache 30 s) e passa
  `actionCounts`.
- O contador tem nome acessível (“Ação necessária: N”) e não substitui o rótulo do destino.
- Erro de `/sync/status` não bloqueia a navegação nem exibe badge.

### Extensão de contrato

`GET /api/v1/sync/status` adiciona:

```json
{
  "pendingInternalMatches": 2
}
```

- Inteiro ≥ 0, escopado por usuário.
- Campo aditivo; não altera os campos existentes (`integrations`, `connections`, `pendingJobs`,
  `overallQuality`).
- OpenAPI e `schema.d.ts` atualizados; `openapi:check` limpo.

## Preservação de URLs e deep links

- Nenhuma rota é removida ou renomeada.
- `/` autenticado continua indo para `/dashboard`.
- `/settings` continua redirecionando para `/settings/preferences`.
- Deep links existentes continuam:
  `/dashboard`, `/accounts`, `/accounts/new`, `/accounts/:id`, `/accounts/:id/edit`, `/cards`,
  `/cards/:accountId`, `/cards/:accountId/invoices`, `/invoices/:id`, `/transactions`,
  `/transactions/new`, `/categories`, `/reconciliation`, `/investments`, `/wealth`, `/goals`,
  `/settings/preferences`, `/settings/integration`, `/settings/integration/connect`,
  `/settings/privacy`, `/account`.
- Se alguma migração for inevitável, exige redirect + teste explícito; não prevista.

## Acessibilidade

- Landmark `nav aria-label="Navegação principal"`.
- Grupo ativo aberto; headings de grupo associados aos itens.
- `aria-expanded` nos grupos expansíveis; operação por teclado; foco previsível.
- Não depender somente de cor para estado ativo/contador.
- Testes: `AppShell.test.tsx`, `layouts.test.tsx`, `a11y-app.spec.ts`, auditoria de rotas.
