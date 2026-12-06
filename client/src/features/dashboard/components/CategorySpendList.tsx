import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'

import type { DashboardCategory, DashboardFilters } from '@/features/dashboard/api'
import { categoryDisplayName } from '@/features/dashboard/format'
import { MoneyText, useValueVisibility } from '@/features/dashboard/visibility'
import { CARD_UNDETAILED_CATEGORY_ID, CARD_UNDETAILED_CATEGORY_NAME } from '@/lib/labels'
import { cn } from '@/lib/cn'

const UNCATEGORIZED_ID = '00000000-0000-0000-0000-000000000000'

interface CategorySpendListProps {
  readonly categories: readonly DashboardCategory[]
  readonly month: string
  readonly monthly: boolean
  readonly periodStart: string
  readonly periodEnd: string
  readonly filters: DashboardFilters
  readonly coverage?: 'COMPLETE' | 'PARTIAL' | 'UNKNOWN' | null
  readonly onOpenMultiAccount: (category: DashboardCategory) => void
}

function nameOf(category: DashboardCategory): string {
  if (category.categoryId === CARD_UNDETAILED_CATEGORY_ID) return CARD_UNDETAILED_CATEGORY_NAME
  return categoryDisplayName(category.categoryName, 'EXPENSE')
}

function sorted(categories: readonly DashboardCategory[]): DashboardCategory[] {
  return [...categories].sort((left, right) => {
    const difference = Number(right.amount) - Number(left.amount)
    return difference !== 0 ? difference : nameOf(left).localeCompare(nameOf(right), 'pt-BR')
  })
}

/**
 * Gastos do mês por categoria, em lista ordenada com barra horizontal.
 *
 * A largura da barra é apenas desenho; o valor vem do servidor. Uma conta é reproduzida na URL;
 * várias contas não cabem no filtro da lista e abrem o detalhe local do recorte.
 */
export function CategorySpendList({
  categories,
  month,
  monthly,
  periodStart,
  periodEnd,
  filters,
  coverage,
  onOpenMultiAccount,
}: CategorySpendListProps) {
  const { hidden } = useValueVisibility()
  const items = sorted(categories)
  const highest = Math.max(...items.map((category) => Number(category.amount)), 0)
  const accountIds = filters.accountIds ?? []
  const multipleAccounts = accountIds.length > 1

  function hrefFor(category: DashboardCategory): string | null {
    if (multipleAccounts) return null
    const params = new URLSearchParams()
    if (monthly) {
      params.set('month', month)
    } else {
      params.set('from', periodStart)
      params.set('to', periodEnd)
    }
    if (category.categoryId === CARD_UNDETAILED_CATEGORY_ID) {
      params.set('categoryId', CARD_UNDETAILED_CATEGORY_ID)
    } else if (category.categoryId === UNCATEGORIZED_ID) {
      params.set('uncategorized', 'true')
    } else {
      params.set('categoryId', category.categoryId)
    }
    if (accountIds.length === 1 && accountIds[0]) params.set('accountId', accountIds[0])
    if (filters.type) params.set('type', filters.type)
    if (filters.origin) params.set('origin', filters.origin)
    if (filters.minAmount) params.set('minAmount', filters.minAmount)
    if (filters.maxAmount) params.set('maxAmount', filters.maxAmount)
    return `/transactions?${params.toString()}`
  }

  const monthLinkLabel = multipleAccounts
    ? 'Ver transações de todas as contas'
    : monthly
      ? 'Ver transações do mês'
      : 'Ver transações do período'

  const monthHref = (() => {
    const params = new URLSearchParams()
    if (monthly) {
      params.set('month', month)
    } else {
      params.set('from', periodStart)
      params.set('to', periodEnd)
    }
    if (accountIds.length === 1 && accountIds[0]) params.set('accountId', accountIds[0])
    if (filters.type) params.set('type', filters.type)
    if (filters.origin) params.set('origin', filters.origin)
    if (filters.minAmount) params.set('minAmount', filters.minAmount)
    if (filters.maxAmount) params.set('maxAmount', filters.maxAmount)
    return `/transactions?${params.toString()}`
  })()

  if (items.length === 0) {
    return (
      <section
        data-dashboard-block="category-spend"
        aria-labelledby="category-spend-heading"
        className="space-y-3"
      >
        <h2 id="category-spend-heading" className="text-section-title font-semibold text-ink">
          Gastos por categoria
        </h2>
        <p className="rounded-card border border-dashed border-line-strong bg-surface-muted p-4 text-body-sm text-ink-muted">
          {coverage === 'UNKNOWN'
            ? 'As despesas por categoria não estão disponíveis para este período.'
            : 'Não há despesas por categoria neste período. Se houve entradas, elas aparecem no resultado acima.'}
        </p>
        <Link
          to={monthHref}
          className="inline-flex min-h-11 items-center gap-1 font-semibold text-action underline underline-offset-4"
        >
          {monthLinkLabel}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </section>
    )
  }

  return (
    <section
      data-dashboard-block="category-spend"
      aria-labelledby="category-spend-heading"
      className="space-y-3"
    >
      <h2 id="category-spend-heading" className="text-section-title font-semibold text-ink">
        Gastos por categoria
      </h2>
      <ul className="divide-y divide-line rounded-panel border border-line bg-surface">
        {items.map((category) => {
          const href = hrefFor(category)
          const wide = !hidden && highest > 0 ? (Number(category.amount) / highest) * 100 : 0
          const content = (
            <>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-body-sm font-medium text-ink">
                    {nameOf(category)}
                  </span>
                  <MoneyText
                    value={category.amount}
                    className="numeric shrink-0 text-body-sm font-semibold text-ink"
                  />
                </span>
                <span aria-hidden="true" className="mt-1 block h-1.5 rounded-pill bg-surface-muted">
                  <span
                    className={cn('block h-full rounded-pill bg-expense/70')}
                    style={{ width: `${wide}%` }}
                  />
                </span>
                {category.categoryId === CARD_UNDETAILED_CATEGORY_ID ? (
                  <span className="mt-1 block text-caption text-ink-muted">
                    Fatura do banco sem compras individuais para listar.
                  </span>
                ) : null}
              </span>
              <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-ink-muted" />
            </>
          )
          return (
            <li key={category.categoryId}>
              {href ? (
                <Link
                  to={href}
                  className="flex min-h-16 items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
                >
                  {content}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenMultiAccount(category)}
                  className="flex min-h-16 w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
                >
                  {content}
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <Link
        to={monthHref}
        className="inline-flex min-h-11 items-center gap-1 font-semibold text-action underline underline-offset-4"
      >
        {monthLinkLabel}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </section>
  )
}
