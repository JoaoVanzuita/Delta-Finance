import { ListRow, ListSection, Money } from '@/components/ui/v2'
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
        <ListSection title="Compras do ciclo">
          <ListRow
            title="Total de compras (bruto)"
            value={
              purchasesTotal == null ? (
                <span className="text-secondary text-ink-muted">Detalhamento incompleto</span>
              ) : (
                <Money value={purchasesTotal} currency={currency} bare />
              )
            }
          />
        </ListSection>
      ) : null}
    </div>
  )
}
