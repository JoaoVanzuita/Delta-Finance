import { formatMoney } from '@/lib/format'
import type { Invoice } from '@/lib/api/finance'

import { InvoiceStatus } from './InvoiceStatus'

/**
 * Resumo financeiro da fatura.
 *
 * O total da fatura é autoritativo. `purchasesTotal` é o total bruto de compras do ciclo e fica
 * nulo quando o detalhamento local é incompleto; a interface nunca infere saldo subtraindo números.
 */
export function InvoiceSummary({
  invoice,
  creditBalance,
  currency = 'BRL',
  purchasesTotal,
}: {
  readonly invoice: Invoice
  readonly creditBalance?: string
  readonly currency?: string
  readonly purchasesTotal?: string | null
}) {
  return (
    <div className="space-y-4">
      <InvoiceStatus invoice={invoice} creditBalance={creditBalance} currency={currency} />
      {purchasesTotal !== undefined ? (
        <div className="rounded-card border border-line bg-surface-muted p-3">
          <p className="text-xs text-ink-muted">Total de compras (bruto)</p>
          <p className="numeric mt-1 text-sm font-semibold text-ink">
            {purchasesTotal == null
              ? 'Detalhamento incompleto'
              : formatMoney(purchasesTotal, currency)}
          </p>
        </div>
      ) : null}
    </div>
  )
}
