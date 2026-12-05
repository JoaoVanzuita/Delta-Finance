import { accountsApi, categoriesApi, syncApi } from '@/lib/api/finance'
import { useMemo, useState } from 'react'

import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, RefreshCw } from 'lucide-react'
import { useSearchParams } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { PageHeader } from '@/components/ui/page-header'
import {
  dashboardApi,
  type DashboardBucket,
  type DashboardCategory,
  type DashboardFilters as DashboardFiltersValue,
  type DashboardPeriod,
} from '@/features/dashboard/api'
import type { CategoryDirection } from '@/features/dashboard/components/CategoryChart'
import {
  DashboardLiveRegion,
  DashboardSection,
} from '@/features/dashboard/components/DashboardAccessibility'
import { DashboardAttention } from '@/features/dashboard/components/DashboardAttention'
import { DashboardEmptyOnboarding } from '@/features/dashboard/components/DashboardEmptyOnboarding'
import { DashboardCategoryDrawer } from '@/features/dashboard/components/DashboardCategoryDrawer'
import {
  DashboardDrillDownDrawer,
  type DrillDescription,
} from '@/features/dashboard/components/DashboardDrillDownDrawer'
import { DashboardFilters } from '@/features/dashboard/components/DashboardFilters'
import { DashboardHero } from '@/features/dashboard/components/DashboardHero'
import { DashboardMovements } from '@/features/dashboard/components/DashboardMovements'
import {
  DashboardPrimaryChart,
  type ChartView,
} from '@/features/dashboard/components/DashboardPrimaryChart'
import {
  DashboardEmptyPeriod,
  DashboardError,
  DashboardLoading,
  DashboardPartialError,
} from '@/features/dashboard/components/DashboardStates'
import { useValueVisibility, ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { categoryDisplayName, formatPeriodLabel } from '@/features/dashboard/format'
import { formatCivilMonth, formatMoney, shiftCivilMonth, toFiniteNumber } from '@/lib/format'
import { FIRST_MONTH, monthBounds, useMonthParam } from '@/lib/month/useMonthParam'
import { dateRangeError } from '@/lib/filters'
import { queryKeys } from '@/lib/query-keys'

import { ApiError } from '@/lib/api/problem'

interface DrillDown {
  readonly kind: 'category' | 'period'
  readonly title: string
  readonly filters: DashboardFiltersValue
  readonly drill: DrillDescription
}

const PERIODS: readonly DashboardPeriod[] = ['WEEK', 'MONTH', 'YEAR']

function isPeriod(value: string | null): value is DashboardPeriod {
  return value !== null && (PERIODS as readonly string[]).includes(value)
}

/**
 * Interpreta a URL. Filtros são a fonte de verdade para que voltar, avançar e
 * recarregar preservem período, contas, categoria, tipo, origem e faixa.
 */
function filtersFromSearchParams(searchParams: URLSearchParams): DashboardFiltersValue {
  const period = searchParams.get('period')
  const accountIds = searchParams.getAll('accountId')
  return {
    period: isPeriod(period) ? period : 'MONTH',
    from: searchParams.get('from') || undefined,
    to: searchParams.get('to') || undefined,
    accountIds: accountIds.length > 0 ? accountIds : undefined,
    categoryId: searchParams.get('categoryId') || undefined,
    type: searchParams.get('type') || undefined,
    origin: searchParams.get('origin') || undefined,
    minAmount: searchParams.get('minAmount') || undefined,
    maxAmount: searchParams.get('maxAmount') || undefined,
  }
}

function searchParamsFromFilters(filters: DashboardFiltersValue): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.period) params.set('period', filters.period)
  if (filters.from) params.set('from', filters.from)
  if (filters.to) params.set('to', filters.to)
  for (const accountId of filters.accountIds ?? []) params.append('accountId', accountId)
  if (filters.categoryId) params.set('categoryId', filters.categoryId)
  if (filters.type) params.set('type', filters.type)
  if (filters.origin) params.set('origin', filters.origin)
  if (filters.minAmount) params.set('minAmount', filters.minAmount)
  if (filters.maxAmount) params.set('maxAmount', filters.maxAmount)
  return params
}

