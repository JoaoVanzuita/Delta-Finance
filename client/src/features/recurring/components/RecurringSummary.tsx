import { useValueVisibility } from '@/features/dashboard/visibility'
import type { RecurringSummary as Summary } from '@/lib/api/finance'

import { monthScope, openLabel } from '../labels'

/** Totais do mês inteiro; somas totalmente desconhecidas não aparecem. */
export function RecurringSummary({ summary }: { readonly summary: Summary }) {
  const { hidden, formatMoney, accessibleValue } = useValueVisibility()
  const groups = summary.groups.filter((group) => group.knownAmount != null)
  if (groups.length === 0) return null
  const month = summary.period.slice(0, 7)

  return (
    <section
      aria-labelledby="recurring-summary-title"
      className="rounded-card border border-line bg-surface p-4"
    >
      <h2 id="recurring-summary-title" className="text-body font-semibold text-ink">
        {monthScope(month)}
      </h2>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        {groups.map((group) => {
          const text = formatMoney(group.knownAmount, group.currency)
          return (
            <div key={`${group.direction}-${group.currency}`}>
              <dt className="text-body-sm text-ink-muted">{openLabel(group.direction)}</dt>
              <dd>
                <span
                  className="text-section-title font-semibold text-ink"
                  aria-label={hidden ? accessibleValue(text) : undefined}
                >
                  {text}
                </span>
                {group.partial ? (
                  <span className="ml-2 text-caption text-ink-muted">Total parcial</span>
                ) : null}
              </dd>
            </div>
          )
        })}
      </dl>
    </section>
  )
}
