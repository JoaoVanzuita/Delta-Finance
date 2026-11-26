export interface TransactionFilterState {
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
}

export function filtersFromSearchParams(params: URLSearchParams): TransactionFilterState {
  const categoryId = params.get('categoryId') || undefined
  const uncategorized = params.get('uncategorized') === 'true' ? 'true' : undefined
  return {
    q: params.get('q') || undefined,
    prefix: params.get('prefix') === 'false' ? 'false' : undefined,
    accountId: params.get('accountId') || undefined,
    // "Sem categoria" e categoria são mutuamente exclusivos; a URL nunca preserva os dois.
    categoryId: uncategorized ? undefined : categoryId,
    uncategorized,
    currency: params.get('currency') || undefined,
    status: params.get('status') || undefined,
    type: params.get('type') || undefined,
    origin: params.get('origin') || undefined,
    from: params.get('from') || undefined,
    to: params.get('to') || undefined,
    minAmount: params.get('minAmount') || undefined,
    maxAmount: params.get('maxAmount') || undefined,
  }
}

export function searchParamsFromFilters(filters: TransactionFilterState): URLSearchParams {
  const params = new URLSearchParams()
  const uncategorized = filters.uncategorized === 'true'
  for (const [key, value] of Object.entries(filters)) {
    if (!value) continue
    if (uncategorized && key === 'categoryId') continue
    if (!uncategorized && key === 'uncategorized') continue
    params.set(key, value)
  }
  return params
}

export function filterCount(filters: TransactionFilterState): number {
  return Object.values(filters).filter(Boolean).length
}

export function hasActiveFilters(filters: TransactionFilterState): boolean {
  return Object.entries(filters).some(([key, value]) => key !== 'q' && Boolean(value))
}

export { amountRangeError, dateRangeError, normalizeAmountInput } from '@/lib/filters'
