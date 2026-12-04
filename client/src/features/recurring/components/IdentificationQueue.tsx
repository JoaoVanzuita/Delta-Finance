import type { RecurringOccurrence } from '@/lib/api/finance'

import { OPEN_STATES } from '../labels'
import { OccurrenceRow } from './OccurrenceRow'

/** Fila das previsões abertas do período; o título é o único rótulo coletivo. */
export function IdentificationQueue({
  occurrences,
  onSearch,
}: {
  readonly occurrences: readonly RecurringOccurrence[]
  readonly onSearch: (occurrence: RecurringOccurrence) => void
}) {
  const open = occurrences.filter((occurrence) => OPEN_STATES.has(occurrence.state))
  return (
    <section aria-labelledby="identification-title" className="space-y-3">
      <h2 id="identification-title" className="text-section-title font-semibold text-ink">
        Aguardando identificação
      </h2>
      {open.length === 0 ? (
        <p className="text-body-sm text-ink-muted">
          Nenhuma previsão aguarda o extrato neste período, então confira outro mês.
        </p>
      ) : (
        open.map((occurrence) => (
          <OccurrenceRow
            key={occurrence.id}
            occurrence={occurrence}
            actionLabel="Procurar no extrato"
            onAction={onSearch}
          />
        ))
      )}
    </section>
  )
}
