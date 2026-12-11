import { ListRow, ListSection, Money } from '@/components/ui/v2'
import { formatDate, formatMoney, plural } from '@/lib/format'
import { INVOICE_STATUS_LABELS } from '@/lib/labels'

import type { Invoice } from '@/lib/api/finance'

interface InvoiceStatusProps {
  readonly invoice: Invoice
  readonly creditBalance?: string
  readonly currency?: string
}

/** Estado, atraso, progresso de pagamento, ajustes e crédito separado dos totais. */
export function InvoiceStatus({ invoice, creditBalance, currency = 'BRL' }: InvoiceStatusProps) {
  return (
    <section aria-labelledby="invoice-status-heading" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="invoice-status-heading"
            className="text-section-title font-semibold tracking-tight text-ink"
          >
            Fatura {formatDate(invoice.cycleStart)} a {formatDate(invoice.cycleEnd)}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Fechamento {formatDate(invoice.closingDate)} · vencimento {formatDate(invoice.dueDate)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span
            className={[
              'rounded-card border px-3 py-1 text-sm font-semibold',
              invoice.status === 'OVERDUE'
                ? 'border-expense/50 bg-expense/5 text-danger'
                : invoice.status === 'PAID'
                  ? 'border-income/40 bg-income/5 text-ink'
                  : 'border-transparent bg-surface-muted text-ink',
            ].join(' ')}
          >
            {INVOICE_STATUS_LABELS[invoice.status] ?? invoice.status}
          </span>
          {invoice.hasAdjustments ? (
            <span className="rounded-card border border-warning/40 bg-warning/5 px-3 py-1 text-sm text-ink">
              {plural(invoice.adjustmentCount, 'ajuste', 'ajustes')}
            </span>
          ) : null}
        </div>
      </div>

      <div>
        <p className="text-secondary text-ink-muted">Total da fatura</p>
        <Money
          value={invoice.total}
          currency={currency}
          size="hero"
          className="text-figure"
          tone={invoice.status === 'OVERDUE' ? 'danger' : 'ink'}
        />
      </div>

      <ListSection title="Pagamento">
        <ListRow
          title="Pago"
          value={<Money value={invoice.paymentsTotal} currency={currency} bare />}
        />
        <ListRow
          title="Restante"
          value={<Money value={invoice.outstanding} currency={currency} bare />}
        />
        <ListRow
          title="Crédito aplicado"
          value={<Money value={invoice.appliedCredit} currency={currency} bare />}
        />
      </ListSection>

      {creditBalance ? (
        <p className="text-sm text-ink-muted">
          Crédito acumulado do cartão para próximas faturas:{' '}
          <span className="numeric font-medium text-ink">
            {formatMoney(creditBalance, currency)}
          </span>
          .
        </p>
      ) : null}
    </section>
  )
}
