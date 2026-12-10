import { Link } from 'react-router'

import { CategoryIcon } from '@/features/categories/CategoryIcon'
import type { BudgetGroup } from '@/lib/api/finance'
import { transactionsPath } from '@/lib/transaction-links'

import { MeterBar, Money } from '@/components/ui/v2'

export interface BudgetRowProps {
  readonly group: BudgetGroup
  readonly month: string
  /** Toque no valor do limite: abre o campo no lugar. */
  readonly onEditLimit: (group: BudgetGroup) => void
}

/**
 * Linha de uma categoria: nome, gasto e limite, com `MeterBar`. Tocar no nome abre o Extrato
 * filtrado (a composição é o próprio Extrato); tocar no limite edita no lugar.
 */
export function BudgetRow({ group, month, onEditLimit }: BudgetRowProps) {
  const spent = group.spent == null ? null : Number(group.spent)
  const limit = group.limit == null ? null : Number(group.limit)
  const over = spent != null && limit != null && spent > limit
  const entries = transactionsPath({
    month,
    categoryId: group.scope === 'CATEGORY' ? group.categoryId : undefined,
    uncategorized: group.scope === 'UNCATEGORIZED',
  })

  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <Link
        to={entries}
        aria-label={`Ver lançamentos de ${group.categoryName}`}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <CategoryIcon id={group.categoryId ?? 'none'} name={group.categoryName} />
        <span className="min-w-0 flex-1 truncate text-copy text-ink">{group.categoryName}</span>
      </Link>
      <div className="flex w-40 shrink-0 flex-col gap-1.5">
        <div className="flex items-baseline justify-end gap-1 text-copy">
          {spent == null ? (
            <span className="text-secondary text-ink-muted">Indisponível</span>
          ) : (
            <Money value={group.spent} bare hideCents tone={over ? 'danger' : 'ink'} />
          )}
          {limit != null && group.canSetLimit ? (
            <button
              type="button"
              onClick={() => onEditLimit(group)}
              aria-label={`Editar limite de ${group.categoryName}`}
              className="-my-3 min-h-11 min-w-11 text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {'/ '}
              <Money value={group.limit} bare hideCents tone="muted" />
            </button>
          ) : null}
          {limit == null && group.canSetLimit ? (
            <button
              type="button"
              onClick={() => onEditLimit(group)}
              aria-label={`Definir limite de ${group.categoryName}`}
              className="-my-3 min-h-11 text-primary text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Definir limite
            </button>
          ) : null}
        </div>
        {limit != null && spent != null ? (
          <MeterBar
            value={spent}
            max={limit}
            size="sm"
            label={`Uso do limite de ${group.categoryName}`}
          />
        ) : null}
      </div>
    </li>
  )
}
