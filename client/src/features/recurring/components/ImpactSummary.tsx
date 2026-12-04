import { useValueVisibility } from '@/features/dashboard/visibility'
import type { RecurringImpact } from '@/lib/api/finance'
import { plural } from '@/lib/format'

import { monthScope, openLabel } from '../labels'

const occurrences = (count: number) => plural(count, 'ocorrência', 'ocorrências')

/** Antes → depois do mês inteiro; quantia desconhecida nunca vira zero. */
export function ImpactSummary({
  impact,
  settled = false,
}: {
  readonly impact: RecurringImpact
  /** Depois da decisão só o restante é relevante. */
  readonly settled?: boolean
}) {
  const { formatMoney } = useValueVisibility()
  const money = (value: string) => formatMoney(value, impact.currency)
  const { before, after, difference } = impact
  const unchanged = before.knownAmount === after.knownAmount
  const amount = settled
    ? after.knownAmount && money(after.knownAmount)
    : unchanged
      ? after.knownAmount && money(after.knownAmount)
      : before.knownAmount && after.knownAmount
        ? `${money(before.knownAmount)} → ${money(after.knownAmount)}`
        : after.knownAmount && money(after.knownAmount)
  const showCounts = !settled && (unchanged || before.partial !== after.partial)

  return (
    <div className="rounded-card border border-line bg-surface-muted p-3 text-body-sm">
      <p className="font-semibold text-ink">{monthScope(impact.month)}</p>
      {amount ? (
        <p className="text-ink">
          <span className="text-ink-muted">{openLabel(impact.direction)}</span>{' '}
          <span className="font-semibold">{amount}</span>
          {after.partial ? <span className="ml-2 text-ink-muted">Total parcial</span> : null}
        </p>
      ) : null}
      {showCounts ? (
        <p className="text-ink-muted">
          {occurrences(before.openCount)} → {occurrences(after.openCount)}
        </p>
      ) : null}
      {!settled && difference && difference.relation !== 'EQUAL' ? (
        <p className="text-ink">
          {money(difference.magnitude)} a {difference.relation === 'LOWER' ? 'menos' : 'mais'} que o
          previsto
        </p>
      ) : null}
    </div>
  )
}
