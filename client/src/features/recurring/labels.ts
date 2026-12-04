import { ApiError } from '@/lib/api/problem'
import type {
  RecurringCandidate,
  RecurringHistoryEntry,
  RecurringOccurrence,
  RecurringRule,
} from '@/lib/api/finance'
import { currentCivilMonth, formatCivilMonth } from '@/lib/format'

export const OCCURRENCE_STATES: Record<RecurringOccurrence['state'], string> = {
  UPCOMING: 'Prevista',
  DUE: 'Prevista para hoje',
  OVERDUE: 'Sem correspondência',
  MATCHED: 'Associada',
  SKIPPED: 'Pulada',
}

export const OPEN_STATES: ReadonlySet<RecurringOccurrence['state']> = new Set([
  'UPCOMING',
  'DUE',
  'OVERDUE',
])

export const RULE_STATES: Record<RecurringRule['state'], string> = {
  ACTIVE: 'Ativa',
  PAUSED: 'Pausada',
  ENDED: 'Encerrada',
}

export const FREQUENCIES: Record<RecurringRule['frequency'], string> = {
  WEEKLY: 'Semanal',
  MONTHLY: 'Mensal',
  YEARLY: 'Anual',
}

export const HISTORY_ACTIONS: Record<RecurringHistoryEntry['action'], string> = {
  CREATED: 'Regra criada',
  EDITED: 'Regra alterada',
  PAUSED: 'Regra pausada',
  RESUMED: 'Regra retomada',
  ENDED: 'Regra encerrada',
  SKIPPED: 'Ocorrência pulada',
  REOPENED: 'Ocorrência reaberta',
  SUGGESTION_IGNORED: 'Sugestão ignorada',
  MATCH_CONFIRMED: 'Associação confirmada',
  MATCH_UNDONE: 'Associação desfeita',
  MATCH_INVALIDATED: 'Associação invalidada',
}

export const HISTORY_REASONS: Record<string, string> = {
  SOURCE_REMOVED: 'O lançamento saiu do extrato',
  SOURCE_CHANGED: 'O lançamento mudou no extrato',
  SOURCE_INELIGIBLE: 'O lançamento deixou de ser compatível',
  SOURCE_DISCARDED: 'Os dados do extrato foram removidos',
}

export const DIVERGENCES: Record<RecurringCandidate['divergences'][number], string> = {
  AMOUNT_DIFFERS: 'Valor diferente',
  DATE_OUTSIDE_WINDOW: 'Data distante',
  CATEGORY_DIFFERS: 'Categoria diferente',
  PREVIOUSLY_IGNORED: 'Ignorado antes',
}

export const ACCOUNT_REMOVED = 'A conta bancária foi removida. Escolha outra para retomar a regra.'
export const SOURCE_PURGED =
  'Os dados do extrato foram removidos. Consulte o histórico da previsão.'
export const NO_DESCRIPTION = 'Lançamento sem descrição'

export function openLabel(direction: 'INCOME' | 'EXPENSE'): string {
  return direction === 'INCOME' ? 'Receitas ainda previstas' : 'Despesas ainda previstas'
}

export function registeredLabel(direction: 'INCOME' | 'EXPENSE'): string {
  return direction === 'INCOME'
    ? 'Receita já registrada no extrato'
    : 'Despesa já registrada no extrato'
}

/** “Todas as previsões de maio”; o ano só aparece quando não é o corrente. */
export function monthScope(month: string): string {
  const label =
    month.slice(0, 4) === currentCivilMonth().slice(0, 4)
      ? formatCivilMonth(month).replace(/ de \d{4}$/, '')
      : formatCivilMonth(month)
  return `Todas as previsões de ${label}`
}

export function monthBounds(month: string): { from: string; to: string } {
  const [year = 2000, number = 1] = month.split('-').map(Number)
  const last = new Date(Date.UTC(year, number, 0)).getUTCDate()
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` }
}

export function accountName(account: {
  readonly alias?: string
  readonly institutionName?: string
  readonly providerName?: string | null
}): string {
  return account.alias || account.providerName || account.institutionName || 'Conta bancária'
}

/** Normaliza “1.234,56” ou “1234.56” para o decimal do contrato; `null` quando inválido. */
export function parseAmount(text: string): string | null {
  const trimmed = text.trim()
  const normalized = trimmed.includes(',') ? trimmed.replace(/\./g, '').replace(',', '.') : trimmed
  return /^\d+(\.\d{1,2})?$/.test(normalized) && /[1-9]/.test(normalized) ? normalized : null
}

/** Primeira data curta de uma cadência mensal ou anual ancorada no fim do mês. */
export function nextShortDate(first: string, frequency: RecurringRule['frequency']): string | null {
  const [year, month, day] = first.split('-').map(Number)
  if (!year || !month || !day || day < 29 || frequency === 'WEEKLY') return null
  const step = frequency === 'MONTHLY' ? 1 : 12
  for (let index = 1; index <= 48; index += 1) {
    const total = month - 1 + index * step
    const last = new Date(Date.UTC(year, total + 1, 0))
    if (last.getUTCDate() < day) return last.toISOString().slice(0, 10)
  }
  return null
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.status === 401 ? 'Sua sessão expirou. Entre novamente.' : error.message
  }
  return 'Não foi possível concluir a operação.'
}
