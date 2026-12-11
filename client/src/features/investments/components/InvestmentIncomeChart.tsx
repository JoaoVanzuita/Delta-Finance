import { HIDDEN_VALUE_LABEL, useValueVisibility } from '@/features/dashboard/visibility'
import { Money } from '@/components/ui/v2'
import { cn } from '@/lib/cn'
import { formatMoney } from '@/lib/format'
import type { InvestmentIncome } from '@/lib/api/finance'

import { monthLabel } from '../format'

const MAX_HEIGHT = 64
const MIN_HEIGHT = 4

/** Mês por extenso curto: `out/2026` vira `out`; o celular mostra só a inicial. */
function shortMonth(month: string): string {
  return monthLabel(month).split('/')[0] ?? month
}

/**
 * Gráfico mensal de proventos, só informativo: 12 colunas fluidas, sem rolagem lateral e
 * sem controles. A legenda mostra o último mês; o total de cada mês está na lista abaixo.
 */
export function InvestmentIncomeChart({
  byMonth,
}: {
  readonly byMonth: InvestmentIncome['byMonth']
}) {
  const { hidden } = useValueVisibility()

  if (byMonth.length === 0) return null

  // A API não garante a ordem; o gráfico vai do mais antigo ao mais recente.
  const months = [...byMonth].sort((a, b) => a.month.localeCompare(b.month))
  const current = months[months.length - 1]!
  const peak = Math.max(1, ...months.map((month) => Math.abs(Number(month.amount)) || 0))

  return (
    <figure className="rounded-card bg-surface px-2 py-3">
      <figcaption className="px-2 pb-3 text-secondary text-ink-muted">
        {monthLabel(current.month)} · <Money value={current.amount} bare tone="income" />
      </figcaption>
      <div
        role="group"
        aria-label="Proventos por mês"
        className="grid grid-cols-12 items-end gap-1"
      >
        {months.map((month) => {
          const height = Math.max(
            MIN_HEIGHT,
            Math.round(((Math.abs(Number(month.amount)) || 0) / peak) * MAX_HEIGHT),
          )
          const active = month.month === current.month
          const value = hidden ? HIDDEN_VALUE_LABEL.toLowerCase() : formatMoney(month.amount, 'BRL')
          return (
            <div
              key={month.month}
              role="img"
              aria-label={`${monthLabel(month.month)}: ${value}`}
              className="flex min-w-0 flex-col items-center justify-end gap-1"
            >
              <span
                aria-hidden="true"
                style={{ height }}
                className={cn('block w-full max-w-9 rounded-md', active ? 'bg-income' : 'bg-line')}
              />
              <span aria-hidden="true" className="text-secondary text-ink-muted">
                <span className="sm:hidden">{shortMonth(month.month).charAt(0)}</span>
                <span className="hidden sm:inline">{shortMonth(month.month)}</span>
              </span>
            </div>
          )
        })}
      </div>
    </figure>
  )
}
