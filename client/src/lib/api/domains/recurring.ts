import type { components } from '@/lib/api/schema'

import { api } from '../client'

type Schemas = components['schemas']

export type RecurringSettings = Schemas['RecurringSettings']
export type RecurringRule = Schemas['RecurringRule']
export type RecurringRuleList = Schemas['RecurringRuleList']
export type RecurringRuleInput = Schemas['RecurringRuleCreateRequest']
export type RecurringRuleChanges = Schemas['RecurringRuleUpdateRequest']
export type RecurringOccurrence = Schemas['RecurringOccurrence']
export type RecurringOccurrenceDetail = Schemas['RecurringOccurrenceDetail']
export type RecurringAgenda = Schemas['RecurringAgenda']
export type RecurringSummary = Schemas['RecurringSummary']
export type RecurringGroup = Schemas['RecurringGroup']
export type RecurringImpact = Schemas['RecurringImpact']
export type RecurringTransaction = Schemas['RecurringTransaction']
export type RecurringExtract = Schemas['RecurringExtract']
export type RecurringCandidate = Schemas['RecurringCandidate']
export type RecurringCandidatePage = Schemas['RecurringCandidatePage']
export type RecurringPreview = Schemas['RecurringPreview']
export type RecurringMatchOutcome = Schemas['RecurringMatchOutcome']
export type RecurringHistory = Schemas['RecurringHistory']
export type RecurringHistoryEntry = Schemas['RecurringHistoryEntry']
export type RecurringMode = RecurringPreview['mode']
export type RecurringLifecycleAction = Schemas['RecurringLifecycleRequest']['action']

export interface AgendaQuery {
  readonly from: string
  readonly to: string
  readonly accountId?: string
  readonly categoryId?: string
  readonly cursor?: string
}

export interface CandidateQuery {
  readonly mode: RecurringMode
  readonly from?: string
  readonly to?: string
  readonly cursor?: string
}

function query(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value)
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

const occurrence = (id: string) => `/recurring/occurrences/${encodeURIComponent(id)}`
const rule = (id: string) => `/recurring/rules/${encodeURIComponent(id)}`

export const recurringApi = {
  settings: () => api.get<RecurringSettings>('/recurring/settings'),
  updateSettings: (horizonDays: number, expectedVersion: number) =>
    api.put<RecurringSettings>('/recurring/settings', { horizonDays, expectedVersion }),
  rules: (cursor?: string) =>
    api.get<RecurringRuleList>(`/recurring/rules${query({ cursor, pageSize: '100' })}`),
  createRule: (input: RecurringRuleInput, key?: string) =>
    api.post<RecurringRule>('/recurring/rules', input, key),
  updateRule: (id: string, changes: RecurringRuleChanges) =>
    api.patch<RecurringRule>(rule(id), changes),
  lifecycle: (
    id: string,
    action: RecurringLifecycleAction,
    expectedVersion: number,
    key?: string,
  ) => api.post<RecurringRule>(`${rule(id)}/lifecycle`, { action, expectedVersion }, key),
  history: (id: string, cursor?: string) =>
    api.get<RecurringHistory>(`${rule(id)}/history${query({ cursor })}`),
  agenda: (params: AgendaQuery) =>
    api.get<RecurringAgenda>(`/recurring/occurrences${query({ ...params, pageSize: '100' })}`),
  summary: (from: string, to: string) =>
    api.get<RecurringSummary>(`/recurring/summary${query({ from, to })}`),
  occurrence: (id: string) => api.get<RecurringOccurrenceDetail>(occurrence(id)),
  decide: (id: string, action: 'SKIP' | 'REOPEN', expectedVersion: number, key?: string) =>
    api.post<Schemas['RecurringDecisionOutcome']>(
      `${occurrence(id)}/decision`,
      { action, expectedVersion },
      key,
    ),
  candidates: (id: string, params: CandidateQuery) =>
    api.get<RecurringCandidatePage>(`${occurrence(id)}/candidates${query({ ...params })}`),
  preview: (id: string, transactionId: string, mode: RecurringMode) =>
    api.post<RecurringPreview>(`${occurrence(id)}/preview`, { transactionId, mode }),
  confirm: (id: string, input: Schemas['RecurringMatchRequest'], key?: string) =>
    api.post<RecurringMatchOutcome>(`${occurrence(id)}/matches`, input, key),
  ignore: (id: string, transactionId: string, expectedVersion: number, key?: string) =>
    api.post<Schemas['RecurringIgnoreOutcome']>(
      `${occurrence(id)}/ignore`,
      { transactionId, expectedVersion },
      key,
    ),
  undo: (matchId: string, expectedVersion: number, key?: string) =>
    api.post<Schemas['RecurringUndoOutcome']>(
      `/recurring/matches/${encodeURIComponent(matchId)}/undo`,
      { expectedVersion },
      key,
    ),
}
