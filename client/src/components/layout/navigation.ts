import {
  ArrowLeftRight,
  Calculator,
  CalendarClock,
  CreditCard,
  GitCompareArrows,
  Landmark,
  LayoutDashboard,
  Palette,
  Plug,
  ShieldCheck,
  Tags,
  Target,
  TrendingUp,
  UserRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

import { readMonthPeriod } from '@/lib/month/useMonthParam'

const MONTH_DESTINATIONS = new Set([
  '/dashboard',
  '/transactions',
  '/budgets',
  '/recurring',
  '/cards',
])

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
}

export interface NavigationGroup {
  readonly label: string
  /** `admin` separa administração no fim da navegação. */
  readonly kind?: 'routine' | 'admin'
  readonly items: readonly NavigationItem[]
}

/**
 * Arquitetura da informação: cinco grupos e quinze destinos existentes.
 *
 * Rotina primeiro, administração ao final. Nenhuma URL é criada, removida ou renomeada.
 */
export const NAVIGATION_GROUPS: readonly NavigationGroup[] = [
  {
    label: 'Início',
    kind: 'routine',
    items: [{ to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    label: 'Movimentações',
    kind: 'routine',
    items: [
      { to: '/transactions', label: 'Transações', icon: ArrowLeftRight },
      { to: '/reconciliation', label: 'Reconciliação', icon: GitCompareArrows },
    ],
  },
  {
    label: 'Contas e cartões',
    kind: 'routine',
    items: [
      { to: '/accounts', label: 'Contas', icon: Wallet },
      { to: '/cards', label: 'Cartões', icon: CreditCard },
    ],
  },
  {
    label: 'Planejamento',
    kind: 'routine',
    items: [
      { to: '/goals', label: 'Metas', icon: Target },
      { to: '/budgets', label: 'Orçamento', icon: Calculator },
      { to: '/recurring', label: 'Previsões', icon: CalendarClock },
      { to: '/investments', label: 'Investimentos', icon: TrendingUp },
      { to: '/wealth', label: 'Patrimônio', icon: Landmark },
    ],
  },
  {
    label: 'Configurações',
    kind: 'admin',
    items: [
      { to: '/settings/integration', label: 'Instituições conectadas', icon: Plug },
      { to: '/categories', label: 'Categorias', icon: Tags },
      { to: '/settings/preferences', label: 'Preferências', icon: Palette },
      { to: '/settings/privacy', label: 'Privacidade', icon: ShieldCheck },
      { to: '/account', label: 'Conta', icon: UserRound },
    ],
  },
]

/**
 * Rota usada para localizar o destino ativo.
 *
 * Faturas permanecem no contexto do cartão, então `/invoices/:id` abre o grupo
 * “Contas e cartões” mesmo sem um item de menu próprio.
 */
export function navigationLookupPath(pathname: string): string {
  if (pathname === '/invoices' || pathname.startsWith('/invoices/')) {
    return '/cards'
  }
  return pathname
}

/** Grupo que contém a rota atual; usado para abrir o grupo certo no drawer mobile. */
/** Item ativo, incluindo o contexto de fatura que pertence a “Cartões”. */
export function isNavigationItemActive(item: NavigationItem, pathname: string): boolean {
  const lookup = navigationLookupPath(pathname)
  return item.end ? lookup === item.to : lookup === item.to || lookup.startsWith(`${item.to}/`)
}

export function activeGroupIndex(pathname: string): number {
  const lookup = navigationLookupPath(pathname)
  const index = NAVIGATION_GROUPS.findIndex((group) =>
    group.items.some((item) => lookup === item.to || lookup.startsWith(`${item.to}/`)),
  )
  return index >= 0 ? index : 0
}
