import { Link } from 'react-router'

import { CategoryIcon } from '@/features/categories/CategoryIcon'
import { useValueVisibility } from '@/features/dashboard/visibility'
import type { BudgetGroup } from '@/lib/api/finance'
import { cn } from '@/lib/cn'
import { formatMoney } from '@/lib/format'
import { transactionsPath } from '@/lib/transaction-links'

import { MeterBar } from '@/components/ui/v2'

export interface BudgetRowProps {
  readonly group: BudgetGroup
  readonly month: string
  /** Toque na linha inteira: abre o editor de limite com a categoria escolhida. */
  readonly onOpen: (group: BudgetGroup) => void
}

/** `R$ 180` quando os centavos são zero; `R$ 180,50` caso contrário. */
export function formatBrlCompact(value: string | number | null | undefined): string {
  if (value == null) return formatMoney(null)
  const text = typeof value === 'number' ? value.toFixed(2) : value
  const whole = /^-?\d+(\.0+)?$/.test(text)
  const digits = whole ? 0 : 2
  return formatMoney(text, 'BRL', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** Texto de valor que respeita "ocultar valores". */
export function useBrlText() {
  const { hidden } = useValueVisibility()
  return (value: string | number | null | undefined) =>
    hidden ? 'R$ ••••' : formatBrlCompact(value)
}

/**
 * Linha de uma categoria com um alvo só: a linha inteira abre o editor de limite. Com limite:
 * "R$ 320 de R$ 500" e "R$ 180 livre" (ou "R$ 40 acima"), com `MeterBar`. O Extrato do recorte
 * fica no editor ("Ver lançamentos").
 */
export function BudgetRow({ group, month, onOpen }: BudgetRowProps) {
  const text = useBrlText()
  const spent = group.spent == null ? null : Number(group.spent)
  const limit = group.limit == null ? null : Number(group.limit)
  const hasLimit = spent != null && limit != null
  const over = hasLimit && spent > limit
  const diff = hasLimit ? Math.abs(limit - spent).toFixed(2) : null

  const content = (
    <>
      <CategoryIcon id={group.categoryId ?? 'none'} name={group.categoryName} />
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span className="truncate text-copy text-ink">{group.categoryName}</span>
        <span className="truncate text-secondary text-ink-muted">
          {hasLimit
            ? `${text(group.spent)} de ${text(group.limit)}`
            : spent == null
              ? 'Indisponível'
              : 'Sem limite'}
        </span>
      </span>
      <span
        className={cn(
          'shrink-0 text-copy font-medium',
          hasLimit ? (over ? 'text-danger' : 'text-ink') : 'text-ink-muted',
        )}
      >
        {hasLimit
          ? `${text(diff)} ${over ? 'acima' : 'livre'}`
          : spent == null
            ? ''
            : text(group.spent)}
      </span>
    </>
  )
  const base =
    'flex min-h-11 w-full items-center gap-3 px-4 py-2.5 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus'

  return (
    <li className="list-none">
      {group.canSetLimit ? (
        <button type="button" onClick={() => onOpen(group)} className={base}>
          {content}
        </button>
      ) : (
        <Link
          to={transactionsPath({
            month,
            categoryId: group.scope === 'CATEGORY' ? group.categoryId : undefined,
            uncategorized: group.scope === 'UNCATEGORIZED',
          })}
          className={base}
        >
          {content}
        </Link>
      )}
      {hasLimit ? (
        <div className="px-4 pb-2.5">
          <MeterBar
            value={spent}
            max={limit}
            size="sm"
            label={`Uso do limite de ${group.categoryName}`}
          />
        </div>
      ) : null}
    </li>
  )
}
