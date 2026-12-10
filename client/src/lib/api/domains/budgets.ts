import type { components } from '@/lib/api/schema'

import { api } from '../client'

export type BudgetMonth = components['schemas']['BudgetMonth']
export type BudgetGroup = components['schemas']['BudgetGroup']
export type BudgetQuality = components['schemas']['BudgetQuality']
export type BudgetLimit = components['schemas']['BudgetLimit']
export type BudgetLimitList = components['schemas']['BudgetLimitList']
export type BudgetLimitInput = components['schemas']['BudgetLimitRequest']
export type BudgetEntryPage = components['schemas']['BudgetEntryPage']
export type BudgetEntry = components['schemas']['BudgetEntry']

export const BUDGET_PRECONDITION_HEADER = 'Budget-Precondition'
export const SPENDING_REVISION_HEADER = 'Spending-Revision'

/** Alcance da edição: daqui em diante (padrão) ou só o mês pedido (ADR-0028). */
export type BudgetApply = 'FROM_HERE' | 'ONLY_THIS_MONTH'

function applyQuery(apply?: BudgetApply): string {
  return apply === 'ONLY_THIS_MONTH' ? '?apply=ONLY_THIS_MONTH' : ''
}

export type BudgetScope = 'GENERAL' | 'CATEGORY' | 'UNCATEGORIZED'
export type BudgetEntryView = 'CONTRIBUTIONS' | 'EXCLUSIONS'

export interface BudgetMonthResult {
  readonly month: BudgetMonth
  readonly revision: string | null
}

export interface BudgetEntryQuery {
  readonly scope: BudgetScope
  readonly categoryId?: string
  readonly view?: BudgetEntryView
  readonly expectedRevision?: string
  readonly cursor?: string
  readonly pageSize?: number
}

export const budgetsApi = {
  month: async (month: string): Promise<BudgetMonthResult> => {
    const response = await api.getWithMeta<BudgetMonth>(
      `/budgets/months/${encodeURIComponent(month)}`,
    )
    return {
      month: response.data,
      revision: response.headers.get(SPENDING_REVISION_HEADER),
    }
  },
  limits: (month: string) =>
    api.get<BudgetLimitList>(`/budgets/months/${encodeURIComponent(month)}/limits`),
  putGeneral: (month: string, input: BudgetLimitInput, precondition: string, apply?: BudgetApply) =>
    api.put<BudgetLimit>(
      `/budgets/months/${encodeURIComponent(month)}/limits/general${applyQuery(apply)}`,
      input,
      { [BUDGET_PRECONDITION_HEADER]: precondition },
    ),
  putCategory: (
    month: string,
    categoryId: string,
    input: BudgetLimitInput,
    precondition: string,
    apply?: BudgetApply,
  ) =>
    api.put<BudgetLimit>(
      `/budgets/months/${encodeURIComponent(month)}/limits/categories/${encodeURIComponent(categoryId)}${applyQuery(apply)}`,
      input,
      { [BUDGET_PRECONDITION_HEADER]: precondition },
    ),
  deleteGeneral: (month: string, precondition: string, apply?: BudgetApply) =>
    api.delete<void>(
      `/budgets/months/${encodeURIComponent(month)}/limits/general${applyQuery(apply)}`,
      { [BUDGET_PRECONDITION_HEADER]: precondition },
    ),
  deleteCategory: (month: string, categoryId: string, precondition: string, apply?: BudgetApply) =>
    api.delete<void>(
      `/budgets/months/${encodeURIComponent(month)}/limits/categories/${encodeURIComponent(categoryId)}${applyQuery(apply)}`,
      { [BUDGET_PRECONDITION_HEADER]: precondition },
    ),
  entries: (month: string, query: BudgetEntryQuery) => {
    const params = new URLSearchParams({
      scope: query.scope,
      pageSize: String(query.pageSize ?? 50),
    })
    if (query.categoryId) params.set('categoryId', query.categoryId)
    if (query.view) params.set('view', query.view)
    if (query.expectedRevision) params.set('expectedRevision', query.expectedRevision)
    if (query.cursor) params.set('cursor', query.cursor)
    return api.get<BudgetEntryPage>(
      `/budgets/months/${encodeURIComponent(month)}/entries?${params.toString()}`,
    )
  },
}
