import type { components } from '@/lib/api/schema'

import { api } from '../client'

export type CategoryBatch = components['schemas']['CategoryBatch']
export type CategoryBatchItem = components['schemas']['CategoryBatchItem']
export type CategoryBatchItemPage = components['schemas']['CategoryBatchItemPage']
export type CategoryBatchPreviewRequest = components['schemas']['CategoryBatchPreviewRequest']
export type CategorizationRule = components['schemas']['CategorizationRule']
export type CategorizationRuleRequest = components['schemas']['CategorizationRuleRequest']

function itemsQuery(cursor?: string): string {
  return cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
}

export const categorizationApi = {
  preview: (input: CategoryBatchPreviewRequest) =>
    api.post<CategoryBatch>('/transactions/category-batches/preview', input),
  batch: (id: string) => api.get<CategoryBatch>(`/transactions/category-batches/${id}`),
  batchItems: (id: string, cursor?: string) =>
    api.get<CategoryBatchItemPage>(
      `/transactions/category-batches/${id}/items${itemsQuery(cursor)}`,
    ),
  apply: (id: string) => api.post<CategoryBatch>(`/transactions/category-batches/${id}/apply`, {}),
  undo: (id: string) => api.post<CategoryBatch>(`/transactions/category-batches/${id}/undo`, {}),
  rules: () => api.get<CategorizationRule[]>('/categorization-rules'),
  rule: (id: string) => api.get<CategorizationRule>(`/categorization-rules/${id}`),
  createRule: (input: CategorizationRuleRequest) =>
    api.post<CategorizationRule>('/categorization-rules', input),
  updateRule: (id: string, input: CategorizationRuleRequest) =>
    api.patch<CategorizationRule>(`/categorization-rules/${id}`, input),
  deleteRule: (id: string) => api.delete<void>(`/categorization-rules/${id}`),
  previewRule: (id: string) => api.post<CategoryBatch>(`/categorization-rules/${id}/preview`, {}),
  revertRule: (id: string) =>
    api.post<{ reverted?: number }>(`/categorization-rules/${id}/revert`, {}),
}
