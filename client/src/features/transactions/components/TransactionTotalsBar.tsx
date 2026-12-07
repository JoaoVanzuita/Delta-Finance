import { useQuery } from '@tanstack/react-query'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { MoneyText, useValueVisibility } from '@/features/dashboard/visibility'
import { TransactionMonthBars } from '@/features/transactions/components/TransactionMonthBars'
import { coverageLabel } from '@/features/transactions/coverage'
import { ApiError } from '@/lib/api/problem'
import {
  transactionsApi,
  type TransactionFilters,
  type TransactionSummary,
} from '@/lib/api/finance'
import { plural } from '@/lib/format'
import { queryKeys } from '@/lib/query-keys'
import { cn } from '@/lib/cn'

type Exclusion = TransactionSummary['excluded'][number]

interface TransactionTotalsBarProps {
  /** Os mesmos filtros normalizados da lista. */
  readonly filters: TransactionFilters
  readonly enabled?: boolean
  /** Aplica na lista o período do mês tocado na série. */
  readonly selectedMonth?: string
  readonly onSelectMonth?: (month: string) => void
}

/** Entradas, saídas e resultado do recorte filtrado, calculados pelo servidor. */
export function TransactionTotalsBar({
  filters,
  enabled = true,
  selectedMonth,
  onSelectMonth,
}: TransactionTotalsBarProps) {
  const query = useQuery({
    queryKey: queryKeys.transactionSummary({ ...filters }),
    queryFn: () => transactionsApi.summary(filters),
    enabled,
    staleTime: 0,
    retry: false,
  })

  if (!enabled) return null
  if (query.isPending) {
    return (
      <div role="status">
        <span className="sr-only">Somando o recorte…</span>
        <Skeleton className="h-24 rounded-panel" />
      </div>
    )
  }

  const summary = query.data
  const empty = summary && summary.countedCount === 0 && summary.excluded.length === 0
  // A série só responde "quanto gasto com isto", então pede um termo ou uma categoria.
  const series =
    summary &&
    onSelectMonth &&
    (filters.q || filters.categoryId || filters.uncategorized || filters.tagId) &&
    summary.months.some((month) => Number(month.expenses) !== 0) ? (
      <TransactionMonthBars
        months={summary.months}
        selectedMonth={selectedMonth}
        onSelectMonth={onSelectMonth}
      />
    ) : null
  if (empty && summary.scope !== 'LAST_12_MONTHS') return series

  const tooLarge = query.error instanceof ApiError && query.error.code === 'SUMMARY_TOO_LARGE'

  const totals = (
    <section
      aria-label="Totais do filtro"
      className="space-y-2 rounded-panel border border-line bg-surface p-3 sm:p-4"
    >
      {summary ? (
        <Totals summary={summary} />
      ) : tooLarge ? (
        <p className="text-body-sm text-ink-muted">
          Há lançamentos demais para somar. Escolha um período menor.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-body-sm text-ink-muted">Não foi possível somar este recorte.</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="min-h-11"
            onClick={() => void query.refetch()}
          >
            Tentar de novo
          </Button>
        </div>
      )}
    </section>
  )

  return (
    <div className="space-y-3">
      {totals}
      {series}
    </div>
  )
}

function Totals({ summary }: { readonly summary: TransactionSummary }) {
  const result = Number(summary.result)
  const outside = summary.excluded.reduce((total, group) => total + group.count, 0)
  const ignored = summary.excluded.find((group) => group.reason === 'IGNORED_BY_USER')
  const partial =
    summary.coverage && summary.coverage.status !== 'FULL' ? summary.coverage : undefined

  return (
    <>
      <dl className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <Total label="Entradas" value={summary.income} className="text-income" />
        <Total label="Saídas" value={summary.expenses} className="text-expense" />
        <Total
          label="Resultado"
          value={summary.result}
          signed
          className={result > 0 ? 'text-income' : result < 0 ? 'text-expense' : 'text-ink'}
        />
      </dl>

      <div className="space-y-1 text-caption text-ink-muted">
        <p>
          {plural(summary.countedCount, 'lançamento', 'lançamentos')}
          {outside > 0 ? ` · ${outside} fora do resultado` : ''}
        </p>
        {ignored ? (
          <p className="font-medium text-ink">
            {plural(ignored.count, 'ignorada', 'ignoradas')} nas análises
          </p>
        ) : null}
        {summary.excluded.length > 0 ? (
          <ul className="flex flex-wrap gap-x-3">
            {summary.excluded.map((group) => (
              <li key={group.reason}>
                <ExclusionText group={group} />
              </li>
            ))}
          </ul>
        ) : null}
        {summary.carriedInstallments ? (
          <p>
            Inclui parcelas de compras anteriores:{' '}
            <MoneyText value={summary.carriedInstallments.amount} />
          </p>
        ) : null}
        {summary.otherCurrencies.map((other) => (
          <p key={other.currency}>
            {Number(other.expenses) !== 0 ? (
              <MoneyText value={other.expenses} currency={other.currency} />
            ) : null}
            {Number(other.expenses) !== 0 && Number(other.income) !== 0 ? ' e ' : null}
            {Number(other.income) !== 0 ? (
              <MoneyText value={other.income} currency={other.currency} signDisplay="always" />
            ) : null}{' '}
            em outra moeda, fora do total
          </p>
        ))}
        {summary.scope === 'LAST_12_MONTHS' ? <p>Últimos 12 meses</p> : null}
        {partial ? (
          <p>
            Total parcial ·{' '}
            {coverageLabel(partial.status, partial.indexedCount, partial.totalCount)}
          </p>
        ) : null}
      </div>
    </>
  )
}

function Total({
  label,
  value,
  signed,
  className,
}: {
  readonly label: string
  readonly value: string
  readonly signed?: boolean
  readonly className: string
}) {
  const { hidden } = useValueVisibility()
  return (
    <div className="flex items-baseline gap-2">
      <dt className="text-body-sm text-ink-muted">{label}</dt>
      <dd className={cn('numeric text-body font-bold', hidden ? 'text-ink' : className)}>
        <MoneyText value={value} signDisplay={signed && Number(value) > 0 ? 'always' : undefined} />
      </dd>
    </div>
  )
}

function ExclusionText({ group }: { readonly group: Exclusion }) {
  switch (group.reason) {
    case 'OWN_TRANSFER':
      return (
        <>
          Entre suas contas: <MoneyText value={group.amount} />
        </>
      )
    case 'INVOICE_PAYMENT':
      return (
        <>
          Pagamento de fatura · compras já somadas: <MoneyText value={group.amount} />
        </>
      )
    case 'PENDING':
      return <>{plural(group.count, 'pendente', 'pendentes')}</>
    case 'IGNORED_BY_USER':
      return <>{plural(group.count, 'ignorada', 'ignoradas')} nas análises</>
    case 'FOREIGN_CURRENCY':
      return <>{group.count} em outra moeda</>
    default:
      return <>{plural(group.count, 'outro', 'outros')}</>
  }
}
