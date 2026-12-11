import { useValueVisibility } from '@/features/dashboard/visibility'
import type { RecurringOccurrence } from '@/lib/api/finance'
import { formatDate } from '@/lib/format'

import { ListRow } from '@/components/ui/v2'

import { OCCURRENCE_STATES } from '../labels'

export interface OccurrenceRowProps {
  readonly occurrence: RecurringOccurrence
  readonly actionLabel?: string
  readonly onAction: (occurrence: RecurringOccurrence) => void
}

/** Uma linha de lista: nome, data e estado no subtítulo, quantia quando conhecida. */
export function OccurrenceRow({
  occurrence,
  actionLabel = 'Detalhes',
  onAction,
}: OccurrenceRowProps) {
  const { hidden, formatMoney, accessibleValue } = useValueVisibility()
  const date = formatDate(occurrence.expectedOn)
  const state = OCCURRENCE_STATES[occurrence.state]
  const amountText =
    occurrence.amount == null
      ? 'Valor em aberto'
      : hidden
        ? accessibleValue(formatMoney(occurrence.amount, occurrence.currency))
        : formatMoney(occurrence.amount, occurrence.currency)
  const origin =
    occurrence.state === 'MATCHED' && occurrence.matchOrigin
      ? occurrence.matchOrigin === 'AUTO'
        ? 'Associada automaticamente'
        : 'Associação sua'
      : null
  return (
    <ListRow
      title={occurrence.name}
      subtitle={
        <>
          <span className={occurrence.state === 'OVERDUE' ? 'text-attention' : undefined}>
            {state}
          </span>
          {' · '}
          <time dateTime={occurrence.expectedOn}>{date}</time>
          {origin ? (
            <>
              {' · '}
              <span>{origin}</span>
            </>
          ) : null}
        </>
      }
      value={<OccurrenceAmount occurrence={occurrence} />}
      onClick={() => onAction(occurrence)}
      chevron
      ariaLabel={`${actionLabel}: ${occurrence.name}, ${date}, ${state}, ${amountText}`}
    />
  )
}

export function OccurrenceAmount({ occurrence }: { readonly occurrence: RecurringOccurrence }) {
  const { hidden, formatMoney, accessibleValue } = useValueVisibility()
  if (occurrence.amount == null) {
    return <span className="text-copy text-ink-muted">Valor em aberto</span>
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
        <span className="block text-secondary text-ink-muted">Valor estimado</span>
      ) : null}
    </span>
  )
}
