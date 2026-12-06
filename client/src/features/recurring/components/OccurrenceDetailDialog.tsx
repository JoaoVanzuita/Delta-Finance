import { useQuery } from '@tanstack/react-query'

import { recurringApi, type RecurringImpact } from '@/lib/api/finance'
import { formatDate, formatDateTime } from '@/lib/format'
import { queryKeys } from '@/lib/query-keys'

import { Badge } from '@/components/ui/badge'
import { Dialog } from '@/components/ui/dialog'

import { OCCURRENCE_STATES } from '../labels'
import { AgendaFeedback } from './AgendaFeedback'
import { HistoryList } from './HistoryList'
import { MatchResult } from './MatchResult'
import { OccurrenceActions } from './OccurrenceActions'
import { OccurrenceAmount } from './OccurrenceRow'

export interface OccurrenceDetailDialogProps {
  readonly occurrenceId: string
  readonly impact?: RecurringImpact | null
  readonly onImpact: (impact: RecurringImpact) => void
  readonly onSearch: () => void
  readonly onClose: () => void
  readonly onSourcePurged: () => void
}

export function OccurrenceDetailDialog({
  occurrenceId,
  impact,
  onImpact,
  onSearch,
  onClose,
  onSourcePurged,
}: OccurrenceDetailDialogProps) {
  const query = useQuery({
    queryKey: queryKeys.recurringOccurrence(occurrenceId),
    queryFn: () => recurringApi.occurrence(occurrenceId),
  })
  const detail = query.data
  const occurrence = detail?.occurrence
  const extract = detail?.extract

  return (
    <Dialog open onClose={onClose} title={occurrence?.name ?? 'Conta fixa'}>
      <div className="space-y-4">
        <AgendaFeedback
          loading={query.isPending}
          error={query.error}
          updateFailed={extract?.updateFailed}
          onRetry={() => void query.refetch()}
        />
        {detail && occurrence ? (
          <>
            <section aria-label="Conta fixa" className="space-y-1 text-body-sm">
              <div className="flex flex-wrap items-center gap-3">
                <Badge variant={occurrence.state === 'MATCHED' ? 'income' : 'neutral'}>
                  {OCCURRENCE_STATES[occurrence.state]}
                </Badge>
                <time dateTime={occurrence.expectedOn}>{formatDate(occurrence.expectedOn)}</time>
                {occurrence.state === 'MATCHED' ? null : (
                  <OccurrenceAmount occurrence={occurrence} />
                )}
              </div>
              <p className="text-ink-muted">
                {[occurrence.account?.name, occurrence.category?.name].filter(Boolean).join(' · ')}
              </p>
            </section>
            {occurrence.state === 'MATCHED' ? (
              <MatchResult transaction={detail.transaction} impact={impact} />
            ) : null}
            <OccurrenceActions
              occurrence={occurrence}
              match={detail.match}
              returnsToAgendaOnUndo={detail.returnsToAgendaOnUndo}
              onSearch={onSearch}
              onDone={onImpact}
              onSourcePurged={onSourcePurged}
            />
            {extract ? (
              <details className="text-body-sm text-ink-muted">
                <summary className="min-h-11 cursor-pointer py-2">Origem e atualização</summary>
                <p>{extract.origin === 'MANUAL' ? 'Registro manual' : 'Extrato'}</p>
                {extract.lastUpdatedAt ? (
                  <p>Última atualização: {formatDateTime(extract.lastUpdatedAt)}</p>
                ) : null}
                {extract.partialCoverage ? <p>Dados compartilhados parciais</p> : null}
              </details>
            ) : null}
            {detail.decisions.length > 0 ? (
              <section className="space-y-2">
                <h3 className="text-body font-semibold text-ink">Histórico</h3>
                <HistoryList entries={detail.decisions} currency={occurrence.currency} />
              </section>
            ) : null}
          </>
        ) : null}
      </div>
    </Dialog>
  )
}
