import {
  accountsApi,
  categoriesApi,
  tagsApi,
  transactionsApi,
  type Transaction,
} from '@/lib/api/finance'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Plus, Search, SlidersHorizontal, X } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { MonthStepper } from '@/components/ui/month-stepper'
import { isCivilMonth, readMonthPeriod } from '@/lib/month/useMonthParam'
import { PageHeader } from '@/components/ui/page-header'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { CorrectionDialog } from '@/features/transactions/components/CorrectionDialog'
import { BatchPreviewDialog } from '@/features/transactions/components/BatchPreviewDialog'
import { BatchToolbar } from '@/features/transactions/components/BatchToolbar'
import { RuleFormDialog, type RuleSeed } from '@/features/categorization/components/RuleFormDialog'
import { TransactionDetailDrawer } from '@/features/transactions/components/TransactionDetailDrawer'
import { TransactionFiltersDrawer } from '@/features/transactions/components/TransactionFiltersDrawer'
import { TransactionTotalsBar } from '@/features/transactions/components/TransactionTotalsBar'
import { coverageLabel } from '@/features/transactions/coverage'
import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { TransactionRow } from '@/features/transactions/components/TransactionRow'
import {
  amountRangeError,
  effectiveTransactionFilters,
  filterCount,
  filtersFromSearchParams,
  hasActiveFilters,
  normalizeAmountInput,
  searchParamsFromFilters,
  type TransactionFilterState,
} from '@/features/transactions/filters'
import { formatDate, formatMoney, formatRelativeDate, plural } from '@/lib/format'
import {
  CARD_UNDETAILED_CATEGORY_ID,
  CARD_UNDETAILED_CATEGORY_NAME,
  TRANSACTION_ORIGIN_LABELS,
  TRANSACTION_STATUS_LABELS,
  TRANSACTION_TYPE_LABELS,
} from '@/lib/labels'
import { queryKeys } from '@/lib/query-keys'
import { cn } from '@/lib/cn'
import { ApiError } from '@/lib/api/problem'

const SEARCH_DEBOUNCE_MS = 300
const UNCATEGORIZED_VALUE = '__uncategorized__'

const COMMON_TYPE_OPTIONS = [
  { value: 'DEBIT', label: 'Despesa' },
  { value: 'CREDIT', label: 'Receita' },
  { value: 'TRANSFER', label: 'Transferência' },
  { value: 'REFUND', label: 'Reembolso' },
  { value: 'CHARGEBACK', label: 'Chargeback' },
  { value: 'ADJUSTMENT', label: 'Ajuste' },
]

