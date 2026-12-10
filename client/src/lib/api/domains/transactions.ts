import type { components } from '@/lib/api/schema'

import { api } from '../client'

export type Transaction = components['schemas']['Transaction']
export type TransactionPage = components['schemas']['TransactionPage']
export type TransactionSummary = components['schemas']['TransactionSummary']
export type CategoryHistory = components['schemas']['CategoryHistory']
export type CategoryHistoryPage = components['schemas']['CategoryHistoryPage']
export type ManualTransactionInput = components['schemas']['ManualTransactionRequest']
export type TransactionCorrectionInput = components['schemas']['TransactionCorrectionRequest']
export type TransactionAnalysisInput = components['schemas']['TransactionAnalysisRequest']
export type TransactionTagUpdateInput = components['schemas']['TransactionTagUpdateRequest']

export interface TransactionFilters {
  readonly cursor?: string
  readonly limit?: number
  readonly q?: string
  readonly prefix?: boolean
  readonly accountId?: string
  readonly categoryId?: string
  readonly uncategorized?: boolean
  readonly currency?: string
  readonly status?: string
  readonly type?: string
  readonly origin?: string
  readonly from?: string
  readonly to?: string
  readonly minAmount?: string
  readonly maxAmount?: string
  readonly toConfirm?: boolean
  readonly excludedFromAnalysis?: boolean
  readonly tagId?: string
}

function transactionQuery(filters: TransactionFilters): string {
  const params = new URLSearchParams()
  if (filters.cursor) params.set('cursor', filters.cursor)
  if (filters.limit) params.set('limit', String(filters.limit))
  if (filters.q) params.set('q', filters.q)
  if (filters.prefix === false) params.set('prefix', 'false')
  if (filters.accountId) params.set('accountId', filters.accountId)
  if (filters.categoryId) params.set('categoryId', filters.categoryId)
  if (filters.uncategorized) params.set('uncategorized', 'true')
  if (filters.currency) params.set('currency', filters.currency)
  if (filters.status) params.set('status', filters.status)
  if (filters.type) params.set('type', filters.type)
  if (filters.origin) params.set('origin', filters.origin)
  if (filters.from) params.set('from', filters.from)
  if (filters.to) params.set('to', filters.to)
  if (filters.minAmount) params.set('minAmount', filters.minAmount)
  if (filters.maxAmount) params.set('maxAmount', filters.maxAmount)
  if (filters.toConfirm) params.set('toConfirm', 'true')
  if (filters.excludedFromAnalysis !== undefined)
    params.set('excludedFromAnalysis', String(filters.excludedFromAnalysis))
  if (filters.tagId) params.set('tagId', filters.tagId)
  const query = params.toString()
  return query ? `?${query}` : ''
}

export const transactionsApi = {
  transactions: (filters: TransactionFilters = {}) =>
    api.get<TransactionPage>(`/transactions${transactionQuery(filters)}`),
  summary: (filters: TransactionFilters = {}) =>
    api.get<TransactionSummary>(`/transactions/summary${transactionQuery(filters)}`),
  transaction: (id: string) => api.get<Transaction>(`/transactions/${id}`),
  transferCandidates: (id: string) =>
    api.get<{ items: components['schemas']['TransferCandidate'][] }>(
      `/transactions/${id}/transfer-candidates`,
    ),
  categoryHistory: (id: string, cursor?: string) =>
    api.get<CategoryHistoryPage>(
      `/transactions/${id}/category-history${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  createTransaction: (input: ManualTransactionInput, idempotencyKey?: string) =>
    api.post<Transaction>('/transactions', input, idempotencyKey),
  correctTransaction: (id: string, input: TransactionCorrectionInput) =>
    api.patch<Transaction>(`/transactions/${id}`, input),
  setAnalysis: (id: string, input: TransactionAnalysisInput) =>
    api.put<Transaction>(`/transactions/${id}/analysis`, input),
  deleteTransaction: (id: string) => api.delete<void>(`/transactions/${id}`),
  replaceTags: (id: string, tagIds: string[]) =>
    api.put<Transaction>(`/transactions/${id}/tags`, { tagIds }),
}
