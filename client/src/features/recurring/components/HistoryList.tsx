import { Link } from 'react-router'

import { useValueVisibility } from '@/features/dashboard/visibility'
import type { RecurringHistoryEntry } from '@/lib/api/finance'
import { formatDate } from '@/lib/format'

import { HISTORY_ACTIONS, HISTORY_REASONS, NO_DESCRIPTION } from '../labels'

/** Um rótulo por decisão, com a data em que ela foi tomada. */
export function HistoryList({
  entries,
  currency,
}: {
  readonly entries: readonly RecurringHistoryEntry[]
  readonly currency: string
}) {
  const { formatMoney } = useValueVisibility()
  return (
    <ul className="space-y-2">
      {entries.map((entry) => (
        <li key={entry.id} className="rounded-card border border-line p-3 text-body-sm">
          <p className="font-semibold text-ink">{HISTORY_ACTIONS[entry.action]}</p>
          <p className="text-ink-muted">
            Decisão em <time dateTime={entry.at}>{formatDate(entry.at)}</time>
            {entry.expectedOn ? ` · previsão de ${formatDate(entry.expectedOn)}` : ''}
          </p>
          {entry.reason && HISTORY_REASONS[entry.reason] ? (
            <p className="text-ink-muted">{HISTORY_REASONS[entry.reason]}</p>
          ) : null}
          {entry.transaction ? (
            <Link
              className="inline-flex min-h-11 items-center text-action underline underline-offset-4"
              to={`/transactions?transactionId=${encodeURIComponent(entry.transaction.id)}`}
            >
              {[
                entry.transaction.description ?? NO_DESCRIPTION,
                entry.transaction.postedOn && formatDate(entry.transaction.postedOn),
                entry.transaction.amount &&
                  formatMoney(entry.transaction.amount.replace(/^-/, ''), currency),
              ]
                .filter(Boolean)
                .join(' · ')}
            </Link>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