/** Mantém o período/filtros aplicáveis ao abrir transações a partir da atenção. */
function transactionHrefFor(
  filters: DashboardFiltersValue,
  summary: { periodStart: string; periodEnd: string },
  month: string,
  monthly: boolean,
): string {
  const params = new URLSearchParams()
  params.set('month', month)
  if (!monthly) {
    params.set('from', summary.periodStart)
    params.set('to', summary.periodEnd)
  }
  if (filters.categoryId) params.set('categoryId', filters.categoryId)
  if (filters.type) params.set('type', filters.type)
  if (filters.origin) params.set('origin', filters.origin)
  if (filters.minAmount) params.set('minAmount', filters.minAmount)
  if (filters.maxAmount) params.set('maxAmount', filters.maxAmount)
  const accountIds = filters.accountIds ?? []
  if (accountIds.length === 1 && accountIds[0]) params.set('accountId', accountIds[0])
  return `/transactions?${params.toString()}`
}

function hasAdvancedFilters(filters: DashboardFiltersValue): boolean {
  return Boolean(
    (filters.accountIds ?? []).length > 0 ||
    filters.categoryId ||
    filters.type ||
    filters.origin ||
    filters.minAmount ||
    filters.maxAmount ||
    filters.from ||
    filters.to,
  )
}

export function DashboardPage() {
  return (
    <ValueVisibilityProvider>
      <DashboardContent />
    </ValueVisibilityProvider>
  )
}

/**
 * Dashboard: saldo-âncora, composição do resultado, atenção acionável, um único
 * gráfico e últimas movimentações. Cada total vem do endpoint de reporting; o
 * frontend apenas formata, organiza e abre o drill-down correspondente.
 */
