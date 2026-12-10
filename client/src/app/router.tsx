import { createBrowserRouter, type RouteObject } from 'react-router'

import { PublicLayout } from '@/components/layout/PublicLayout'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { RegisterPage } from '@/features/auth/pages/RegisterPage'
import { SettingsLayout } from '@/features/settings/pages/SettingsLayout'

import { devRoutes } from './dev-routes'
import { AuthenticatedLayout, HomeRoute, NotFoundRoute } from './layouts'
import {
  AccountDetailPage,
  AccountSettingsPage,
  BudgetsPage,
  RecurringPage,
  CardDetailPage,
  CategoriesPage,
  CategorizationRulesPage,
  ConnectionOnboardingPage,
  HomePage,
  GoalsPage,
  IntegrationSetupPage,
  InvestmentsPage,
  ManualAccountPage,
  ManualEntryPage,
  PreferencesPage,
  PrivacySettingsPage,
  SettingsPage,
  TransactionsPage,
  WealthPage,
} from './lazy-pages'
import { RootLayout } from './RootLayout'
import { RouteError } from './RouteError'
import {
  CardInvoicesRedirect,
  InvoiceLegacyRedirect,
  ReconciliationRedirect,
} from './legacy-redirects'
import { AccountsRedirect, CardsRedirect, PlanningLayout, WealthLayout } from './section-layouts'

/**
 * Tabela de rotas.
 *
 * - layout público: Home, login e cadastro, sem sidebar autenticada;
 * - layout autenticado: AppShell + proteção de sessão;
 * - Planejar agrupa páginas em uma só tela; Patrimônio (033) é o destino único de contas,
 *   cartões, investimentos e bens, sem abas;
 * - Configurações reúne as cinco seções administrativas;
 * - `/_ds` (galeria do design system) só existe em desenvolvimento;
 * - 404 escolhe o layout conforme o estado da sessão.
 *
 * Nenhuma URL existente foi removida. `/accounts` e `/cards` redirecionam para a âncora da
 * seção em `/wealth` preservando a busca; `/settings` passa a ser o índice das
 * seções em vez de redirecionar para Preferências.
 */
export const routes: RouteObject[] = [
  {
    path: '/',
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [
      {
        element: <PublicLayout />,
        children: [
          { index: true, element: <HomeRoute /> },
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
        ],
      },
      {
        element: <AuthenticatedLayout />,
        children: [
          { path: 'dashboard', element: <HomePage /> },
          { path: 'transactions', element: <TransactionsPage /> },
          { path: 'transactions/new', element: <ManualEntryPage /> },
          { path: 'accounts/new', element: <ManualAccountPage /> },
          { path: 'accounts/:id', element: <AccountDetailPage /> },
          { path: 'accounts/:id/edit', element: <ManualAccountPage /> },
          { path: 'accounts', element: <AccountsRedirect /> },
          { path: 'cards', element: <CardsRedirect /> },
          { path: 'cards/:accountId', element: <CardDetailPage /> },
          // Endereços antigos continuam válidos como adaptadores para a página mensal.
          { path: 'cards/:accountId/invoices', element: <CardInvoicesRedirect /> },
          { path: 'invoices/:id', element: <InvoiceLegacyRedirect /> },
          {
            element: <PlanningLayout />,
            children: [
              { path: 'budgets', element: <BudgetsPage /> },
              { path: 'recurring', element: <RecurringPage /> },
              { path: 'goals', element: <GoalsPage /> },
            ],
          },
          {
            element: <WealthLayout />,
            children: [
              { path: 'investments', element: <InvestmentsPage /> },
              { path: 'wealth', element: <WealthPage /> },
            ],
          },
          {
            element: <SettingsLayout />,
            children: [
              { path: 'settings', element: <SettingsPage /> },
              { path: 'settings/preferences', element: <PreferencesPage /> },
              { path: 'settings/integration', element: <IntegrationSetupPage /> },
              {
                path: 'settings/integration/connect',
                element: <ConnectionOnboardingPage />,
              },
              { path: 'settings/privacy', element: <PrivacySettingsPage /> },
              { path: 'categories', element: <CategoriesPage /> },
              { path: 'categories/rules', element: <CategorizationRulesPage /> },
              { path: 'account', element: <AccountSettingsPage /> },
            ],
          },
          {
            path: 'reconciliation',
            element: <ReconciliationRedirect />,
          },
        ],
      },
      ...devRoutes,
      { path: '*', element: <NotFoundRoute /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
