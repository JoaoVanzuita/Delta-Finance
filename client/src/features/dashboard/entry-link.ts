import type { ReportEntry } from './api'

/** Destino de detalhamento de uma entrada do reporting. */
export function entryHref(entry: ReportEntry): string {
  if (entry.source === 'TRANSACTION' && entry.transactionId) {
    return `/transactions?transactionId=${encodeURIComponent(entry.transactionId)}`
  }
  if (entry.invoiceId && entry.itemId) {
    return `/invoices/${encodeURIComponent(entry.invoiceId)}?itemId=${encodeURIComponent(entry.itemId)}`
  }
  if (entry.invoiceId && entry.paymentId) {
    return `/invoices/${encodeURIComponent(entry.invoiceId)}?paymentId=${encodeURIComponent(entry.paymentId)}`
  }
  if (entry.invoiceId) {
    return `/invoices/${encodeURIComponent(entry.invoiceId)}`
  }
  const params = new URLSearchParams()
  if (entry.transactionId) params.set('transactionId', entry.transactionId)
  else if (entry.accountId) params.set('accountId', entry.accountId)
  return params.size > 0 ? `/transactions?${params.toString()}` : '/transactions'
}
