import { cardsApi } from '@/lib/api/finance'
import { useQuery } from '@tanstack/react-query'

import { queryKeys } from '@/lib/query-keys'

const CORRECTION_FIELD_LABELS: Record<string, string> = {
  amount: 'Valor',
  description: 'Descrição',
  occurredOn: 'Data',
  kind: 'Tipo',
  reportingEffect: 'Efeito no total',
  installmentNumber: 'Número da parcela',
  totalInstallments: 'Total de parcelas',
}

/** Histórico auditável de correções de um item, carregado sob demanda. */
export function InvoiceCorrections({ itemId }: { readonly itemId: string }) {
  const query = useQuery({
    queryKey: queryKeys.invoiceItemCorrections(itemId),
    queryFn: () => cardsApi.invoiceItemCorrections(itemId),
  })
  if (query.isLoading) {
    return <p className="text-xs text-ink-muted">Carregando histórico…</p>
  }
  if (query.isError) {
    return <p className="text-xs text-expense">Não foi possível carregar o histórico.</p>
  }
  const corrections = query.data ?? []
  if (corrections.length === 0) {
    return <p className="text-xs text-ink-muted">Sem correções.</p>
  }
  return (
    <ol className="space-y-1 rounded-card border border-line bg-surface-muted p-2 text-xs">
      {corrections.map((correction) => (
        <li key={correction.id}>
          <span className="font-medium text-ink">
            {CORRECTION_FIELD_LABELS[correction.fieldName] ?? 'Campo'}
          </span>
          : {correction.oldValue ?? '—'} → {correction.newValue}
        </li>
      ))}
    </ol>
  )
}
