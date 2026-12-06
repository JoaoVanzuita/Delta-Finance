import {
  ArrowLeftRight,
  Calculator,
  LayoutDashboard,
  Settings,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

import { readMonthPeriod } from '@/lib/month/useMonthParam'

/**
 * Destinos que preservam o mês de referência ao navegar.
 *
 * O mês é lido da URL de origem com a mesma semântica de F09; filtros
 * específicos continuam pertencendo à respectiva tela.
 */
const MONTH_DESTINATIONS = new Set(['/dashboard', '/transactions', '/accounts', '/budgets'])

export function navigationHref(to: string, pathname: string, search: string): string {
  if (!MONTH_DESTINATIONS.has(to)) return to
  const surface =
    pathname === '/dashboard'
      ? 'dashboard'
      : pathname === '/transactions'
        ? 'transactions'
        : 'monthly'
  const { month } = readMonthPeriod(new URLSearchParams(search), surface)
  return `${to}?month=${month}`
}

export interface NavigationItem {
  readonly to: string
  readonly label: string
  readonly icon: LucideIcon
  readonly end?: boolean
  /** Destino administrativo: aparece apenas no menu do avatar. */
  readonly kind?: 'routine' | 'admin'
}

/**
 * Catálogo plano da navegação global.
 *
 * Cinco destinos de rotina, na ordem fixa da especificação, e Configurações no
 * menu do avatar. Rotas legadas continuam existindo e são associadas ao
 * destino correspondente pela matriz abaixo.
 */
export const NAVIGATION_ITEMS: readonly NavigationItem[] = [
  { to: '/dashboard', label: 'Início', icon: LayoutDashboard, end: true, kind: 'routine' },
  { to: '/transactions', label: 'Transações', icon: ArrowLeftRight, kind: 'routine' },
  { to: '/accounts', label: 'Contas e cartões', icon: Wallet, kind: 'routine' },
  { to: '/budgets', label: 'Planejamento', icon: Calculator, kind: 'routine' },
  { to: '/investments', label: 'Investimentos', icon: TrendingUp, kind: 'routine' },
  { to: '/settings', label: 'Configurações', icon: Settings, kind: 'admin' },
]

export const ROUTINE_NAVIGATION_ITEMS = NAVIGATION_ITEMS.filter((item) => item.kind !== 'admin')

export const ADMIN_NAVIGATION_ITEM = NAVIGATION_ITEMS.find((item) => item.kind === 'admin')

interface RouteMembership {
  readonly to: string
  readonly exact?: readonly string[]
  readonly prefix?: readonly string[]
}

/**
 * Matriz de pertencimento das rotas legadas.
 *
 * `/cards` e `/invoices/:id` continuam abrindo o detalhe específico, mas a
 * indicação de destino é “Contas e cartões”. Uma subrota administrativa abre a
 * área de Configurações no menu do avatar.
 */
const ROUTE_MEMBERSHIP: readonly RouteMembership[] = [
  { to: '/dashboard', exact: ['/dashboard'] },
  {
    to: '/transactions',
    prefix: ['/transactions', '/reconciliation'],
  },
  {
    to: '/accounts',
    prefix: ['/accounts', '/cards', '/invoices'],
  },
  {
    to: '/budgets',
    prefix: ['/budgets', '/recurring', '/goals'],
  },
  {
    to: '/investments',
    prefix: ['/investments', '/wealth'],
  },
  {
    to: '/settings',
    exact: ['/account'],
    prefix: ['/settings', '/categories'],
  },
]

function membershipFor(pathname: string): RouteMembership | undefined {
  return ROUTE_MEMBERSHIP.find(
    (membership) =>
      membership.exact?.includes(pathname) ||
      membership.prefix?.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)),
  )
}

/** Destino canônico que contém a rota atual. */
export function navigationDestination(pathname: string): NavigationItem | undefined {
  const to = membershipFor(pathname)?.to
  return NAVIGATION_ITEMS.find((item) => item.to === to)
}

/** Rota usada para localizar o item ativo; preserva compatibilidade com a API anterior. */
export function navigationLookupPath(pathname: string): string {
  return membershipFor(pathname)?.to ?? pathname
}

export function isNavigationItemActive(item: NavigationItem, pathname: string): boolean {
  return membershipFor(pathname)?.to === item.to
}

/** Indica se a rota atual pertence ao destino administrativo. */
export function isAdministrativeRoute(pathname: string): boolean {
  return membershipFor(pathname)?.to === '/settings'
}

/** Aba administrativa atual, usada para indicar o contexto em Configurações. */
export type SettingsSection =
  'instituicoes' | 'categorias' | 'preferencias' | 'privacidade' | 'conta'

export function settingsSectionFor(pathname: string): SettingsSection {
  if (pathname === '/categories' || pathname.startsWith('/categories/')) return 'categorias'
  if (pathname === '/settings/integration' || pathname.startsWith('/settings/integration/')) {
    return 'instituicoes'
  }
  if (pathname === '/settings/preferences') return 'preferencias'
  if (pathname === '/settings/privacy') return 'privacidade'
  if (pathname === '/account') return 'conta'
  return 'instituicoes'
}
