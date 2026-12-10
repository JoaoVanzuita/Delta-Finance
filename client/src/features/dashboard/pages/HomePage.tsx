import { useMemo } from 'react'

import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { Skeleton } from '@/components/ui/skeleton'
import { transactionsPath } from '@/lib/transaction-links'
import { HeroFigure, MonthHeader, Money, Sparkbars } from '@/components/ui/v2'
import type { SparkbarItem } from '@/components/ui/v2'
import { dashboardApi, type DashboardBucket } from '@/features/dashboard/api'
import { DashboardLiveRegion } from '@/features/dashboard/components/DashboardAccessibility'
import { DashboardEmptyOnboarding } from '@/features/dashboard/components/DashboardEmptyOnboarding'
import {
  HomeAttention,
  HomeCards,
  HomeCategories,
} from '@/features/dashboard/components/HomeBlocks'
import { ACTION_STATUSES, hasAttention } from '@/features/dashboard/components/home-attention'
import {
  DashboardEmptyPeriod,
  DashboardError,
} from '@/features/dashboard/components/DashboardStates'
import { useValueVisibility, ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { accountsApi, syncApi } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { budgetsApi } from '@/lib/api/domains/budgets'
import { cardsApi } from '@/lib/api/domains/cards'
import { formatCivilMonth, formatMoney, formatMonthShort, shiftCivilMonth } from '@/lib/format'
import { FIRST_MONTH, lastCivilMonths, monthBounds, useMonthParam } from '@/lib/month/useMonthParam'
import { queryKeys } from '@/lib/query-keys'

export function HomePage() {
  return (
    <ValueVisibilityProvider>
      <HomeContent />
    </ValueVisibilityProvider>
  )
}

function negate(value: string): string {
  return value.startsWith('-') ? value.slice(1) : value
}

/**
 * Início v2 (F29): o mês em uma tela. Só o mês de referência manda: não há filtros, chip de período
 * nem análise. Toda consulta usa o mesmo mês civil, então título, herói, barras e categorias não
 * podem divergir. Os totais vêm do servidor; aqui só se organiza e se abre o Extrato do recorte.
 */
function HomeContent() {
  const { hidden } = useValueVisibility()
  const reference = useMonthParam('dashboard')
  const month = reference.month
  const filters = useMemo(() => ({ period: 'MONTH' as const, ...monthBounds(month) }), [month])
  const historyMonths = useMemo(() => lastCivilMonths(month, 6), [month])
  const historyFilters = useMemo(() => {
    const first = historyMonths[0] ?? month
    const last = historyMonths[historyMonths.length - 1] ?? month
    return {
      period: 'MONTH' as const,
      bucket: 'MONTH' as const,
      from: monthBounds(first).from,
      to: monthBounds(last).to,
    }
  }, [historyMonths, month])

  const summaryQuery = useQuery({
    queryKey: queryKeys.dashboardSummaryFor(filters),
    queryFn: () => dashboardApi.summaryWithRevision(filters),
  })
  const categoriesQuery = useQuery({
    queryKey: queryKeys.dashboardCategoriesFor(filters, 'EXPENSE'),
    queryFn: () => dashboardApi.categories(filters, 'EXPENSE'),
  })
  const historyQuery = useQuery({
    queryKey: queryKeys.dashboardTimeseriesFor(historyFilters),
    queryFn: () => dashboardApi.timeseries(historyFilters),
  })
  const cardsQuery = useQuery({ queryKey: queryKeys.cardOverview, queryFn: cardsApi.cardOverview })
  const budgetQuery = useQuery({
    queryKey: queryKeys.budgetMonth(month),
    queryFn: () => budgetsApi.month(month),
  })
  const accountsQuery = useQuery({ queryKey: queryKeys.accounts, queryFn: accountsApi.accounts })
  const syncStatusQuery = useQuery({ queryKey: queryKeys.syncStatus, queryFn: syncApi.syncStatus })

  const summary = summaryQuery.data?.summary
  const expenseUnknown = summary?.expenseQuality?.coverage === 'UNKNOWN'
  const emptyCandidate =
    summary !== undefined &&
    !expenseUnknown &&
    Number(summary.income) === 0 &&
    Number(summary.expenses) === 0 &&
    (summary.pendingCount ?? 0) === 0 &&
    (summary.investmentContributions ?? '0.00') === '0.00' &&
    (summary.investmentWithdrawals ?? '0.00') === '0.00'
  const emptyProofQuery = useQuery({
    queryKey: queryKeys.dashboardEntriesFor('empty-proof', filters),
    queryFn: () => dashboardApi.entries(filters, undefined, 1),
    enabled: emptyCandidate,
  })
  const emptyConfirmed =
    emptyCandidate && emptyProofQuery.isSuccess && (emptyProofQuery.data?.items.length ?? 0) === 0

  const header = (
    <>
      <h1 className="sr-only">Início</h1>
      <MonthHeader as="h2" month={month} onChange={(next) => reference.setMonth(next)} />
    </>
  )

  if (summaryQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl">
        {header}
        <div
          role="status"
          aria-live="polite"
          data-testid="dashboard-skeleton-hero"
          className="space-y-4 px-4 pt-4"
        >
          <span className="sr-only">Carregando dashboard…</span>
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-14 w-64 max-w-full" />
          <Skeleton className="h-4 w-48 max-w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    )
  }

  if (summaryQuery.isError || !summary) {
    return (
      <div className="mx-auto max-w-5xl">
        {header}
        <div className="px-4 pt-4">
          <DashboardError
            message={
              summaryQuery.error instanceof ApiError
                ? summaryQuery.error.message
                : 'Ocorreu uma falha temporária ao carregar os relatórios.'
            }
            onRetry={() => void summaryQuery.refetch()}
          />
        </div>
      </div>
    )
  }

  const noAccountsOrConnections =
    accountsQuery.isSuccess &&
    (accountsQuery.data?.items.length ?? 0) === 0 &&
    summary.balanceQuality.connectionCount === 0 &&
    summary.balanceQuality.manualAccountCount === 0

  if (noAccountsOrConnections) {
    return (
      <div className="mx-auto max-w-5xl">
        {header}
        <div className="px-4 pt-4">
          <DashboardEmptyOnboarding />
        </div>
      </div>
    )
  }

  const previousMonth = emptyConfirmed && month !== FIRST_MONTH ? shiftCivilMonth(month, -1) : null
  const result = Number(summary.periodResult)
  const deficit = result < 0
  const items: SparkbarItem[] = historyMonths.map((key) => {
    const bucket: DashboardBucket | undefined = (historyQuery.data ?? []).find(
      (entry) => entry.start.slice(0, 7) === key,
    )
    return {
      key,
      shortLabel: formatMonthShort(key),
      name: formatCivilMonth(key),
      value: bucket && bucket.expenseCoverage !== 'UNKNOWN' ? bucket.result : '0',
    }
  })
  const connectionActionCount = (syncStatusQuery.data?.connections ?? []).filter((connection) =>
    ACTION_STATUSES.has(connection.status),
  ).length
  const general = budgetQuery.data?.month.general
  const canSpend = general?.limit != null && general.remaining != null ? general.remaining : null
  const attention = hasAttention(summary, connectionActionCount)
  const announcement = hidden
    ? 'Dashboard atualizado. Valores ocultos.'
    : expenseUnknown
      ? 'Dashboard atualizado. Despesas e resultado indisponíveis por cobertura.'
      : `Dashboard atualizado. Entrou ${formatMoney(summary.income, 'BRL')}, saiu ${formatMoney(summary.expenses, 'BRL')}, resultado ${formatMoney(summary.periodResult, 'BRL')}.`

  return (
    <div className="mx-auto max-w-5xl">
      {header}
      <DashboardLiveRegion message={announcement} />

      {emptyConfirmed ? (
        <div className="px-4 pt-4">
          <DashboardEmptyPeriod
            filtered={false}
            previousPeriodLabel={previousMonth ? formatCivilMonth(previousMonth) : undefined}
            onPreviousPeriod={previousMonth ? () => reference.setMonth(previousMonth) : undefined}
          />
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="lg:col-span-2 lg:rounded-panel lg:bg-surface lg:py-4">
            <HeroFigure
              caption={expenseUnknown ? 'Resultado' : deficit ? 'Faltou' : 'Sobrou'}
              value={expenseUnknown ? null : negate(summary.periodResult)}
              tone={deficit ? 'danger' : 'ink'}
              flows={[
                {
                  kind: 'in',
                  label: 'Entrou',
                  value: summary.income,
                  href: transactionsPath({ month, direction: 'IN' }),
                },
                ...(expenseUnknown
                  ? []
                  : [{ kind: 'out' as const, label: 'Saiu', value: summary.expenses }]),
              ]}
            >
              {expenseUnknown ? (
                <p className="text-secondary text-ink-muted">
                  Saiu e Sobrou dependem da cobertura das fontes.{' '}
                  <Link to="/settings/integration" className="text-primary underline">
                    Revisar conexões
                  </Link>
                </p>
              ) : summary.expenseQuality?.coverage === 'PARTIAL' ? (
                <p className="text-secondary text-ink-muted">Dados parciais neste mês.</p>
              ) : null}
            </HeroFigure>
            <Sparkbars
              label="Últimos seis meses"
              items={items}
              selectedKey={month}
              onSelect={(key) => reference.setMonth(key)}
              describe={(item, formatted) => `${item.name}: ${formatted}. Abrir este mês`}
            />
          </div>

          {attention || canSpend !== null ? (
            <div className="space-y-3 px-4 lg:px-0">
              {attention ? (
                <HomeAttention
                  summary={summary}
                  month={month}
                  connectionActionCount={connectionActionCount}
                />
              ) : null}
              {canSpend !== null ? (
                <Link
                  to="/budgets"
                  className="flex items-baseline justify-between rounded-card bg-surface px-4 py-3.5 text-copy"
                >
                  <span className="text-ink-muted">Ainda pode gastar</span>
                  <span className="font-semibold">
                    <Money value={canSpend} bare />
                  </span>
                </Link>
              ) : null}
            </div>
          ) : (
            <div className="hidden lg:block" />
          )}

          <div className="px-4 lg:col-span-2 lg:px-0">
            <HomeCategories
              categories={categoriesQuery.data ?? []}
              month={month}
              coverageUnknown={expenseUnknown}
            />
          </div>
          <div className="px-4 lg:px-0">
            <HomeCards items={cardsQuery.data?.items ?? []} />
          </div>
        </div>
      )}
    </div>
  )
}
