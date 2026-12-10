import type { ReactNode } from 'react'

import { useQuery } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Equal } from 'lucide-react'

import { Money } from '@/components/ui/v2'
import { coverageLabel } from '@/features/transactions/coverage'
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

/** Barra fixa abaixo do mês: ↓ entradas · ↑ saídas · = resultado, somados pelo servidor. */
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
      className="sticky top-0 z-10 -mx-4 border-b border-divider bg-canvas px-4 py-1.5"
    >
      {summary ? (
        <dl className="flex items-baseline justify-between gap-2 text-secondary">
          <Total icon={ArrowDown} label="Entradas">
            <Money value={summary.income} tone="income" />
          </Total>
          <Total icon={ArrowUp} label="Saídas">
            <Money value={summary.expenses} />
          </Total>
          <Total icon={Equal} label="Resultado">
            <Money
              value={summary.result}
              tone={result < 0 ? 'danger' : result > 0 ? 'income' : 'ink'}
              signDisplay={result > 0 ? 'always' : 'auto'}
            />
          </Total>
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
        <p role="status" className="text-secondary text-ink-muted">
          <span className="sr-only">Somando…</span>
          &nbsp;
        </p>
      )}
      {partial ? (
        <p className="pt-1 text-secondary text-ink-muted">
          Total parcial · {coverageLabel(partial.status, partial.indexedCount, partial.totalCount)}
        </p>
      ) : null}
    </section>
  )
}

function Total({
  icon: Icon,
  label,
  children,
}: {
  readonly icon: typeof ArrowDown
  readonly label: string
  readonly children: ReactNode
}) {
  return (
    <div className="flex items-baseline gap-1 font-medium">
      <dt className="sr-only">{label}</dt>
      <Icon aria-hidden="true" className="size-3.5 self-center text-ink-muted" />
      <dd>{children}</dd>
    </div>
  )
}