/** Lista de transações com período e filtros na URL. */
export function TransactionsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { key: locationKey } = useLocation()
  const reference = readMonthPeriod(searchParams, 'transactions')
  const filters = useMemo(() => filtersFromSearchParams(searchParams), [searchParams])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [searchDraft, setSearchDraft] = useState({ entry: locationKey, value: filters.q ?? '' })
  if (searchDraft.entry !== locationKey) {
    setSearchDraft({ entry: locationKey, value: filters.q ?? '' })
  }
  const searchInput = searchDraft.value
  function setSearchInput(value: string) {
    setSearchDraft({ entry: locationKey, value })
  }
  const [detailId, setDetailId] = useState<string | null>(null)
  const [correcting, setCorrecting] = useState<Transaction | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set())
  const [selectAllResults, setSelectAllResults] = useState(false)
  const [batchRequest, setBatchRequest] = useState<{
    mode: 'SIMILAR' | 'SELECTION' | 'ALL_FILTER' | 'SET_EXCLUDED' | 'ADD_TAG' | 'REMOVE_TAG'
    categoryId?: string
    tagId?: string
    targetTagId?: string
    targetExcludedFromAnalysis?: boolean
    selectionMode?: 'SELECTION' | 'ALL_FILTER'
    transactionIds?: string[]
    excludedTransactionIds?: string[]
    referenceTransactionId?: string
    accountId?: string
    categoryFilterId?: string
    uncategorized?: boolean
    type?: string
    status?: string
    origin?: string
    from?: string
    to?: string
    currency?: string
    q?: string
    prefix?: boolean
    minAmount?: string
    maxAmount?: string
    excludedFromAnalysis?: boolean
  } | null>(null)
  const [ruleSeed, setRuleSeed] = useState<RuleSeed | null>(null)

  const accountsQuery = useQuery({ queryKey: queryKeys.accounts, queryFn: accountsApi.accounts })
  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: categoriesApi.categories,
  })
  const tagsQuery = useQuery({
    queryKey: queryKeys.tagsIncludingArchived,
    queryFn: () => tagsApi.tags(true),
  })
  const filterError = reference.error ?? amountRangeError(filters.minAmount, filters.maxAmount)
  const normalizedFilters = useMemo(() => effectiveTransactionFilters(filters), [filters])
  const filterSignature = JSON.stringify(normalizedFilters)
  const lastFilterSignature = useRef(filterSignature)
  useEffect(() => {
    if (lastFilterSignature.current === filterSignature) {
      return
    }
    lastFilterSignature.current = filterSignature
    setSelectedIds(new Set())
    setExcludedIds(new Set())
    setSelectAllResults(false)
    setBatchRequest(null)
  }, [filterSignature])

  useEffect(() => {
    const next = searchInput.trim()
    if (next === (filters.q ?? '')) return
    const timeout = window.setTimeout(() => {
      const params = new URLSearchParams(searchParams)
      if (next) params.set('q', next)
      else params.delete('q')
      params.delete('page')
      setSearchParams(params, { replace: true })
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timeout)
  }, [searchInput, filters.q, searchParams, setSearchParams])

  const transactionsQuery = useInfiniteQuery({
    queryKey: queryKeys.transactionSearch(normalizedFilters),
    queryFn: ({ pageParam }) =>
      transactionsApi.transactions({
        ...normalizedFilters,
        cursor: pageParam,
        limit: 50,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? (last.nextCursor ?? undefined) : undefined),
    enabled: !filterError,
    // Respostas obsoletas não substituem o termo mais recente.
    staleTime: 0,
  })

  const requestedPage = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = transactionsQuery
  const loadedPageCount = transactionsQuery.data?.pages.length ?? 0
  const fetchStartedAtPageCount = useRef(0)
  useEffect(() => {
    if (requestedPage <= 1 || loadedPageCount >= requestedPage) {
      fetchStartedAtPageCount.current = 0
      return
    }
    if (!hasNextPage || isFetchingNextPage) {
      return
    }
    // Dispara uma busca por página carregada; ao chegar a próxima, o efeito roda de novo.
    if (fetchStartedAtPageCount.current === loadedPageCount) {
      return
    }
    fetchStartedAtPageCount.current = loadedPageCount
    void fetchNextPage()
  }, [requestedPage, loadedPageCount, hasNextPage, isFetchingNextPage, fetchNextPage])

  const accounts = accountsQuery.data?.items ?? []
  const categories = categoriesQuery.data?.items ?? []
  const tags = tagsQuery.data?.tags ?? []
  const tagNames = new Map(tags.map((tag) => [tag.id, tag.name] as const))
  const accountNames = new Map(
    accounts.map((account) => [account.id, account.alias ?? account.institutionName ?? 'Conta']),
  )
  const categoryNames = new Map(categories.map((category) => [category.id, category.name] as const))
  const cardUndetailedActive = filters.categoryId === CARD_UNDETAILED_CATEGORY_ID
  categoryNames.set(CARD_UNDETAILED_CATEGORY_ID, CARD_UNDETAILED_CATEGORY_NAME)
  const pages = transactionsQuery.data?.pages ?? []
  const visiblePages = pages.slice(0, requestedPage)
  const hasCachedNextPage = requestedPage < pages.length
  const loaded = visiblePages.flatMap((page) => page.items)
  const firstPage = visiblePages[0]
  const total = firstPage?.total ?? null
  const coverage = firstPage?.coverage ?? null
  const ordered = [...loaded].sort(
    (left, right) => right.postedOn.localeCompare(left.postedOn) || right.id.localeCompare(left.id),
  )

  const groups = new Map<string, Transaction[]>()
  for (const transaction of ordered) {
    const current = groups.get(transaction.postedOn) ?? []
    current.push(transaction)
    groups.set(transaction.postedOn, current)
  }

  const toConfirmActive = filters.toConfirm === 'true'
  const toConfirmCount = firstPage?.toConfirmCount ?? 0
  const activeFilters = filterCount(filters)
  const searchActive = Boolean(filters.q?.trim())
  const hasAnyFilter = hasActiveFilters(filters)
  const isIndexUnavailable =
    transactionsQuery.error instanceof ApiError &&
    transactionsQuery.error.code === 'SEARCH_INDEX_UNAVAILABLE'
  const isRateLimited =
    transactionsQuery.error instanceof ApiError &&
    transactionsQuery.error.code === 'SEARCH_RATE_LIMITED'

  function applyFilters(next: TransactionFilterState, keepDraft = true) {
    const q = keepDraft && next.q === filters.q ? searchInput.trim() || undefined : next.q
    setSelectedIds(new Set())
    setExcludedIds(new Set())
    setSelectAllResults(false)
    setSearchParams(
      searchParamsFromFilters({
        ...next,
        month: next.month ?? reference.month,
        q,
        minAmount: next.minAmount ? normalizeAmountInput(next.minAmount) : undefined,
        maxAmount: next.maxAmount ? normalizeAmountInput(next.maxAmount) : undefined,
      }),
      { replace: false },
    )
    setDetailId(null)
  }

  function removeFilter(key: keyof TransactionFilterState) {
    applyFilters({ ...filters, [key]: undefined }, key !== 'q')
  }

  function selectMonth(month: string) {
    if (!isCivilMonth(month) || (reference.mode === 'month' && month === reference.month)) return
    applyFilters({ ...filters, month, from: undefined, to: undefined, range: undefined })
  }

  function loadMore() {
    const nextPage = requestedPage + 1
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('page', String(nextPage))
    setSearchParams(nextParams, { replace: false })
    if (!hasCachedNextPage) {
      void transactionsQuery.fetchNextPage()
    }
  }

  function selectAllCurrentFilter() {
    setSelectAllResults(true)
    setSelectedIds(new Set())
    setExcludedIds(new Set())
  }

  function clearSelection() {
    setSelectedIds(new Set())
    setExcludedIds(new Set())
    setSelectAllResults(false)
  }

  function toggleSelection(transactionId: string, checked: boolean) {
    if (selectAllResults) {
      setExcludedIds((current) => {
        const next = new Set(current)
        if (checked) {
          next.delete(transactionId)
        } else {
          next.add(transactionId)
        }
        return next
      })
      return
    }
    setSelectedIds((current) => {
      const next = new Set(current)
      if (checked) {
        next.add(transactionId)
      } else {
        next.delete(transactionId)
      }
      return next
    })
  }

  const selectedCount = selectAllResults
    ? Math.max(0, (total ?? 0) - excludedIds.size)
    : selectedIds.size

  function openCorrection(transaction: Transaction) {
    setDetailId(null)
    setCorrecting(transaction)
  }

  function closeDetail() {
    setDetailId(null)
    if (searchParams.get('transactionId')) {
      const next = new URLSearchParams(searchParams)
      next.delete('transactionId')
      setSearchParams(next, { replace: true })
    }
  }

  const directTransactionId = searchParams.get('transactionId')
  const returnToParam = searchParams.get('returnTo')
  const fromInvestments =
    returnToParam === '/investments' || Boolean(returnToParam?.startsWith('/investments?'))
  const returnTo =
    fromInvestments || returnToParam?.startsWith('/budgets')
      ? (returnToParam ?? undefined)
      : undefined
  const returnLabel = fromInvestments ? 'Voltar para Investimentos' : 'Voltar à composição'
  const directDetailQuery = useQuery({
    queryKey: queryKeys.transactionDetail(directTransactionId ?? ''),
    queryFn: () => transactionsApi.transaction(directTransactionId as string),
    enabled:
      Boolean(directTransactionId) &&
      !loaded.some((transaction) => transaction.id === directTransactionId),
    retry: false,
  })
  const activeDetailId = detailId ?? directTransactionId
  const detail =
    loaded.find((transaction) => transaction.id === activeDetailId) ??
    directDetailQuery.data ??
    null
  const originReturn = returnTo ? (
    <Link
      to={returnTo}
      className="inline-flex min-h-11 items-center text-body-sm font-semibold text-action underline underline-offset-4"
    >
      {returnLabel}
    </Link>
  ) : null
  const retryAfter =
    transactionsQuery.error instanceof ApiError
      ? transactionsQuery.error.retryAfterSeconds
      : undefined
  const emptySearchMessage =
    coverage?.status === 'FULL'
      ? 'Tente outro termo ou ajuste o período e os filtros.'
      : coverage?.status === 'REBUILDING'
        ? 'A busca está sendo atualizada; ainda não cobre todo o histórico.'
        : coverage?.status === 'PARTIAL'
          ? 'A busca pode não encontrar itens ainda não atualizados.'
          : 'A cobertura da busca ainda não foi confirmada.'
  const searchInputLabel =
    reference.mode === 'month'
      ? 'Buscar neste mês'
      : reference.mode === 'interval'
        ? 'Buscar neste intervalo'
        : 'Buscar no histórico'
  const periodLabel =
    reference.mode === 'all'
      ? 'Todo o histórico'
      : [
          reference.from !== undefined ? `De ${formatDate(reference.from)}` : '',
          reference.to !== undefined ? `Até ${formatDate(reference.to)}` : '',
        ]
          .filter(Boolean)
          .join(' · ')

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transações"
        actions={
          <Link
            to="/transactions/new"
            className="inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong bg-surface px-3 text-body-sm font-semibold text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            <Plus aria-hidden="true" className="size-4" />
            Formulário completo
          </Link>
        }
      />

      <div className="space-y-3 rounded-panel border border-line bg-surface p-3 shadow-[var(--shadow-card)] sm:p-4">
        {reference.mode === 'month' ? (
          <MonthStepper month={reference.month} onChange={selectMonth} />
        ) : (
          <FilterChip label={periodLabel} onRemove={() => selectMonth(reference.month)} />
        )}
        {toConfirmActive || toConfirmCount > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={toConfirmActive}
              onClick={() =>
                applyFilters({ ...filters, toConfirm: toConfirmActive ? undefined : 'true' })
              }
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-pill border px-3 text-caption font-semibold transition-colors sm:min-h-9',
                toConfirmActive
                  ? 'border-primary bg-primary text-on-primary'
                  : 'border-line-strong bg-surface text-ink hover:bg-surface-muted',
              )}
            >
              A confirmar ({toConfirmCount})
            </button>
            {toConfirmActive && toConfirmCount === 0 ? (
              <span className="text-caption text-ink-muted">Tudo em dia neste recorte.</span>
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <label className="min-w-0 flex-1 text-body-sm">
            <span className="sr-only">{searchInputLabel}</span>
            <span className="relative block">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
              />
              <Input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder={searchInputLabel}
                className="pl-9"
              />
            </span>
          </label>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setFiltersOpen(true)}
            leadingIcon={<SlidersHorizontal aria-hidden="true" className="size-4" />}
          >
            Mais filtros
            {activeFilters > 0 ? (
              <span className="rounded-pill bg-primary px-2 py-0.5 text-caption font-semibold text-on-primary">
                {activeFilters}
                <span className="sr-only"> filtros ativos</span>
              </span>
            ) : null}
          </Button>
          {hasAnyFilter ? (
            <Button type="button" variant="ghost" onClick={() => applyFilters({ q: filters.q })}>
              Limpar filtros
            </Button>
          ) : null}
        </div>

        <div className="grid gap-2 border-t border-line pt-3 sm:grid-cols-3">
          <Field id="quick-filter-account" label="Conta">
            <Select
              id="quick-filter-account"
              value={filters.accountId ?? ''}
              onChange={(event) =>
                applyFilters({ ...filters, accountId: event.target.value || undefined })
              }
            >
              <option value="">Todas</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.alias ?? account.institutionName ?? account.id}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="quick-filter-category" label="Categoria">
            <Select
              id="quick-filter-category"
              value={
                filters.uncategorized === 'true' ? UNCATEGORIZED_VALUE : (filters.categoryId ?? '')
              }
              onChange={(event) => {
                const value = event.target.value
                if (value === UNCATEGORIZED_VALUE) {
                  applyFilters({ ...filters, categoryId: undefined, uncategorized: 'true' })
                } else {
                  applyFilters({
                    ...filters,
                    categoryId: value || undefined,
                    uncategorized: undefined,
                  })
                }
              }}
            >
              <option value="">Todas</option>
              <option value={UNCATEGORIZED_VALUE}>Sem categoria</option>
              {cardUndetailedActive ? (
                <option value={CARD_UNDETAILED_CATEGORY_ID}>{CARD_UNDETAILED_CATEGORY_NAME}</option>
              ) : null}
              {categories
                .filter((category) => category.active)
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
            </Select>
          </Field>
          <Field id="quick-filter-type" label="Tipo">
            <Select
              id="quick-filter-type"
              value={filters.type ?? ''}
              onChange={(event) =>
                applyFilters({ ...filters, type: event.target.value || undefined })
              }
            >
              <option value="">Todos</option>
              {COMMON_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="quick-filter-tag" label="Tag">
            <Select
              id="quick-filter-tag"
              value={filters.tagId ?? ''}
              onChange={(event) =>
                applyFilters({ ...filters, tagId: event.target.value || undefined })
              }
            >
              <option value="">Todas</option>
              {tags.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                  {tag.archivedAt ? ' (arquivada)' : ''}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {searchActive || coverage ? (
          <p className="text-caption text-ink-muted" role="status" aria-live="polite">
            {coverage
              ? coverage.status === 'FULL' && reference.mode !== 'all'
                ? 'Busca completa no período'
                : coverageLabel(coverage.status, coverage.indexedCount, coverage.totalCount)
              : transactionsQuery.isFetching
                ? 'Buscando…'
                : ''}
          </p>
        ) : null}
        {total != null && total > 0 && !selectAllResults ? (
          <div className="flex justify-end">
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              onClick={selectAllCurrentFilter}
            >
              Selecionar todos os {total} resultados
            </Button>
          </div>
        ) : null}

        {activeFilters > 0 ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
            {toConfirmActive ? (
              <FilterChip label="A confirmar" onRemove={() => removeFilter('toConfirm')} />
            ) : null}
            {filters.excludedFromAnalysis === 'true' ? (
              <FilterChip
                label="Ignoradas nas análises"
                onRemove={() => removeFilter('excludedFromAnalysis')}
              />
            ) : null}
            {filters.q ? (
              <FilterChip label={`Busca: ${filters.q}`} onRemove={() => removeFilter('q')} />
            ) : null}
            {filters.accountId ? (
              <FilterChip
                label={`Conta: ${accountNames.get(filters.accountId) ?? 'Conta'}`}
                onRemove={() => removeFilter('accountId')}
              />
            ) : null}
            {filters.categoryId ? (
              <FilterChip
                label={`Categoria: ${categoryNames.get(filters.categoryId) ?? 'Categoria'}`}
                onRemove={() => removeFilter('categoryId')}
              />
            ) : null}
            {filters.uncategorized === 'true' ? (
              <FilterChip label="Sem categoria" onRemove={() => removeFilter('uncategorized')} />
            ) : null}
            {filters.tagId ? (
              <FilterChip
                label={`Tag: ${tagNames.get(filters.tagId) ?? 'Tag'}`}
                onRemove={() => removeFilter('tagId')}
              />
            ) : null}
            {filters.currency ? (
              <FilterChip
                label={`Moeda: ${filters.currency}`}
                onRemove={() => removeFilter('currency')}
              />
            ) : null}
            {filters.prefix === 'false' ? (
              <FilterChip label="Prefixo desativado" onRemove={() => removeFilter('prefix')} />
            ) : null}
            {filters.status ? (
              <FilterChip
                label={`Estado: ${TRANSACTION_STATUS_LABELS[filters.status] ?? filters.status}`}
                onRemove={() => removeFilter('status')}
              />
            ) : null}
            {filters.type ? (
              <FilterChip
                label={`Tipo: ${TRANSACTION_TYPE_LABELS[filters.type] ?? filters.type}`}
                onRemove={() => removeFilter('type')}
              />
            ) : null}
            {filters.origin ? (
              <FilterChip
                label={`Origem: ${TRANSACTION_ORIGIN_LABELS[filters.origin] ?? filters.origin}`}
                onRemove={() => removeFilter('origin')}
              />
            ) : null}
            {filters.minAmount ? (
              <FilterChip
                label={amountFilterLabel('Mínimo', filters.minAmount, filters.currency)}
                onRemove={() => removeFilter('minAmount')}
              />
            ) : null}
            {filters.maxAmount ? (
              <FilterChip
                label={amountFilterLabel('Máximo', filters.maxAmount, filters.currency)}
                onRemove={() => removeFilter('maxAmount')}
              />
            ) : null}
          </div>
        ) : null}

        {filterError ? (
          <p role="alert" className="text-body-sm text-expense">
            {filterError}
          </p>
        ) : null}
      </div>

      <ValueVisibilityProvider>
        <TransactionTotalsBar
          filters={normalizedFilters}
          enabled={!filterError}
          onSelectMonth={selectMonth}
          selectedMonth={reference.mode === 'month' ? reference.month : undefined}
        />
      </ValueVisibilityProvider>

      {transactionsQuery.isLoading ? (
        <div className="space-y-2" role="status" aria-live="polite">
          <span className="sr-only">Carregando transações…</span>
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-16 rounded-card" />
          ))}
        </div>
      ) : null}

      {!filterError && transactionsQuery.isError ? (
        <Alert
          variant="danger"
          title={
            isIndexUnavailable
              ? 'A busca está indisponível'
              : isRateLimited
                ? 'Muitas buscas em pouco tempo'
                : 'Não foi possível carregar as transações'
          }
        >
          {transactionsQuery.error instanceof ApiError
            ? transactionsQuery.error.message
            : 'Tente novamente em instantes.'}
          {isRateLimited && retryAfter ? ` Tente novamente em ${retryAfter}s.` : ''}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-2 min-h-11"
            onClick={() => void transactionsQuery.refetch()}
          >
            Tentar novamente
          </Button>
        </Alert>
      ) : null}

      {!filterError && transactionsQuery.isSuccess && ordered.length === 0 ? (
        <div className="rounded-card border border-dashed border-line-strong bg-surface p-6">
          <h2 className="text-section-title font-semibold text-ink">
            {cardUndetailedActive
              ? 'Fatura sem compras individuais'
              : searchActive
                ? 'Nenhum resultado para esta busca'
                : toConfirmActive
                  ? 'Tudo em dia'
                  : hasAnyFilter
                    ? 'Nenhuma transação com estes filtros'
                    : 'Nenhuma transação neste mês'}
          </h2>
          <p className="mt-1 max-w-prose text-body-sm text-ink-muted">
            {cardUndetailedActive
              ? 'O total da fatura do banco aparece na barra de totais acima e não há compras individuais para listar.'
              : searchActive
                ? emptySearchMessage
                : toConfirmActive
                  ? 'Não há transferências ou pagamentos de fatura aguardando decisão neste recorte.'
                  : hasAnyFilter
                    ? 'Nenhuma movimentação corresponde aos filtros.'
                    : 'Escolha outro mês para consultar suas transações.'}
          </p>
          {hasAnyFilter ? (
            <Button
              className="mt-4"
              type="button"
              variant="secondary"
              onClick={() => applyFilters({})}
            >
              Limpar filtros
            </Button>
          ) : null}
        </div>
      ) : null}

      {ordered.length > 0 ? (
        <>
          <div className="space-y-5">
            {Array.from(groups.entries()).map(([date, dayTransactions]) => (
              <section key={date} aria-labelledby={`day-${date}`} className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id={`day-${date}`} className="text-body-sm font-semibold text-ink">
                    {formatRelativeDate(date)}
                    <span className="ml-2 font-normal text-ink-muted">{formatDate(date)}</span>
                  </h2>
                  <span className="text-caption text-ink-muted">
                    {plural(dayTransactions.length, 'lançamento', 'lançamentos')}
                  </span>
                </div>
                <ul
                  aria-labelledby={`day-${date}`}
                  className="divide-y divide-line rounded-card border border-line bg-surface"
                >
                  {dayTransactions.map((transaction) => (
                    <TransactionRow
                      key={transaction.id}
                      transaction={transaction}
                      accountName={accountNames.get(transaction.accountId) ?? 'Conta'}
                      categoryName={
                        transaction.categoryName ??
                        (transaction.categoryId
                          ? (categoryNames.get(transaction.categoryId) ?? 'Sem categoria')
                          : 'Sem categoria')
                      }
                      selected={
                        selectAllResults
                          ? !excludedIds.has(transaction.id)
                          : selectedIds.has(transaction.id)
                      }
                      onSelectChange={(checked) => toggleSelection(transaction.id, checked)}
                      onDetails={() => setDetailId(transaction.id)}
                      onCorrect={() => openCorrection(transaction)}
                      showDate={false}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>

          {hasCachedNextPage || transactionsQuery.hasNextPage ? (
            <Button
              type="button"
              variant="secondary"
              onClick={loadMore}
              loading={transactionsQuery.isFetchingNextPage}
              loadingLabel="Carregando…"
            >
              Carregar mais
            </Button>
          ) : null}

          {selectedIds.size > 0 || selectAllResults ? (
            <BatchToolbar
              selectedCount={selectedCount}
              totalCount={total}
              onClear={clearSelection}
              onSelectAll={total != null ? selectAllCurrentFilter : undefined}
              onPreview={(categoryId) =>
                setBatchRequest(
                  selectAllResults
                    ? {
                        mode: 'ALL_FILTER',
                        categoryId,
                        tagId: filters.tagId,
                        excludedTransactionIds: [...excludedIds],
                        accountId: filters.accountId,
                        categoryFilterId: filters.categoryId,
                        uncategorized: filters.uncategorized === 'true',
                        type: filters.type,
                        status: filters.status,
                        origin: filters.origin,
                        from: normalizedFilters.from,
                        to: normalizedFilters.to,
                        currency: filters.currency,
                        q: filters.q?.trim() || undefined,
                        prefix: filters.prefix === 'false' ? false : true,
                        minAmount: filters.minAmount
                          ? normalizeAmountInput(filters.minAmount)
                          : undefined,
                        maxAmount: filters.maxAmount
                          ? normalizeAmountInput(filters.maxAmount)
                          : undefined,
                      }
                    : {
                        mode: 'SELECTION',
                        categoryId,
                        tagId: filters.tagId,
                        transactionIds: [...selectedIds],
                      },
                )
              }
              tags={tags}
              onPreviewTag={(tagId, add) =>
                setBatchRequest(
                  selectAllResults
                    ? {
                        mode: add ? 'ADD_TAG' : 'REMOVE_TAG',
                        targetTagId: tagId,
                        tagId: filters.tagId,
                        selectionMode: 'ALL_FILTER',
                        excludedTransactionIds: [...excludedIds],
                        excludedFromAnalysis: normalizedFilters.excludedFromAnalysis,
                        accountId: filters.accountId,
                        categoryFilterId: filters.categoryId,
                        uncategorized: filters.uncategorized === 'true',
                        type: filters.type,
                        status: filters.status,
                        origin: filters.origin,
                        from: normalizedFilters.from,
                        to: normalizedFilters.to,
                        currency: filters.currency,
                        q: filters.q?.trim() || undefined,
                        prefix: filters.prefix === 'false' ? false : true,
                        minAmount: filters.minAmount
                          ? normalizeAmountInput(filters.minAmount)
                          : undefined,
                        maxAmount: filters.maxAmount
                          ? normalizeAmountInput(filters.maxAmount)
                          : undefined,
                      }
                    : {
                        mode: add ? 'ADD_TAG' : 'REMOVE_TAG',
                        targetTagId: tagId,
                        tagId: filters.tagId,
                        selectionMode: 'SELECTION',
                        transactionIds: [...selectedIds],
                      },
                )
              }
              onPreviewExcluded={(excluded) =>
                setBatchRequest(
                  selectAllResults
                    ? {
                        mode: 'SET_EXCLUDED',
                        targetExcludedFromAnalysis: excluded,
                        tagId: filters.tagId,
                        selectionMode: 'ALL_FILTER',
                        excludedTransactionIds: [...excludedIds],
                        excludedFromAnalysis: normalizedFilters.excludedFromAnalysis,
                        accountId: filters.accountId,
                        categoryFilterId: filters.categoryId,
                        uncategorized: filters.uncategorized === 'true',
                        type: filters.type,
                        status: filters.status,
                        origin: filters.origin,
                        from: normalizedFilters.from,
                        to: normalizedFilters.to,
                        currency: filters.currency,
                        q: filters.q?.trim() || undefined,
                        prefix: filters.prefix === 'false' ? false : true,
                        minAmount: filters.minAmount
                          ? normalizeAmountInput(filters.minAmount)
                          : undefined,
                        maxAmount: filters.maxAmount
                          ? normalizeAmountInput(filters.maxAmount)
                          : undefined,
                      }
                    : {
                        mode: 'SET_EXCLUDED',
                        targetExcludedFromAnalysis: excluded,
                        selectionMode: 'SELECTION',
                        transactionIds: [...selectedIds],
                      },
                )
              }
            />
          ) : null}
        </>
      ) : null}

      {fromInvestments && !detail && !(directTransactionId && directDetailQuery.isError)
        ? originReturn
        : null}

      {filtersOpen ? (
        <TransactionFiltersDrawer
          open
          onClose={() => setFiltersOpen(false)}
          value={filters}
          accounts={accounts}
          categories={categories}
          onApply={applyFilters}
        />
      ) : null}

      {directTransactionId && directDetailQuery.isError ? (
        <Alert variant="warning" title="Lançamento indisponível">
          <p>O lançamento não está disponível para este usuário.</p>
          <Link
            to={returnTo ?? '/transactions'}
            className="mt-2 inline-block text-action underline underline-offset-4"
          >
            {returnTo ? returnLabel : 'Voltar para transações'}
          </Link>
        </Alert>
      ) : null}

      <TransactionDetailDrawer
        open={Boolean(detail)}
        transaction={detail}
        onClose={closeDetail}
        returnLink={originReturn}
        accountName={detail ? (accountNames.get(detail.accountId) ?? 'Conta') : undefined}
        categoryName={
          detail?.categoryName ??
          (detail?.categoryId
            ? (categoryNames.get(detail.categoryId) ?? 'Sem categoria')
            : 'Sem categoria')
        }
        onCorrect={openCorrection}
        onApplySimilar={(transaction) => {
          if (!transaction.categoryId) return
          setBatchRequest({
            mode: 'SIMILAR',
            categoryId: transaction.categoryId,
            referenceTransactionId: transaction.id,
          })
        }}
        onCreateRule={(transaction) => {
          setRuleSeed({
            name: `Regra ${(transaction.description ?? 'transação').slice(0, 80)}`,
            matcherKind: 'PHRASE',
            matcherValue: (transaction.description ?? '').slice(0, 120),
            categoryId: transaction.categoryId ?? undefined,
            accountId: transaction.accountId,
            transactionType: transaction.type,
            priority: 500,
          })
        }}
      />

      {correcting ? (
        <CorrectionDialog transaction={correcting} onClose={() => setCorrecting(null)} />
      ) : null}

      {batchRequest ? (
        <BatchPreviewDialog open request={batchRequest} onClose={() => setBatchRequest(null)} />
      ) : null}

      {ruleSeed ? <RuleFormDialog initial={ruleSeed} onClose={() => setRuleSeed(null)} /> : null}
    </div>
  )
}

function amountFilterLabel(prefix: string, value: string, currency?: string): string {
  return `${prefix}: ${currency ? formatMoney(value, currency) : value.replace('.', ',')}`
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex min-h-11 items-center gap-1 rounded-pill border border-line bg-surface-muted py-1 pr-1 pl-3 text-caption font-medium text-ink sm:min-h-9">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remover filtro ${label}`}
        className="inline-flex size-11 items-center justify-center rounded-pill text-ink-muted hover:bg-surface hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus sm:size-7"
      >
        <X aria-hidden="true" className="size-3.5" />
      </button>
    </span>
  )
}
