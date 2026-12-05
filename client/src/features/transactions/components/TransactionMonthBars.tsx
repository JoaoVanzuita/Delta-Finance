import { useValueVisibility, HIDDEN_VALUE_LABEL } from '@/features/dashboard/visibility'
import type { TransactionSummary } from '@/lib/api/finance'
import { cn } from '@/lib/cn'
import { formatMonthKeyShort, formatMonthShort } from '@/lib/format'

interface TransactionMonthBarsProps {
  /** Do mais antigo ao mais recente; o último é o mês de referência. */
  readonly months: TransactionSummary['months']
  readonly onSelectMonth: (from: string, to: string) => void
}

/** Saídas dos últimos meses do recorte; a altura serve só ao desenho. */
export function TransactionMonthBars({ months, onSelectMonth }: TransactionMonthBarsProps) {
  const { hidden, formatMoney } = useValueVisibility()
  const highest = Math.max(...months.map((month) => Number(month.expenses)), 0)

  return (
    <ul
      aria-label="Saídas por mês"
      className="grid grid-cols-6 gap-1 rounded-panel border border-line bg-surface p-3 sm:grid-cols-12"
    >
      {months.map((month, index) => {
        const current = index === months.length - 1
        const value = hidden ? HIDDEN_VALUE_LABEL : formatMoney(month.expenses)
        return (
          <li key={month.month} className="min-w-0">
            <button
              type="button"
              aria-current={current ? 'date' : undefined}
              aria-label={`${formatMonthKeyShort(month.month)}: ${value}`}
              onClick={() => onSelectMonth(...monthRange(month.month))}
              className="flex min-h-11 w-full flex-col items-center gap-1 rounded-control p-1 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <span aria-hidden="true" className="flex h-12 w-full items-end justify-center">
                {!hidden && highest > 0 ? (
                  <span
                    className={cn(
                      'w-full max-w-5 rounded-sm',
                      current ? 'bg-expense' : 'bg-line-strong',
                    )}
                    style={{
                      height: `${(Math.max(Number(month.expenses), 0) / highest) * 100}%`,
                    }}
                  />
                ) : null}
              </span>
              <span
                className={cn('text-caption', current ? 'font-bold text-ink' : 'text-ink-muted')}
              >
                {formatMonthShort(month.month)}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** Primeiro e último dia do mês civil AAAA-MM. */
function monthRange(key: string): [string, string] {
  const [year = 0, month = 1] = key.split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return [`${key}-01`, `${key}-${String(lastDay).padStart(2, '0')}`]
}
