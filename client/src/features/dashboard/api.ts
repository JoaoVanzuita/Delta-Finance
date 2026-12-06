import { api } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'

export type DashboardSummary = components['schemas']['DashboardSummary']
export type DashboardBalanceQuality = components['schemas']['DashboardBalanceQuality']
export type DashboardInvoiceAttention = components['schemas']['DashboardInvoiceAttention']
export type DashboardCategory = components['schemas']['DashboardCategory']
export type DashboardBucket = components['schemas']['DashboardBucket']
export type ReportEntry = components['schemas']['ReportEntry']
export type ReportEntryPage = components['schemas']['ReportEntryPage']

export type DashboardPeriod = 'WEEK' | 'MONTH' | 'YEAR'

/** Categoria sintética devolvida pelo servidor para lançamentos sem categoria. */
export const UNCATEGORIZED_CATEGORY_ID = '00000000-0000-0000-0000-000000000000'

export interface DashboardFilters {
  readonly period?: DashboardPeriod
  /** Granularidade explícita da série mensal do Início. */
  readonly bucket?: 'MONTH'
  readonly from?: string
  readonly to?: string
  readonly accountIds?: readonly string[]
  readonly categoryId?: string
  readonly type?: string
  readonly origin?: string
  readonly minAmount?: string
  readonly maxAmount?: string
  /** Usado no drill-down para manter o mesmo sentido do gráfico de categoria. */
  readonly direction?: 'EXPENSE' | 'INCOME'
}

function queryString(filters: DashboardFilters, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams()
  if (filters.period) params.set('period', filters.period)
  if (filters.bucket) params.set('bucket', filters.bucket)
  if (filters.from) params.set('from', filters.from)
  if (filters.to) params.set('to', filters.to)
  for (const accountId of filters.accountIds ?? []) params.append('accountId', accountId)
  if (filters.categoryId) params.set('categoryId', filters.categoryId)
  if (filters.type) params.set('type', filters.type)
  if (filters.origin) params.set('origin', filters.origin)
  if (filters.minAmount) params.set('minAmount', filters.minAmount)
  if (filters.maxAmount) params.set('maxAmount', filters.maxAmount)
  if (filters.direction) params.set('direction', filters.direction)
  for (const [key, value] of Object.entries(extra)) {
    if (value) params.set(key, value)
  }
  const query = params.toString()
  return query ? `?${query}` : ''
}

export const dashboardApi = {
  summary: (filters: DashboardFilters) =>
    api.get<DashboardSummary>(`/dashboard/summary${queryString(filters)}`),
  summaryWithRevision: async (
    filters: DashboardFilters,
  ): Promise<{ summary: DashboardSummary; revision: string | null }> => {
    const response = await api.getWithMeta<DashboardSummary>(
      `/dashboard/summary${queryString(filters)}`,
    )
    return {
      summary: response.data,
      revision: response.headers.get('Spending-Revision'),
    }
  },
  categories: (filters: DashboardFilters, direction: 'EXPENSE' | 'INCOME' = 'EXPENSE') =>
    api.get<DashboardCategory[]>(`/dashboard/categories${queryString(filters, { direction })}`),
  timeseries: (filters: DashboardFilters) =>
    api.get<DashboardBucket[]>(`/dashboard/timeseries${queryString(filters)}`),
  entries: (filters: DashboardFilters, cursor?: string, limit = 25) =>
    api.get<ReportEntryPage>(
      `/reports/entries${queryString(filters, {
        cursor: cursor ?? '',
        limit: String(limit),
      })}`,
    ),
  contributions: (
    filters: DashboardFilters,
    expectedRevision: string,
    cursor?: string,
    limit = 25,
  ) =>
    api.get<ReportEntryPage>(
      `/reports/entries${queryString(filters, {
        view: 'CONTRIBUTIONS',
        expectedRevision: cursor ? '' : expectedRevision,
        cursor: cursor ?? '',
        limit: String(limit),
      })}`,
    ),
}
