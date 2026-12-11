import type { RecurringOccurrence } from '@/lib/api/finance'

import { ListSection } from '@/components/ui/v2'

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
    <ListSection
      title="Aguardando identificação"
      empty="Nenhuma previsão aguarda o extrato neste período, então confira outro mês."
    >
      {open.map((occurrence) => (
        <OccurrenceRow
          key={occurrence.id}
          occurrence={occurrence}
          actionLabel="Procurar no extrato"
          onAction={onSearch}
        />
      ))}
    </ListSection>
  )
}
