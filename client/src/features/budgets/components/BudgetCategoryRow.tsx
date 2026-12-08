import { Link } from 'react-router'

import type { BudgetGroup } from '@/lib/api/finance'
import { formatMoney, formatPercent, plural } from '@/lib/format'
import { transactionsPath } from '@/lib/transaction-links'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'

export interface BudgetCategoryRowProps {
  readonly group: BudgetGroup
  /** Mês de referência, preservado no link para Transações. */
  readonly month: string
  readonly onEdit: (group: BudgetGroup) => void
}

const BAND_LABELS: Record<string, string> = {
  NEAR: 'Perto do limite',
  REACHED: 'Limite atingido',
  EXCEEDED: 'Acima do limite',
}

/** Linha compacta de uma categoria; um único fato por lugar e sem explicar o mesmo valor duas vezes. */
export function BudgetCategoryRow({ group, month, onEdit }: BudgetCategoryRowProps) {
  const hasLimit = group.limit != null
  const spent = group.spent == null ? null : formatMoney(group.spent)
  const limit = group.limit == null ? null : formatMoney(group.limit)
  const remaining = group.remaining == null ? null : formatMoney(group.remaining.replace(/^-/, ''))
  const isExceeded = group.band === 'EXCEEDED'
  const percentage = group.percentage == null ? null : Number(group.percentage)
  const barWidth = percentage == null ? 0 : Math.min(100, Math.max(0, percentage))
  const actionLabel = hasLimit ? 'Editar limite' : 'Definir limite'
  const accessibleTarget = group.scope === 'GENERAL' ? 'do mês inteiro' : `de ${group.categoryName}`
  // A composição do Orçamento é a própria lista de Transações do recorte: um caminho só.
  const slice = {
    month,
    categoryId: group.scope === 'CATEGORY' ? group.categoryId : undefined,
    uncategorized: group.scope === 'UNCATEGORIZED',
  }
  const entriesHref = transactionsPath(slice)
  const exclusionsHref = transactionsPath({ ...slice, excludedFromAnalysis: true })

  return (
    <article className="rounded-card border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-body font-semibold text-ink">{group.categoryName}</h3>
          <p className="mt-0.5 text-body-sm text-ink-muted">
            {spent == null ? 'Gasto indisponível' : `Gasto ${spent}`}
            {limit != null ? ` · Limite ${limit}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {group.band && BAND_LABELS[group.band] && !isExceeded ? (
            <Badge variant={group.band === 'NEAR' ? 'warning' : 'expense'}>
              {BAND_LABELS[group.band]}
            </Badge>
          ) : null}
          {group.canSetLimit ? (
            <Button
              type="button"
              size="sm"
              variant={hasLimit ? 'secondary' : 'primary'}
              onClick={() => onEdit(group)}
              aria-label={`${actionLabel} ${accessibleTarget}`}
            >
              {actionLabel}
            </Button>
          ) : null}
        </div>
      </div>

      {hasLimit && group.spent != null ? (
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-body-sm">
            <span className="text-ink-muted">
              {percentage != null ? `${formatPercent(group.percentage)} do limite` : 'Limite'}
            </span>
            {isExceeded ? (
              <span className="font-semibold text-expense">
                Acima do limite {remaining == null ? '' : remaining}
              </span>
            ) : remaining != null ? (
              <span className="text-ink">
                Restante <span className="numeric font-semibold">{remaining}</span>
              </span>
            ) : null}
          </div>
          <div
            role="progressbar"
            aria-label={`Uso do limite ${accessibleTarget}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={barWidth}
            aria-valuetext={
              percentage == null
                ? 'Percentual indisponível'
                : `${formatPercent(group.percentage)} do limite`
            }
            className="h-2 overflow-hidden rounded-pill bg-surface-muted"
          >
            <div
              aria-hidden="true"
              className={[
                'h-full rounded-pill',
                isExceeded ? 'bg-expense' : group.band === 'NEAR' ? 'bg-warning' : 'bg-primary',
              ].join(' ')}
              style={{ width: `${barWidth}%` }}
            />
          </div>
        </div>
      ) : null}

      {group.spent != null ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Link
            to={entriesHref}
            className={buttonVariants({ size: 'sm', variant: 'ghost' })}
            aria-label={`Ver lançamentos ${accessibleTarget}`}
          >
            Ver lançamentos
          </Link>
          {group.excludedCount != null && group.excludedCount > 0 ? (
            <Link
              to={exclusionsHref}
              className={buttonVariants({ size: 'sm', variant: 'ghost' })}
              aria-label={`${plural(group.excludedCount, 'lançamento fora do gasto', 'lançamentos fora do gasto')} ${accessibleTarget}`}
            >
              {plural(group.excludedCount, 'lançamento fora do gasto', 'lançamentos fora do gasto')}
            </Link>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}
