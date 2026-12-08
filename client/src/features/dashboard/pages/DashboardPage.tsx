import { accountsApi, categoriesApi, syncApi } from '@/lib/api/finance'
import { useMemo, useState } from 'react'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, RefreshCw } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router'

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
import type { ResultPeriodMode } from '@/features/dashboard/format'
import {
  DashboardLiveRegion,
  DashboardSection,
} from '@/features/dashboard/components/DashboardAccessibility'
import { DashboardAttention } from '@/features/dashboard/components/DashboardAttention'
import { DashboardEmptyOnboarding } from '@/features/dashboard/components/DashboardEmptyOnboarding'
import { DashboardAnalysisDialog } from '@/features/dashboard/components/DashboardAnalysisDialog'
import { CategorySpendList } from '@/features/dashboard/components/CategorySpendList'
import { DashboardCurrentPositions } from '@/features/dashboard/components/DashboardCurrentPositions'
import { DashboardFilters } from '@/features/dashboard/components/DashboardFilters'
import { DataFreshnessBadge } from '@/components/DataFreshnessBadge'
import { MonthHistoryBars } from '@/features/dashboard/components/MonthHistoryBars'
import {
  MonthResultCard,
  type MonthResultEmptyState,
} from '@/features/dashboard/components/MonthResultCard'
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
import { formatPeriodLabel } from '@/features/dashboard/format'
import { formatCivilMonth, formatMoney, shiftCivilMonth } from '@/lib/format'
import { FIRST_MONTH, lastCivilMonths, monthBounds, useMonthParam } from '@/lib/month/useMonthParam'
import { dateRangeError } from '@/lib/filters'
import { UNCATEGORIZED_CATEGORY_ID } from '@/lib/labels'
import { transactionsPath } from '@/lib/transaction-links'
import { queryKeys } from '@/lib/query-keys'

