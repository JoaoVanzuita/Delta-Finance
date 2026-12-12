import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react'

import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { ListChecks, Search, SlidersHorizontal, X } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { MonthHeader } from '@/components/ui/v2'
import { PageFrame } from '@/components/ui/v2/PageFrame'
import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { BatchPreviewDialog } from '@/features/transactions/components/BatchPreviewDialog'
import { BatchToolbar } from '@/features/transactions/components/BatchToolbar'
import { CorrectionDialog } from '@/features/transactions/components/CorrectionDialog'
import { ExtratoList } from '@/features/transactions/components/ExtratoList'
import { ExtratoTotalsBar } from '@/features/transactions/components/ExtratoTotalsBar'
import { TransactionDetailSheet } from '@/features/transactions/components/TransactionDetailSheet'
import { TransactionFiltersSheet } from '@/features/transactions/components/TransactionFiltersSheet'
import { buildExtratoSections } from '@/features/transactions/extrato'
import {
  fetchExtratoPage,
  otherIncomeExtraCategoryIds,
  type ExtratoPage,
} from '@/features/transactions/extrato-query'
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
import {
  accountsApi,
  categoriesApi,
  tagsApi,
  transactionsApi,
  type Transaction,
} from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { cn } from '@/lib/cn'
import { formatDate, formatMoney } from '@/lib/format'
import {
  CARD_UNDETAILED_CATEGORY_ID,
  CARD_UNDETAILED_CATEGORY_NAME,
  TRANSACTION_ORIGIN_LABELS,
  TRANSACTION_STATUS_LABELS,
  TRANSACTION_TYPE_LABELS,
} from '@/lib/labels'
import { isCivilMonth, readMonthPeriod } from '@/lib/month/useMonthParam'
import { queryKeys } from '@/lib/query-keys'

const SEARCH_DEBOUNCE_MS = 300
const PAGE_SIZE = 100

type BatchRequest = ComponentProps<typeof BatchPreviewDialog>['request'] & {
  excludedFromAnalysis?: boolean
}

const ICON_BUTTON =
  'relative flex size-11 items-center justify-center rounded-pill text-ink-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus'

