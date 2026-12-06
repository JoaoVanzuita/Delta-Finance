import { useValueVisibility } from '@/features/dashboard/visibility'
import type { RecurringOccurrence } from '@/lib/api/finance'
import { formatDate } from '@/lib/format'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

import { OCCURRENCE_STATES } from '../labels'

export interface OccurrenceRowProps {
  readonly occurrence: RecurringOccurrence
  readonly actionLabel?: string
  readonly onAction: (occurrence: RecurringOccurrence) => void
}

/** Um nome, um estado, uma data e a quantia quando conhecida. */
export function OccurrenceRow({
  occurrence,
  actionLabel = 'Detalhes',
  onAction,
}: OccurrenceRowProps) {
  const date = formatDate(occurrence.expectedOn)
  return (
    <article
      aria-label={`${occurrence.name}, ${date}`}
      className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface p-4"
    >
      <div className="min-w-0">
        <h3 className="truncate text-body font-semibold text-ink">{occurrence.name}</h3>
        <p className="mt-0.5 text-body-sm text-ink-muted">
          <time dateTime={occurrence.expectedOn}>{date}</time>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <OccurrenceAmount occurrence={occurrence} />
        <Badge variant={occurrence.state === 'MATCHED' ? 'income' : 'neutral'}>
          {OCCURRENCE_STATES[occurrence.state]}
        </Badge>
        {occurrence.state === 'MATCHED' && occurrence.matchOrigin ? (
          <Badge variant={occurrence.matchOrigin === 'AUTO' ? 'info' : 'neutral'}>
            {occurrence.matchOrigin === 'AUTO' ? 'Associada automaticamente' : 'Associação sua'}
          </Badge>
        ) : null}
        <Button
          type="button"
          variant="secondary"
          className="min-h-11"
          onClick={() => onAction(occurrence)}
          aria-label={`${actionLabel}: ${occurrence.name}, ${date}`}
        >
          {actionLabel}
        </Button>
      </div>
    </article>
  )
}

export function OccurrenceAmount({ occurrence }: { readonly occurrence: RecurringOccurrence }) {
  const { hidden, formatMoney, accessibleValue } = useValueVisibility()
  if (occurrence.amount == null) {
    return <span className="text-body-sm text-ink-muted">Valor em aberto</span>
  }
  const text = formatMoney(occurrence.amount, occurrence.currency)
  return (
    <span className="text-right">
      <span
        className="block text-body font-semibold text-ink"
        aria-label={hidden ? accessibleValue(text) : undefined}
      >
        {text}
      </span>
      {occurrence.amountMode === 'VARIABLE' ? (
        <span className="block text-caption text-ink-muted">Valor estimado</span>
      ) : null}
    </span>
  )
}