import { ApiError } from '@/lib/api/problem'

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
  const navigate = useNavigate()
  const visibleFilters = useMemo(() => filtersFromSearchParams(searchParams), [searchParams])
  const monthly = reference.mode === 'month'
  const filters = monthly ? { ...visibleFilters, ...monthBounds(reference.month) } : visibleFilters
  const dateError =
    dateRangeError(reference.from, reference.to, { maxDays: 366 }) ?? reference.error
  const historyMonths = useMemo(() => lastCivilMonths(reference.month, 6), [reference.month])
  const historyFilters = useMemo<DashboardFiltersValue>(() => {
    const first = historyMonths[0]
    const last = historyMonths[historyMonths.length - 1]
    if (!first || !last) {
      return { ...visibleFilters, period: 'MONTH', bucket: 'MONTH' }
    }
    return {
      ...visibleFilters,
      period: 'MONTH',
      bucket: 'MONTH',
      from: monthBounds(first).from,
      to: monthBounds(last).to,
    }
  }, [historyMonths, visibleFilters])

  const analysisOpen = searchParams.get('analise') === '1'
  const [chartView, setChartView] = useState<ChartView>('evolution')

  const summaryQuery = useQuery({
    queryKey: queryKeys.dashboardSummaryFor(filters),
    queryFn: () => dashboardApi.summaryWithRevision(filters),
    enabled: !dateError,
  })
  const categoriesQuery = useQuery({
    queryKey: queryKeys.dashboardCategoriesFor(filters, 'EXPENSE'),
    queryFn: () => dashboardApi.categories(filters, 'EXPENSE'),
    enabled: !dateError,
  })
  const incomeCategoriesQuery = useQuery({
    queryKey: queryKeys.dashboardCategoriesFor(filters, 'INCOME'),
    queryFn: () => dashboardApi.categories(filters, 'INCOME'),
    enabled: !dateError && analysisOpen && chartView === 'income',
  })
  const timeseriesQuery = useQuery({
    queryKey: queryKeys.dashboardTimeseriesFor(filters),
    queryFn: () => dashboardApi.timeseries(filters),
    enabled: !dateError && analysisOpen && chartView === 'evolution',
  })
  const historyQuery = useQuery({
    queryKey: queryKeys.dashboardTimeseriesFor(historyFilters),
    queryFn: () => dashboardApi.timeseries(historyFilters),
    enabled: monthly && !dateError,
  })
  const accountsQuery = useQuery({ queryKey: queryKeys.accounts, queryFn: accountsApi.accounts })
  const categoryListQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: categoriesApi.categories,
  })
  const syncStatusQuery = useQuery({ queryKey: queryKeys.syncStatus, queryFn: syncApi.syncStatus })

  const summary = summaryQuery.data?.summary
  const expenseUnknown = summary?.expenseQuality?.coverage === 'UNKNOWN'
  const categories = categoriesQuery.data ?? []
  const incomeCategories = incomeCategoriesQuery.data ?? []
  const buckets = timeseriesQuery.data ?? []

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
    enabled: emptyCandidate && !dateError,
  })
  const emptyConfirmed =
    emptyCandidate && emptyProofQuery.isSuccess && (emptyProofQuery.data?.items.length ?? 0) === 0
  const emptyState: MonthResultEmptyState = emptyConfirmed
    ? 'confirmed'
    : emptyCandidate && emptyProofQuery.isError
      ? 'failed'
      : emptyCandidate && emptyProofQuery.isLoading
        ? 'checking'
        : 'none'
  const emptyPeriod = emptyConfirmed

  const noAccountsOrConnections =
    accountsQuery.isSuccess &&
    (accountsQuery.data?.items.length ?? 0) === 0 &&
    (summary?.balanceQuality.connectionCount ?? 0) === 0 &&
    (summary?.balanceQuality.manualAccountCount ?? 0) === 0
  const filtered = hasAdvancedFilters(visibleFilters)
  const resultMode: ResultPeriodMode = monthly
    ? 'month'
    : reference.mode === 'week'
      ? 'week'
      : reference.mode === 'year'
        ? 'year'
        : 'interval'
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
    params.delete('analise')
    setSearchParams(params)
  }

  function setAnalysisOpen(open: boolean) {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous)
      if (open) next.set('analise', '1')
      else next.delete('analise')
      return next
    })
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

  /**
   * Todo total e toda categoria do Início abre a lista de Transações do mesmo recorte. A lista
   * já aplica a janela do mês, a categoria e a conta, então o total exibido é o que originou o
   * clique; o drawer de drill-down não existe mais.
   */
  function openTransactions(slice: Parameters<typeof transactionsPath>[0]) {
    navigate(transactionsPath(slice))
  }

  function sliceOfPeriod() {
    return monthly
      ? { month: reference.month }
      : { from: summary?.periodStart, to: summary?.periodEnd }
  }

  function drillCategory(category: DashboardCategory) {
    const uncategorized = category.categoryId === UNCATEGORIZED_CATEGORY_ID
    openTransactions({
      ...sliceOfPeriod(),
      categoryId: uncategorized ? undefined : category.categoryId,
      uncategorized,
      accountId: visibleFilters.accountIds?.length === 1 ? visibleFilters.accountIds[0] : undefined,
      type: visibleFilters.type,
    })
  }

  function drillBucket(bucket: DashboardBucket) {
    openTransactions({ from: bucket.start, to: previousDay(bucket.end) })
  }

  const header = (
    <PageHeader
      title="Início"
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
      onMonthChange={(month) => reference.setMonth(month)}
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

      <MonthResultCard
        summary={summary}
        month={reference.month}
        mode={resultMode}
        emptyState={emptyState}
        onRetryEmptyProof={() => void emptyProofQuery.refetch()}
        onOpenAnalysis={() => setAnalysisOpen(true)}
      />

      {monthly ? (
        <MonthHistoryBars
          buckets={historyQuery.data ?? []}
          selectedMonth={reference.month}
          onSelectMonth={(month) => reference.setMonth(month)}
          isLoading={historyQuery.isLoading}
          isError={historyQuery.isError}
          onRetry={() => void historyQuery.refetch()}
        />
      ) : null}

      <CategorySpendList
        categories={categories}
        month={reference.month}
        monthly={monthly}
        periodStart={summary.periodStart}
        periodEnd={summary.periodEnd}
        filters={visibleFilters}
        coverage={summary.expenseQuality?.coverage}
      />

      <DashboardCurrentPositions
        summary={summary}
        noEligibleBalanceAccounts={noEligibleBalanceAccounts}
      />

      <DataFreshnessBadge
        quality={summary.balanceQuality}
        connections={syncStatusQuery.data?.connections}
        lastSuccessfulSyncAt={summary.lastSuccessfulSyncAt}
        loading={syncStatusQuery.isLoading}
        error={syncStatusQuery.isError}
        onRetry={() => void syncStatusQuery.refetch()}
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
      ) : null}

      <DashboardAnalysisDialog
        open={analysisOpen}
        onClose={() => setAnalysisOpen(false)}
        description={`${periodLabel} · Evolução e distribuições do recorte atual.`}
      >
        <DashboardSection id="primary-chart" title="Análise do período">
          <DashboardPrimaryChart
            view={chartView}
            onViewChange={setChartView}
            buckets={buckets}
            categories={categories}
            incomeCategories={incomeCategories}
            selectedCategoryId={visibleFilters.categoryId}
            selectedStart={visibleFilters.from}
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
            onShowAllCategories={() => openTransactions(sliceOfPeriod())}
          />
        </DashboardSection>
      </DashboardAnalysisDialog>
    </div>
  )
}

function previousDay(value: string): string {
  const date = new Date(`${value}T12:00:00Z`)
  if (Number.isNaN(date.getTime())) return value
  date.setUTCDate(date.getUTCDate() - 1)
  return date.toISOString().slice(0, 10)
}