/** Extrato: mês, totais fixos, lista por dia, filtros em folha e detalhe ao lado (F31). */
export function TransactionsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { key: locationKey } = useLocation()
  const reference = readMonthPeriod(searchParams, 'transactions')
  const filters = useMemo(() => filtersFromSearchParams(searchParams), [searchParams])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(Boolean(filters.q))
  const [searchDraft, setSearchDraft] = useState({ entry: locationKey, value: filters.q ?? '' })
  if (searchDraft.entry !== locationKey) {
    setSearchDraft({ entry: locationKey, value: filters.q ?? '' })
  }
  const searchInput = searchDraft.value
  const [detailId, setDetailId] = useState<string | null>(null)
  const [correcting, setCorrecting] = useState<Transaction | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set())
  const [selectAllResults, setSelectAllResults] = useState(false)
  const [batchRequest, setBatchRequest] = useState<BatchRequest | null>(null)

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
  const accounts = useMemo(() => accountsQuery.data?.items ?? [], [accountsQuery.data])
  const categories = useMemo(() => categoriesQuery.data?.items ?? [], [categoriesQuery.data])
  const tags = tagsQuery.data?.tags ?? []
  const extraCategoryIds = useMemo(
    () => otherIncomeExtraCategoryIds(normalizedFilters, categories),
    [normalizedFilters, categories],
  )
  const filterSignature = JSON.stringify(normalizedFilters)
  const lastFilterSignature = useRef(filterSignature)
  useEffect(() => {
    if (lastFilterSignature.current === filterSignature) return
    lastFilterSignature.current = filterSignature
    setSelecting(false)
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
      setSearchParams(params, { replace: true })
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timeout)
  }, [searchInput, filters.q, searchParams, setSearchParams])

  // "Outras receitas" precisa saber se "Outros" tem a categoria irmã (Pix) antes de buscar.
  const categoriesReady = !normalizedFilters.categoryId || categoriesQuery.isSuccess
  const transactionsQuery = useInfiniteQuery({
    queryKey: queryKeys.transactionSearch({ ...normalizedFilters, extraCategoryIds }),
    queryFn: ({ pageParam }) =>
      fetchExtratoPage(normalizedFilters, extraCategoryIds, pageParam, PAGE_SIZE),
    initialPageParam: undefined as ExtratoPage['cursors'] | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.cursors : undefined),
    enabled: !filterError && categoriesReady,
    // Respostas obsoletas não substituem o termo mais recente.
    staleTime: 0,
  })

  const accountNames = new Map(
    accounts.map((account) => [account.id, account.alias ?? account.institutionName ?? 'Conta']),
  )
  const categoryNames = new Map(categories.map((category) => [category.id, category.name] as const))
  categoryNames.set(CARD_UNDETAILED_CATEGORY_ID, CARD_UNDETAILED_CATEGORY_NAME)
  const tagNames = new Map(tags.map((tag) => [tag.id, tag.name] as const))
  const pages = transactionsQuery.data?.pages ?? []
  const loaded = pages.flatMap((page) => page.items)
  const firstPage = pages[0]
  const total = firstPage?.total ?? null
  const sections = useMemo(() => buildExtratoSections(loaded), [loaded])

  const toConfirmActive = filters.toConfirm === 'true'
  const activeFilters = filterCount({ ...filters, q: undefined })
  const searchActive = Boolean(filters.q?.trim())
  const hasAnyFilter = hasActiveFilters(filters)
  const cardUndetailedActive = filters.categoryId === CARD_UNDETAILED_CATEGORY_ID
  const isIndexUnavailable =
    transactionsQuery.error instanceof ApiError &&
    transactionsQuery.error.code === 'SEARCH_INDEX_UNAVAILABLE'
  const isRateLimited =
    transactionsQuery.error instanceof ApiError &&
    transactionsQuery.error.code === 'SEARCH_RATE_LIMITED'

  function applyFilters(next: TransactionFilterState) {
    setSelecting(false)
    setSelectedIds(new Set())
    setExcludedIds(new Set())
    setSelectAllResults(false)
    setSearchParams(
      searchParamsFromFilters({
        ...next,
        month: next.month ?? reference.month,
        q: next.q === filters.q ? searchInput.trim() || undefined : next.q,
        minAmount: next.minAmount ? normalizeAmountInput(next.minAmount) : undefined,
        maxAmount: next.maxAmount ? normalizeAmountInput(next.maxAmount) : undefined,
      }),
      { replace: false },
    )
    setDetailId(null)
  }

  function removeFilter(key: keyof TransactionFilterState) {
    applyFilters({ ...filters, [key]: undefined })
  }

  function selectMonth(month: string) {
    if (!isCivilMonth(month) || (reference.mode === 'month' && month === reference.month)) return
    applyFilters({ ...filters, month, from: undefined, to: undefined, range: undefined })
  }

  function startSelecting(id?: string) {
    setSelecting(true)
    if (id) setSelectedIds(new Set([id]))
  }

  function stopSelecting() {
    setSelecting(false)
    setSelectedIds(new Set())
    setExcludedIds(new Set())
    setSelectAllResults(false)
  }

  function selectAllCurrentFilter() {
    setSelectAllResults(true)
    setSelectedIds(new Set())
    setExcludedIds(new Set())
  }

  function toggleSelection(id: string) {
    const flip = (current: Set<string>) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    }
    if (selectAllResults) setExcludedIds(flip)
    else setSelectedIds(flip)
  }

  const isSelected = (id: string) => (selectAllResults ? !excludedIds.has(id) : selectedIds.has(id))
  const selectedCount = selectAllResults
    ? Math.max(0, (total ?? 0) - excludedIds.size)
    : selectedIds.size

  function filterFields() {
    return {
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
      prefix: filters.prefix !== 'false',
      minAmount: filters.minAmount ? normalizeAmountInput(filters.minAmount) : undefined,
      maxAmount: filters.maxAmount ? normalizeAmountInput(filters.maxAmount) : undefined,
    }
  }

  function selectionScope(): Partial<BatchRequest> & { selectionMode: 'SELECTION' | 'ALL_FILTER' } {
    return selectAllResults
      ? {
          selectionMode: 'ALL_FILTER',
          excludedTransactionIds: [...excludedIds],
          excludedFromAnalysis: normalizedFilters.excludedFromAnalysis,
          ...filterFields(),
        }
      : { selectionMode: 'SELECTION', transactionIds: [...selectedIds] }
  }

  function previewCategory(categoryId: string) {
    const scope = selectionScope()
    setBatchRequest(
      selectAllResults
        ? {
            mode: 'ALL_FILTER',
            categoryId,
            tagId: filters.tagId,
            excludedTransactionIds: scope.excludedTransactionIds,
            ...filterFields(),
          }
        : { mode: 'SELECTION', categoryId, tagId: filters.tagId, transactionIds: [...selectedIds] },
    )
  }

  function previewTag(tagId: string, add: boolean) {
    setBatchRequest({
      mode: add ? 'ADD_TAG' : 'REMOVE_TAG',
      targetTagId: tagId,
      tagId: selectAllResults ? filters.tagId : filters.tagId,
      ...selectionScope(),
    })
  }

  function previewExcluded(excluded: boolean) {
    setBatchRequest({
      mode: 'SET_EXCLUDED',
      targetExcludedFromAnalysis: excluded,
      ...(selectAllResults ? { tagId: filters.tagId } : {}),
      ...selectionScope(),
    })
  }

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
      className="inline-flex min-h-11 items-center text-copy font-medium text-primary"
    >
      {returnLabel}
    </Link>
  ) : null
  const retryAfter =
    transactionsQuery.error instanceof ApiError
      ? transactionsQuery.error.retryAfterSeconds
      : undefined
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

  const chips: Array<{ key: keyof TransactionFilterState; label: string }> = []
  if (toConfirmActive) chips.push({ key: 'toConfirm', label: 'A confirmar' })
  if (filters.excludedFromAnalysis === 'true')
    chips.push({ key: 'excludedFromAnalysis', label: 'Não contam' })
  if (filters.accountId)
    chips.push({
      key: 'accountId',
      label: `Conta: ${accountNames.get(filters.accountId) ?? 'Conta'}`,
    })
  if (filters.categoryId)
    chips.push({
      key: 'categoryId',
      label: `Categoria: ${categoryNames.get(filters.categoryId) ?? 'Categoria'}`,
    })
  if (filters.uncategorized === 'true') chips.push({ key: 'uncategorized', label: 'Sem categoria' })
  if (filters.tagId)
    chips.push({ key: 'tagId', label: `Tag: ${tagNames.get(filters.tagId) ?? 'Tag'}` })
  if (filters.currency) chips.push({ key: 'currency', label: `Moeda: ${filters.currency}` })
  if (filters.prefix === 'false') chips.push({ key: 'prefix', label: 'Prefixo desativado' })
  if (filters.status)
    chips.push({
      key: 'status',
      label: `Estado: ${TRANSACTION_STATUS_LABELS[filters.status] ?? filters.status}`,
    })
  if (filters.type)
    chips.push({
      key: 'type',
      label: `Tipo: ${TRANSACTION_TYPE_LABELS[filters.type] ?? filters.type}`,
    })
  if (filters.origin)
    chips.push({
      key: 'origin',
      label: `Origem: ${TRANSACTION_ORIGIN_LABELS[filters.origin] ?? filters.origin}`,
    })
  if (filters.minAmount)
    chips.push({
      key: 'minAmount',
      label: `Mínimo: ${filters.currency ? formatMoney(filters.minAmount, filters.currency) : filters.minAmount.replace('.', ',')}`,
    })
  if (filters.maxAmount)
    chips.push({
      key: 'maxAmount',
      label: `Máximo: ${filters.currency ? formatMoney(filters.maxAmount, filters.currency) : filters.maxAmount.replace('.', ',')}`,
    })

  const trailing = (
    <>
      <button
        type="button"
        aria-label={searchOpen ? 'Fechar busca' : 'Buscar'}
        aria-expanded={searchOpen}
        onClick={() => setSearchOpen((open) => !open)}
        className={ICON_BUTTON}
      >
        <Search aria-hidden="true" className="size-5" />
      </button>
      <button
        type="button"
        aria-label={activeFilters > 0 ? `Filtros, ${activeFilters} ativos` : 'Filtros'}
        onClick={() => setFiltersOpen(true)}
        className={ICON_BUTTON}
      >
        <SlidersHorizontal aria-hidden="true" className="size-5" />
        {activeFilters > 0 ? (
          <span
            aria-hidden="true"
            className="absolute top-2 right-2 size-2 rounded-pill bg-primary"
          />
        ) : null}
      </button>
      {!selecting ? (
        <button
          type="button"
          onClick={() => startSelecting()}
          aria-label="Selecionar"
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-2 text-copy font-medium text-primary"
        >
          <ListChecks aria-hidden="true" className="size-5" />
          <span>Selecionar</span>
        </button>
      ) : null}
    </>
  )

  return (
    <PageFrame
      width="narrow"
      className={selecting ? '-mt-5 pb-48 md:pb-28 lg:mt-0' : '-mt-5 pb-6 lg:mt-0'}
    >
      {reference.mode === 'month' ? (
        <MonthHeader
          month={reference.month}
          onChange={selectMonth}
          trailing={trailing}
          className="px-0 pt-0 pb-0"
        />
      ) : (
        <header className="flex items-center justify-between pb-1.5 pt-3.5">
          <h1 className="text-title font-semibold">Extrato</h1>
          <div className="flex items-center gap-2">{trailing}</div>
        </header>
      )}

      {searchOpen ? (
        <div className="relative pb-2">
          <label className="block">
            <span className="sr-only">{searchInputLabel}</span>
            <Input
              type="search"
              autoFocus
              value={searchInput}
              onChange={(event) =>
                setSearchDraft({ entry: locationKey, value: event.target.value })
              }
              placeholder={searchInputLabel}
            />
          </label>
        </div>
      ) : null}

      <ValueVisibilityProvider>
        <ExtratoTotalsBar
          filters={normalizedFilters}
          extraCategoryIds={extraCategoryIds}
          enabled={!filterError && categoriesReady}
        />

        {reference.mode !== 'month' || chips.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 pt-3">
            {reference.mode !== 'month' ? (
              <FilterChip label={periodLabel} onRemove={() => selectMonth(reference.month)} />
            ) : null}
            {chips.map((chip) => (
              <FilterChip
                key={chip.key}
                label={chip.label}
                onRemove={() => removeFilter(chip.key)}
              />
            ))}
          </div>
        ) : null}

        {filterError ? (
          <p role="alert" className="pt-3 text-copy text-danger">
            {filterError}
          </p>
        ) : null}

        {transactionsQuery.isLoading ? (
          <div className="space-y-2 pt-4" role="status" aria-live="polite">
            <span className="sr-only">Carregando transações…</span>
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-14 rounded-card" />
            ))}
          </div>
        ) : null}

        {!filterError && transactionsQuery.isError ? (
          <Alert
            className="mt-4"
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

        {!filterError && transactionsQuery.isSuccess && loaded.length === 0 ? (
          <div className="mt-6 text-center">
            <h2 className="text-section-title font-semibold text-ink">
              {cardUndetailedActive
                ? 'Fatura sem compras individuais'
                : searchActive
                  ? 'Nenhum resultado para esta busca'
                  : toConfirmActive
                    ? 'Tudo em dia'
                    : hasAnyFilter
                      ? 'Nada com estes filtros'
                      : 'Nada neste mês'}
            </h2>
            {cardUndetailedActive ? (
              <p className="mt-1 text-copy text-ink-muted">
                O total da fatura do banco aparece nos totais acima; não há compras individuais.
              </p>
            ) : null}
            {hasAnyFilter ? (
              <Button
                className="mt-3"
                type="button"
                variant="secondary"
                onClick={() => applyFilters({})}
              >
                Limpar filtros
              </Button>
            ) : null}
          </div>
        ) : null}

        {loaded.length > 0 ? (
          <>
            <ExtratoList
              sections={sections}
              accountNames={accountNames}
              categoryNames={categoryNames}
              partial={Boolean(transactionsQuery.hasNextPage)}
              selecting={selecting}
              isSelected={isSelected}
              onOpen={(transaction) => setDetailId(transaction.id)}
              onToggle={toggleSelection}
              onLongPress={startSelecting}
            />
            {transactionsQuery.hasNextPage ? (
              <Button
                type="button"
                variant="secondary"
                className="mt-4 w-full"
                onClick={() => void transactionsQuery.fetchNextPage()}
                loading={transactionsQuery.isFetchingNextPage}
                loadingLabel="Carregando…"
              >
                Carregar mais
              </Button>
            ) : null}
          </>
        ) : null}
      </ValueVisibilityProvider>

      {selecting ? (
        <BatchToolbar
          selectedCount={selectedCount}
          totalCount={total}
          onClear={stopSelecting}
          onSelectAll={total != null ? selectAllCurrentFilter : undefined}
          onPreview={previewCategory}
          tags={tags}
          onPreviewTag={previewTag}
          onPreviewExcluded={previewExcluded}
        />
      ) : null}

      {fromInvestments && !detail && !(directTransactionId && directDetailQuery.isError)
        ? originReturn
        : null}

      {filtersOpen ? (
        <TransactionFiltersSheet
          onClose={() => setFiltersOpen(false)}
          value={filters}
          accounts={accounts}
          categories={categories}
          tags={tags}
          onApply={applyFilters}
        />
      ) : null}

      {directTransactionId && directDetailQuery.isError ? (
        <Alert variant="warning" title="Lançamento indisponível">
          <p>O lançamento não está disponível para este usuário.</p>
          <Link
            to={returnTo ?? '/transactions'}
            className="mt-2 inline-block text-primary underline underline-offset-4"
          >
            {returnTo ? returnLabel : 'Voltar para o Extrato'}
          </Link>
        </Alert>
      ) : null}

      <TransactionDetailSheet
        open={Boolean(detail)}
        transaction={detail}
        onClose={closeDetail}
        returnLink={originReturn}
        accountName={detail ? (accountNames.get(detail.accountId) ?? 'Conta') : undefined}
        onCorrect={openCorrection}
      />

      {correcting ? (
        <CorrectionDialog transaction={correcting} onClose={() => setCorrecting(null)} />
      ) : null}

      {batchRequest ? (
        <BatchPreviewDialog open request={batchRequest} onClose={() => setBatchRequest(null)} />
      ) : null}
    </PageFrame>
  )
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remover filtro ${label}`}
      className={cn(
        'relative inline-flex min-h-9 items-center gap-1 rounded-pill bg-track py-1 pr-3 pl-3 after:absolute after:-inset-y-1 after:inset-x-0 after:content-[""] text-secondary font-medium text-ink',
        'hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
      )}
    >
      {label}
      <X aria-hidden="true" className="size-3.5 text-ink-muted" />
    </button>
  )
}
