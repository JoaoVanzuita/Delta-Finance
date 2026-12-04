import { Link } from 'react-router'

import { useValueVisibility } from '@/features/dashboard/visibility'
import type { RecurringTransaction } from '@/lib/api/finance'
import { formatDate } from '@/lib/format'

import { NO_DESCRIPTION, registeredLabel } from '../labels'

/** Lado do extrato, sempre distinto do registro da previsão. */
export function TransactionRecord({
  transaction,
  linked = false,
}: {
  readonly transaction: RecurringTransaction
  readonly linked?: boolean
}) {
  const { formatMoney } = useValueVisibility()
  const description = transaction.description ?? NO_DESCRIPTION
  return (
    <section aria-label="Extrato" className="rounded-card border border-line p-3 text-body-sm">
      <h3 className="font-semibold text-ink">{description}</h3>
      <p className="text-ink-muted">
        Efetivado · <time dateTime={transaction.postedOn}>{formatDate(transaction.postedOn)}</time>
        {transaction.account ? ` · ${transaction.account.name}` : ''}
      </p>
      <p className="text-ink">
        <span className="text-ink-muted">{registeredLabel(transaction.direction)}</span>{' '}
        <span className="font-semibold">
          {formatMoney(transaction.effectiveAmount.replace(/^-/, ''), transaction.currency)}
        </span>
      </p>
      {linked ? (
        <Link
          className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          to={`/transactions?transactionId=${encodeURIComponent(transaction.id)}`}
          aria-label={`Detalhes de ${description}, ${formatDate(transaction.postedOn)}`}
        >
          Detalhes
        </Link>
      ) : null}
    </section>
  )
}
