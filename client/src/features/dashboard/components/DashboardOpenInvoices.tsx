import { Link } from 'react-router'

import type { DashboardSummary } from '@/features/dashboard/api'
import { MoneyText } from '@/features/dashboard/visibility'
import { formatDayMonth } from '@/lib/format'

type OpenInvoice = DashboardSummary['openInvoices'][number]

/**
 * Fatura aberta de cada cartão, fora dos totais do período (ADR-0016).
 *
 * As compras do ciclo corrente só entram no gasto no mês do vencimento da fatura; esta lista evita
 * que elas fiquem invisíveis até lá. Sem faturas abertas, nada é exibido.
 */
export function DashboardOpenInvoices({ invoices }: { invoices: readonly OpenInvoice[] }) {
  if (invoices.length === 0) {
    return null
  }
  return (
    <ul aria-label="Faturas abertas" className="mt-2 space-y-1 text-caption text-ink-muted">
      {invoices.map((invoice) => (
        <li key={invoice.invoiceId}>
          <Link
            to={`/invoices/${invoice.invoiceId}`}
            className="underline-offset-4 hover:text-action hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            Fatura aberta do {invoice.cardLabel}:{' '}
            <MoneyText
              value={invoice.total}
              currency={invoice.currency}
              className="numeric font-semibold text-ink"
            />{' '}
            · vence {formatDayMonth(invoice.dueDate)}
          </Link>
        </li>
      ))}
    </ul>
  )
}