function DashboardContent() {
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const { hidden, toggle } = useValueVisibility()
  const reference = useMonthParam('dashboard')
  const visibleFilters = useMemo(() => filtersFromSearchParams(searchParams), [searchParams])
  const monthly = reference.mode === 'month'
  const filters = monthly ? { ...visibleFilters, ...monthBounds(reference.month) } : visibleFilters
  const dateError =
    dateRangeError(reference.from, reference.to, { maxDays: 366 }) ?? reference.error

  const [chartView, setChartView] = useState<ChartView>('evolution')
  const [drillDown, setDrillDown] = useState<DrillDown | null>(null)
  const [drillRevision, setDrillRevision] = useState<string | null>(null)
  const [categoryDrawerOpen, setCategoryDrawerOpen] = useState(false)
  const [categoryDrawerDirection, setCategoryDrawerDirection] =
    useState<CategoryDirection>('EXPENSE')
  const [recentDrawerOpen, setRecentDrawerOpen] = useState(false)

  const summaryQuery = useQuery({
    queryKey: queryKeys.dashboardSummaryFor(filters),
    queryFn: () => dashboardApi.summaryWithRevision(filters),
    enabled: !dateError,
  })
  const categoriesQuery = useQuery({
    queryKey: queryKeys.dashboardCategoriesFor(filters, 'EXPENSE'),
    queryFn: () => dashboardApi.categories(filters, 'EXPENSE'),
    enabled:
      !dateError &&
      (chartView === 'expense' || (categoryDrawerOpen && categoryDrawerDirection === 'EXPENSE')),
  })
  const incomeCategoriesQuery = useQuery({
    queryKey: queryKeys.dashboardCategoriesFor(filters, 'INCOME'),
    queryFn: () => dashboardApi.categories(filters, 'INCOME'),
    enabled:
      !dateError &&
      (chartView === 'income' || (categoryDrawerOpen && categoryDrawerDirection === 'INCOME')),
  })
  const timeseriesQuery = useQuery({
    queryKey: queryKeys.dashboardTimeseriesFor(filters),
    queryFn: () => dashboardApi.timeseries(filters),
    enabled: !dateError && chartView === 'evolution',
  })
  const accountsQuery = useQuery({ queryKey: queryKeys.accounts, queryFn: accountsApi.accounts })
  const categoryListQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: categoriesApi.categories,
  })
  const syncStatusQuery = useQuery({ queryKey: queryKeys.syncStatus, queryFn: syncApi.syncStatus })

  const recentQuery = useInfiniteQuery({
    queryKey: queryKeys.dashboardEntriesFor('recent', filters),
    queryFn: ({ pageParam }) => dashboardApi.entries(filters, pageParam, 10),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? (last.nextCursor ?? undefined) : undefined),
    enabled: summaryQuery.isSuccess,
  })

  const drillFilters = drillDown?.filters
  const drillContributions =
    drillDown?.kind === 'category' &&
    drillDown.drill.kind === 'category' &&
    drillDown.drill.noun === 'despesas'
  const drillQuery = useInfiniteQuery({
    queryKey: queryKeys.dashboardEntriesFor(
      drillContributions ? `drill:${drillRevision ?? ''}` : 'drill',
      drillFilters,
    ),
    queryFn: ({ pageParam }) =>
      drillContributions && drillRevision
        ? dashboardApi.contributions(drillFilters ?? {}, drillRevision, pageParam, 25)
        : dashboardApi.entries(drillFilters ?? {}, pageParam, 25),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? (last.nextCursor ?? undefined) : undefined),
    enabled: drillDown !== null && (!drillContributions || Boolean(drillRevision)),
  })

  const accountNames = useMemo(
    () =>
      new Map(
        (accountsQuery.data?.items ?? []).map((account) => [
          account.id,
          account.alias ?? account.institutionName ?? 'Conta',
        ]),
      ),
    [accountsQuery.data],
  )
  const categoryNames = useMemo(
    () =>
      new Map(
        (categoryListQuery.data?.items ?? []).map((category) => [category.id, category.name]),
      ),
    [categoryListQuery.data],
  )

  const summary = summaryQuery.data?.summary
  const summaryRevision = summaryQuery.data?.revision ?? null
  const expenseUnknown = summary?.expenseQuality?.coverage === 'UNKNOWN'
  const expensePartial = summary?.expenseQuality?.coverage === 'PARTIAL'
  const categories = categoriesQuery.data ?? []
  const incomeCategories = incomeCategoriesQuery.data ?? []
  const buckets = timeseriesQuery.data ?? []
  const recentEntries = recentQuery.data?.pages.flatMap((page) => page.items) ?? []
  const drillEntries = drillQuery.data?.pages.flatMap((page) => page.items) ?? []
  // Derivado do resumo e das entradas recentes; não depende de uma query lazy de categorias.
  const emptyPeriod =
    summary !== undefined &&
    !expenseUnknown &&
    Number(summary.income) === 0 &&
    Number(summary.expenses) === 0 &&
    (summary.pendingCount ?? 0) === 0 &&
    recentQuery.isSuccess &&
    recentEntries.length === 0 &&
    (summary.investmentContributions ?? '0.00') === '0.00' &&
    (summary.investmentWithdrawals ?? '0.00') === '0.00'
  const noAccountsOrConnections =
    accountsQuery.isSuccess &&
    (accountsQuery.data?.items.length ?? 0) === 0 &&
    (summary?.balanceQuality.connectionCount ?? 0) === 0 &&
    (summary?.balanceQuality.manualAccountCount ?? 0) === 0
  const filtered = hasAdvancedFilters(visibleFilters)
  const accountFiltered = (filters.accountIds ?? []).length > 0
  const noEligibleBalanceAccounts =
    summary !== undefined &&
    summary.balanceQuality.connectionCount === 0 &&
    summary.balanceQuality.manualAccountCount === 0
  const periodLabel = summary
    ? formatPeriodLabel(summary.periodStart, summary.periodEnd)
    : 'Período selecionado'
  const transactionHref = summary
    ? transactionHrefFor(visibleFilters, summary, reference.month, monthly)
    : '/transactions'
  const previousMonth =
    emptyPeriod && !filtered && monthly && reference.month !== FIRST_MONTH
      ? shiftCivilMonth(reference.month, -1)
      : null

  const announcement = summaryQuery.isFetching
    ? hidden
      ? 'Atualizando dashboard. Valores ocultos.'
      : 'Atualizando dashboard…'
    : summary
      ? noAccountsOrConnections
        ? 'Dashboard pronto. Conecte uma instituição ou crie uma conta manual para começar.'
        : hidden
          ? 'Dashboard atualizado. Valores ocultos.'
          : expenseUnknown
            ? `Dashboard atualizado. Receitas ${formatMoney(summary.income, 'BRL')}. Despesas e resultado indisponíveis por cobertura.`
            : `Dashboard atualizado. Receitas ${formatMoney(summary.income, 'BRL')}, despesas ${formatMoney(summary.expenses, 'BRL')}, resultado ${formatMoney(summary.periodResult, 'BRL')}.`
      : 'Carregando dashboard…'

  function applyFilters(next: DashboardFiltersValue) {
    const params = searchParamsFromFilters(next)
    params.set('month', reference.month)
    setSearchParams(params)
    closeDetails()
  }

  function closeDetails() {
    setDrillDown(null)
    setCategoryDrawerOpen(false)
    setRecentDrawerOpen(false)
  }

  function clearFilters() {
    applyFilters({ period: 'MONTH' })
  }

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary })
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboardCategories })
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboardTimeseries })
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboardEntries })
    void queryClient.invalidateQueries({ queryKey: queryKeys.syncStatus })
  }

  function drillCategory(category: DashboardCategory, direction: CategoryDirection) {
    const source = direction === 'INCOME' ? incomeCategories : categories
    const total = source.reduce((sum, item) => sum + toFiniteNumber(item.amount), 0)
    const share = total > 0 ? (toFiniteNumber(category.amount) / total) * 100 : 0
    const noun = direction === 'INCOME' ? 'receitas' : 'despesas'
    setCategoryDrawerOpen(false)
    setDrillRevision(direction === 'EXPENSE' ? summaryRevision : null)
    setDrillDown({
      kind: 'category',
      title: `Categoria: ${categoryDisplayName(category.categoryName, direction)}`,
      filters: { ...filters, categoryId: category.categoryId, direction },
      drill: {
        kind: 'category',
        amount: category.amount,
        count: category.transactionCount,
        share,
        noun,
      },
    })
  }

  function drillBucket(bucket: DashboardBucket) {
    setDrillRevision(null)
    setDrillDown({
      kind: 'period',
      title: `Período: ${bucket.label}`,
      filters: { ...filters, from: bucket.start, to: previousDay(bucket.end) },
      drill: {
        kind: 'period',
        income: bucket.income,
        expenses: bucket.expenses,
        result: bucket.result,
      },
    })
  }

  async function reloadDrill() {
    const refreshed = await summaryQuery.refetch()
    const nextRevision = refreshed.data?.revision ?? null
    if (!nextRevision) return
    if (nextRevision === drillRevision) {
      await drillQuery.refetch()
      return
    }
    setDrillRevision(nextRevision)
  }

  const drillChanged =
    drillQuery.error instanceof ApiError && drillQuery.error.code === 'SPENDING_VIEW_CHANGED'

  const header = (
    <PageHeader
      title="Dashboard"
      meta={
        <>
          <Badge variant="neutral">{periodLabel}</Badge>
        </>
      }
      actions={
        <>
          <IconButton
            label={hidden ? 'Mostrar valores' : 'Ocultar valores'}
            aria-pressed={hidden}
            variant="secondary"
            onClick={toggle}
          >
            {hidden ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </IconButton>
          <Button
            type="button"
            variant="secondary"
            onClick={refresh}
            loading={summaryQuery.isFetching}
            loadingLabel="Atualizando…"
            leadingIcon={<RefreshCw aria-hidden="true" className="size-4" />}
          >
            Atualizar dados
          </Button>
        </>
      }
    />
  )

  const filtersBar = (
    <DashboardFilters
      value={visibleFilters}
      month={reference.month}
      monthly={monthly}
      onMonthChange={(month) => {
        reference.setMonth(month)
        closeDetails()
      }}
      accounts={accountsQuery.data?.items ?? []}
      categories={categoryListQuery.data?.items ?? []}
      onApply={applyFilters}
    />
  )

  if (summaryQuery.isLoading) {
    return (
      <div className="space-y-6">
        {header}
        {filtersBar}
        <DashboardLoading />
      </div>
    )
  }

  if (dateError || summaryQuery.isError || !summary) {
    const message =
      dateError ??
      (summaryQuery.error instanceof ApiError
        ? summaryQuery.error.message
        : 'Ocorreu uma falha temporária ao carregar os relatórios.')
    return (
      <div className="space-y-5">
        {header}
        {filtersBar}
        <DashboardError
          message={message}
          onRetry={dateError ? undefined : () => void summaryQuery.refetch()}
        />
      </div>
    )
  }

  const nameCoverageIssue =
    summaryQuery.isSuccess && (accountsQuery.isError || categoryListQuery.isError)

  if (noAccountsOrConnections) {
    return (
      <div className="space-y-6">
        {header}
        {filtersBar}
        <DashboardLiveRegion message={announcement} />
        <DashboardEmptyOnboarding />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {header}
      {filtersBar}
      <DashboardLiveRegion message={announcement} />

      {nameCoverageIssue ? (
        <DashboardPartialError
          title="Alguns nomes podem aparecer incompletos"
          message="Não foi possível carregar todas as contas ou categorias. Os totais continuam corretos; o detalhamento usa rótulos genéricos quando necessário."
          onRetry={() => {
            void accountsQuery.refetch()
            void categoryListQuery.refetch()
          }}
        />
      ) : null}

      <DashboardHero
        summary={summary}
        periodLabel={periodLabel}
        accountFiltered={accountFiltered}
        emptyPeriod={emptyPeriod}
        filtered={filtered}
        noEligibleBalanceAccounts={noEligibleBalanceAccounts}
        expenseUnknown={expenseUnknown}
        expensePartial={expensePartial}
      />

      <DashboardAttention
        summary={summary}
        syncStatus={syncStatusQuery.data}
        syncError={syncStatusQuery.isError}
        syncLoading={syncStatusQuery.isLoading}
        onRetrySync={() => void syncStatusQuery.refetch()}
        transactionHref={transactionHref}
      />

      {emptyPeriod ? (
        <DashboardEmptyPeriod
          filtered={filtered}
          previousPeriodLabel={previousMonth ? formatCivilMonth(previousMonth) : undefined}
          onPreviousPeriod={previousMonth ? () => reference.setMonth(previousMonth) : undefined}
          onClearFilters={clearFilters}
        />
      ) : (
        <>
          <div data-dashboard-block="chart">
            <DashboardSection id="primary-chart" title="Análise do período">
              <DashboardPrimaryChart
                view={chartView}
                onViewChange={setChartView}
                buckets={buckets}
                categories={categories}
                incomeCategories={incomeCategories}
                selectedCategoryId={drillDown?.filters.categoryId}
                selectedStart={drillDown?.filters.from}
                timeseries={{
                  isLoading: timeseriesQuery.isLoading,
                  isError: timeseriesQuery.isError,
                  onRetry: () => void timeseriesQuery.refetch(),
                }}
                expenseCategories={{
                  isLoading: categoriesQuery.isLoading,
                  isError: categoriesQuery.isError,
                  onRetry: () => void categoriesQuery.refetch(),
                }}
                incomeCategoriesState={{
                  isLoading: incomeCategoriesQuery.isLoading,
                  isError: incomeCategoriesQuery.isError,
                  onRetry: () => void incomeCategoriesQuery.refetch(),
                }}
                onDrillDownBucket={drillBucket}
                onDrillDownCategory={drillCategory}
                onShowAllCategories={(direction) => {
                  setCategoryDrawerDirection(direction)
                  setCategoryDrawerOpen(true)
                }}
              />
            </DashboardSection>
          </div>

          <div data-dashboard-block="movements">
            <DashboardMovements
              entries={recentEntries}
              accountNames={accountNames}
              categoryNames={categoryNames}
              isLoading={recentQuery.isLoading}
              isError={recentQuery.isError}
              onOpenAll={() => setRecentDrawerOpen(true)}
              onRetry={() => void recentQuery.refetch()}
            />
          </div>
        </>
      )}

      <DashboardCategoryDrawer
        open={categoryDrawerOpen}
        onClose={() => setCategoryDrawerOpen(false)}
        categories={categoryDrawerDirection === 'INCOME' ? incomeCategories : categories}
        direction={categoryDrawerDirection}
        onSelect={(category) => drillCategory(category, categoryDrawerDirection)}
      />

      <DashboardDrillDownDrawer
        open={Boolean(drillDown)}
        onClose={() => setDrillDown(null)}
        title={drillDown?.title ?? 'Detalhamento'}
        drill={drillDown?.drill}
        entries={drillEntries}
        accountNames={accountNames}
        categoryNames={categoryNames}
        isLoading={drillQuery.isLoading}
        isError={drillQuery.isError}
        changed={drillChanged}
        isFetchingNextPage={drillQuery.isFetchingNextPage}
        hasMore={Boolean(drillQuery.hasNextPage)}
        onLoadMore={() => void drillQuery.fetchNextPage()}
        onRetry={() => void drillQuery.refetch()}
        onReload={() => void reloadDrill()}
      />

      <DashboardDrillDownDrawer
        open={recentDrawerOpen}
        onClose={() => setRecentDrawerOpen(false)}
        title="Últimas movimentações"
        description="Movimentações com os filtros atuais."
        entries={recentEntries}
        accountNames={accountNames}
        categoryNames={categoryNames}
        isLoading={recentQuery.isLoading}
        isError={recentQuery.isError}
        isFetchingNextPage={recentQuery.isFetchingNextPage}
        hasMore={Boolean(recentQuery.hasNextPage)}
        onLoadMore={() => void recentQuery.fetchNextPage()}
        onRetry={() => void recentQuery.refetch()}
      />
    </div>
  )
}

function previousDay(value: string): string {
  const date = new Date(`${value}T12:00:00Z`)
  if (Number.isNaN(date.getTime())) return value
  date.setUTCDate(date.getUTCDate() - 1)
  return date.toISOString().slice(0, 10)
}
