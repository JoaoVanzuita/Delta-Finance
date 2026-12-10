import { monthBounds, readMonthPeriod } from '@/lib/month/useMonthParam'
import { normalizeAmountInput } from '@/lib/filters'

export interface TransactionFilterState {
  readonly month?: string
  readonly range?: 'all'
  readonly q?: string
  readonly prefix?: string
  readonly accountId?: string
  readonly categoryId?: string
  readonly uncategorized?: string
  readonly currency?: string
  readonly status?: string
  readonly type?: string
  readonly origin?: string
  readonly from?: string
  readonly to?: string
  readonly minAmount?: string
  readonly maxAmount?: string
  readonly toConfirm?: string
  readonly excludedFromAnalysis?: string
  readonly tagId?: string
}

export function filtersFromSearchParams(params: URLSearchParams): TransactionFilterState {
  const categoryId = params.get('categoryId') || undefined
  const uncategorized = params.get('uncategorized') === 'true' ? 'true' : undefined
  // `direction` (IN/OUT) é o apelido que as visões de receitas e gastos usam para o tipo.
  const direction = params.get('direction')
  const typeFromDirection =
    direction === 'IN' ? 'CREDIT' : direction === 'OUT' ? 'DEBIT' : undefined
  return {
    month: params.get('month') || undefined,
    range: params.get('range') === 'all' ? 'all' : undefined,
    q: params.get('q') || undefined,
    prefix: params.get('prefix') === 'false' ? 'false' : undefined,
    accountId: params.get('accountId') || undefined,
    // "Sem categoria" e categoria são mutuamente exclusivos; a URL nunca preserva os dois.
    categoryId: uncategorized ? undefined : categoryId,
    uncategorized,
    currency: params.get('currency') || undefined,
    status: params.get('status') || undefined,
    type: params.get('type') || typeFromDirection,
    origin: params.get('origin') || undefined,
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
    minAmount: params.get('minAmount') || undefined,
    maxAmount: params.get('maxAmount') || undefined,
    toConfirm: params.get('toConfirm') === 'true' ? 'true' : undefined,
    excludedFromAnalysis:
      params.get('excludedFromAnalysis') === 'true'
        ? 'true'
        : params.get('excludedFromAnalysis') === 'false'
          ? 'false'
          : undefined,
    tagId: params.get('tagId') || undefined,
  }
}

export function searchParamsFromFilters(filters: TransactionFilterState): URLSearchParams {
  const params = new URLSearchParams()
  const uncategorized = filters.uncategorized === 'true'
  for (const [key, value] of Object.entries(filters)) {
    if (!value && !((key === 'from' || key === 'to') && value === '')) continue
    if (uncategorized && key === 'categoryId') continue
    if (!uncategorized && key === 'uncategorized') continue
    params.set(key, value)
  }
  return params
}

export function effectiveTransactionFilters(filters: TransactionFilterState) {
  const { month: _month, range: _range, from, to, ...criteria } = filters
  const reference = readMonthPeriod(searchParamsFromFilters(filters), 'transactions')
  return {
    ...criteria,
    ...(reference.mode === 'month' ? monthBounds(reference.month) : { from, to }),
    q: filters.q?.trim() || undefined,
    prefix: filters.prefix !== 'false',
    toConfirm: filters.toConfirm === 'true',
    excludedFromAnalysis:
      filters.excludedFromAnalysis === 'true'
        ? true
        : filters.excludedFromAnalysis === 'false'
          ? false
          : undefined,
    uncategorized: filters.uncategorized === 'true',
    minAmount: filters.minAmount ? normalizeAmountInput(filters.minAmount) : undefined,
    maxAmount: filters.maxAmount ? normalizeAmountInput(filters.maxAmount) : undefined,
  }
}

export function filterCount(filters: TransactionFilterState): number {
  const { month: _month, range, from, to, ...criteria } = filters
  return (
    Object.values(criteria).filter(Boolean).length +
    Number(range !== undefined || from !== undefined || to !== undefined)
  )
}

export function hasActiveFilters(filters: TransactionFilterState): boolean {
  return filterCount({ ...filters, q: undefined }) > 0
}

export { amountRangeError, dateRangeError, normalizeAmountInput } from '@/lib/filters'
