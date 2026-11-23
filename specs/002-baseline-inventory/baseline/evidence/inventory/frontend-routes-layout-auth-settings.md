# Inventário — frontend: rotas, layout, auth e settings

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura de código/testes) — `observed`
**Referências**: FR-003, FR-008; US1 AC1

## Rotas (`client/src/app/router.tsx`)

| Rota | Página | Layout | Observação |
| --- | --- | --- | --- |
| `/` | `HomeRoute` | público | Redireciona ao Dashboard se autenticado |
| `/login` | `LoginPage` | público | Eager (chunk principal) |
| `/register` | `RegisterPage` | público | Eager |
| `/dashboard` | `DashboardPage` | autenticado | Lazy |
| `/accounts` | `AccountsPage` | autenticado | Lazy |
| `/accounts/new` | `ManualAccountPage` | autenticado | Lazy |
| `/accounts/:id` | `AccountDetailPage` | autenticado | Lazy |
| `/accounts/:id/edit` | `ManualAccountPage` | autenticado | Lazy |
| `/cards` | `CardsPage` | autenticado | Lazy |
| `/cards/:accountId` | `CardDetailPage` | autenticado | Lazy |
| `/cards/:accountId/invoices` | `InvoicesPage` | autenticado | Lazy |
| `/invoices/:id` | `InvoiceDetailPage` | autenticado | Lazy |
| `/transactions` | `TransactionsPage` | autenticado | Lazy |
| `/transactions/new` | `ManualEntryPage` | autenticado | Lazy |
| `/categories` | `CategoriesPage` | autenticado | Lazy |
| `/reconciliation` | `ReconciliationPage` | autenticado | Lazy |
| `/investments` | `InvestmentsPage` | autenticado | Lazy |
| `/wealth` | `WealthPage` | autenticado | Lazy |
| `/goals` | `GoalsPage` | autenticado | Lazy |
| `/settings` | redirect → `/settings/preferences` | autenticado | — |
| `/settings/preferences` | `PreferencesPage` | `SettingsLayout` | Lazy |
| `/settings/integration` | `IntegrationSetupPage` | `SettingsLayout` | Lazy |
| `/settings/privacy` | `PrivacySettingsPage` | `SettingsLayout` | Lazy |
| `/account` | `AccountSettingsPage` | `SettingsLayout` | Lazy |
| `*` | `NotFoundRoute` | público/autenticado | Escolhe layout pela sessão |

Composição: `RootLayout`, `ProtectedRoute`, `RouteError`, `ThemeProvider`,
`providers.tsx` (React Query). `lazy-pages.ts` define os 19 chunks de página.

## Navegação (`client/src/components/layout/navigation.ts`)

5 grupos e 13 destinos:

| Grupo | Destinos |
| --- | --- |
| Visão geral | Dashboard |
| Meu dinheiro | Contas, Cartões, Transações |
| Planejar | Investimentos, Patrimônio, Metas |
| Organizar | Categorias, Reconciliação |
| Configurações | Preferências, Integração, Privacidade, Conta |

`AppShell` renderiza sidebar (desktop) e drawer modal (mobile) com a mesma
navegação, `ThemeMenu`, contadores de ação e `Brand`.

## Auth

| Item | Caminho | Observação |
| --- | --- | --- |
| API | `features/auth/api.ts` | `authApi` com register/login/logout/me/changePassword |
| Hook | `features/auth/hooks/useSession.ts` | Sessão atual |
| Páginas | `LoginPage`, `RegisterPage`, `AccountSettingsPage` | Login, cadastro, conta |
| Componentes | `FormErrorSummary`, `SessionExpiredBanner` | Erros e expiração |
| Regras | `validation.ts`, `redirect.ts` | Validação de formulário e retorno pós-login |
| Proteção | `app/ProtectedRoute.tsx` | Redireciona visitante |

Query keys usadas: `['accounts']`/`['dashboard-*']` via invalidação; chave de
sessão é local ao hook. Chamadas: `POST /auth/register`, `POST /auth/login`,
`POST /auth/logout`, `GET /auth/me`, `PUT /auth/password`.

Testes: `features/auth/__tests__/AuthFlow.test.tsx`,
`SessionExpiry.test.tsx`, `app/__tests__/App.test.tsx`,
`HomePage.a11y.test.tsx`, `layouts.test.tsx`.

Status: `implemented`.

## Settings

| Item | Caminho | Observação |
| --- | --- | --- |
| Shell | `features/settings/pages/SettingsLayout.tsx` | Sub-navegação de configurações |
| Nav | `features/settings/components/SettingsNav.tsx` | Preferências, Integração, Privacidade, Conta |
| Preferências | `features/settings/pages/PreferencesPage.tsx` | Tema e preferências locais (`lib/theme/preferences.ts`) |
| Integração | delega a `features/integration` | — |
| Privacidade | delega a `features/privacy` | — |

Testes: `features/settings/__tests__/Preferences.test.tsx`,
`components/layout/__tests__/AppShell.test.tsx`,
`lib/theme/__tests__/*`.

Status: `implemented`. `settings/integration` e `settings/privacy` reutilizam as
áreas correspondentes.

## Lacunas

- Não há rota de perfil separada de `/account`.
- Não há rota de orçamento/recorrência (ver busca).
- `auditRoutes.ts` cobre 27 rotas, incluindo 404 público e autenticado.
