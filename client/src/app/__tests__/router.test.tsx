import { describe, expect, it } from 'vitest'
import { matchRoutes, type RouteObject } from 'react-router'

import { routes } from '@/app/router'
import {
  CardInvoicesRedirect,
  InvoiceLegacyRedirect,
  ReconciliationRedirect,
} from '@/app/legacy-redirects'
import { navigationDestination, ROUTINE_NAVIGATION_ITEMS } from '@/components/layout/navigation'

/** Achata folhas de rota (index, path final e wildcard) sem perder as 29 entradas atuais. */
function routePaths(routeList: readonly RouteObject[], parentPath = ''): string[] {
  const result: string[] = []
  for (const route of routeList) {
    const isRoot = route.path === '/' && parentPath === ''
    if (route.path === '*') {
      result.push('*')
      continue
    }
    const path = route.path
      ? route.path.startsWith('/')
        ? route.path
        : `${parentPath}/${route.path}`.replace(/\/+/g, '/')
      : parentPath
    if (route.index) {
      result.push(`${parentPath || '/'}`)
      continue
    }
    if (route.children && route.children.length > 0) {
      result.push(...routePaths(route.children, isRoot ? '' : path))
      continue
    }
    if (route.path) {
      result.push(path)
    }
  }
  return result
}

describe('tabela de rotas', () => {
  it('preserva as 28 entradas atuais, incluindo públicas, contextuais e 404', () => {
    // `/_ds` é rota só de desenvolvimento (ver dev-routes.tsx) e não conta como produto.
    const paths = routePaths(routes).filter((path) => path !== '/_ds')

    expect(paths).toHaveLength(29)
    expect(paths).toEqual(
      expect.arrayContaining([
        '/',
        '/login',
        '/register',
        '/dashboard',
        '/budgets',
        '/recurring',
        '/accounts',
        '/accounts/new',
        '/accounts/:id',
        '/accounts/:id/edit',
        '/cards',
        '/cards/:accountId',
        '/cards/:accountId/invoices',
        '/invoices/:id',
        '/transactions',
        '/transactions/new',
        '/categories',
        '/categories/rules',
        '/reconciliation',
        '/investments',
        '/wealth',
        '/goals',
        '/settings',
        '/settings/preferences',
        '/settings/integration',
        '/settings/integration/connect',
        '/settings/privacy',
        '/account',
        '*',
      ]),
    )
    expect(new Set(paths).size).toBe(paths.length)
  })

  it('resolve o atalho instalado /dashboard?new=1 na rota existente do Início', () => {
    const matched = matchRoutes(routes, '/dashboard?new=1')
    expect(matched).not.toBeNull()
    expect(matched?.at(-1)?.route.path).toBe('dashboard')
  })

  it('mantém /settings como índice das seções administrativas', () => {
    const authenticated = routes[0]?.children?.find((route) =>
      route.children?.some((child) => child.path === 'dashboard'),
    )
    const settingsSection = authenticated?.children?.find((route) =>
      route.children?.some((child) => child.path === 'settings'),
    )
    const settings = settingsSection?.children?.find((route) => route.path === 'settings')
    expect(settings?.element).toBeTruthy()
    expect(settings?.index).not.toBe(true)
  })

  it('resolve todos os caminhos do contrato para o destino pai correto', () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ['/dashboard', 'Início'],
      ['/transactions', 'Transações'],
      ['/transactions/new', 'Transações'],
      ['/reconciliation', 'Transações'],
      ['/accounts', 'Contas e cartões'],
      ['/accounts/new', 'Contas e cartões'],
      ['/accounts/acc-1', 'Contas e cartões'],
      ['/accounts/acc-1/edit', 'Contas e cartões'],
      ['/cards', 'Contas e cartões'],
      ['/cards/acc-card', 'Contas e cartões'],
      ['/cards/acc-card/invoices', 'Contas e cartões'],
      ['/invoices/inv-1', 'Contas e cartões'],
      ['/budgets', 'Planejamento'],
      ['/recurring', 'Planejamento'],
      ['/goals', 'Planejamento'],
      ['/investments', 'Investimentos'],
      ['/wealth', 'Investimentos'],
      ['/settings', 'Configurações'],
      ['/settings/integration', 'Configurações'],
      ['/settings/integration/connect', 'Configurações'],
      ['/categories', 'Configurações'],
      ['/categories/rules', 'Configurações'],
      ['/settings/preferences', 'Configurações'],
      ['/settings/privacy', 'Configurações'],
      ['/account', 'Configurações'],
    ]

    for (const [pathname, destination] of cases) {
      expect(matchRoutes(routes, pathname), pathname).not.toBeNull()
      expect(navigationDestination(pathname)?.label, pathname).toBe(destination)
    }
  })

  it('mantém as cinco rotas de rotina na ordem fixa do catálogo', () => {
    expect(ROUTINE_NAVIGATION_ITEMS.map((item) => item.to)).toEqual([
      '/dashboard',
      '/transactions',
      '/accounts',
      '/budgets',
      '/investments',
    ])
  })

  it('serve os endereços antigos por adaptadores, sem tela própria', () => {
    const authenticated = routes[0]?.children?.find((route) =>
      route.children?.some((child) => child.path === 'dashboard'),
    )
    const elementType = (path: string) =>
      (
        authenticated?.children?.find((route) => route.path === path)?.element as {
          type?: unknown
        } | null
      )?.type

    expect(elementType('reconciliation')).toBe(ReconciliationRedirect)
    expect(elementType('cards/:accountId/invoices')).toBe(CardInvoicesRedirect)
    expect(elementType('invoices/:id')).toBe(InvoiceLegacyRedirect)
  })

  it('preserva rotas públicas e página de endereço desconhecido', () => {
    for (const pathname of ['/', '/login', '/register']) {
      expect(matchRoutes(routes, pathname), pathname).not.toBeNull()
      expect(navigationDestination(pathname), pathname).toBeUndefined()
    }
    expect(matchRoutes(routes, '/rota-inexistente')?.at(-1)?.route.path).toBe('*')
  })
})
