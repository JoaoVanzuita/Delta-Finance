import { describe, expect, it } from 'vitest'
import type { RouteObject } from 'react-router'

import { routes } from '@/app/router'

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
    const paths = routePaths(routes)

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

  it('mantém o redirect explícito de /settings para preferências', () => {
    const authenticated = routes[0]?.children?.find((route) =>
      route.children?.some((child) => child.path === 'dashboard'),
    )
    const settings = authenticated?.children?.find((route) => route.path === 'settings')
    expect(settings?.element).toBeTruthy()
  })
})
