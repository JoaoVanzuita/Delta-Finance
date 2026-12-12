import { useQuery } from '@tanstack/react-query'

import { Skeleton } from '@/components/ui/skeleton'
import { Money, Stat } from '@/components/ui/v2'
import { fetchExtratoSummary } from '@/features/transactions/extrato-query'
import { ApiError } from '@/lib/api/problem'
import type { TransactionFilters } from '@/lib/api/finance'
import { queryKeys } from '@/lib/query-keys'

interface ExtratoTotalsBarProps {
  /** Os mesmos filtros normalizados da lista. */
  readonly filters: TransactionFilters
  readonly extraCategoryIds?: readonly string[]
  readonly enabled?: boolean
}

/** Barra fixa abaixo do mês: entradas, saídas e resultado, somados pelo servidor. */
export function ExtratoTotalsBar({
  filters,
  extraCategoryIds = [],
  enabled = true,
}: ExtratoTotalsBarProps) {
  const query = useQuery({
    queryKey: queryKeys.transactionSummary({ ...filters, extraCategoryIds }),
    queryFn: () => fetchExtratoSummary(filters, extraCategoryIds),
    enabled,
    staleTime: 0,
    retry: false,
  })

  if (!enabled) return null
  const summary = query.data
  const result = Number(summary?.result ?? 0)
  const tooLarge = query.error instanceof ApiError && query.error.code === 'SUMMARY_TOO_LARGE'
  const partial =
    summary?.coverage && summary.coverage.status !== 'FULL' ? summary.coverage : undefined

  return (
    <section
      aria-label="Totais do mês"
      className="sticky top-0 z-10 -mx-4 border-b border-divider bg-canvas px-4 py-2"
    >
      {summary ? (
        <dl className="grid grid-cols-3 gap-2 text-copy font-semibold sm:text-title">
          <Stat
            label="Entradas"
            value={<Money value={summary.income} tone="income" />}
            tone="income"
          />
          <Stat label="Saídas" value={<Money value={summary.expenses} />} />
          <Stat
            label="Resultado"
            align="end"
            value={
              <Money
                value={summary.result}
                tone={result < 0 ? 'danger' : result > 0 ? 'income' : 'ink'}
                signDisplay={result > 0 ? 'always' : 'auto'}
              />
            }
          />
        </dl>
      ) : query.isError ? (
        <p className="text-secondary text-ink-muted">
          {tooLarge ? 'Período grande demais para somar.' : 'Não foi possível somar.'}{' '}
          {tooLarge ? null : (
            <button type="button" className="text-primary" onClick={() => void query.refetch()}>
              Tentar de novo
            </button>
          )}
        </p>
      ) : (
        <div role="status" className="grid grid-cols-3 gap-2">
          <span className="sr-only">Somando…</span>
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      )}
      {partial ? (
        <p className="pt-1 text-secondary text-ink-muted">
          {partial.totalCount > 0
            ? `Soma de ${partial.indexedCount} de ${partial.totalCount} lançamentos`
            : 'Soma incompleta'}
        </p>
      ) : null}
    </section>
  )
}
