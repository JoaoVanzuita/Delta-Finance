import { useSearchParams } from 'react-router'

import { currentCivilMonth, monthBounds, shiftCivilMonth } from '@/lib/format'

export { monthBounds }
export const FIRST_MONTH = '0001-01'
export const LAST_MONTH = '9999-12'

export function isCivilMonth(value: string | null | undefined): value is string {
  return !!value && /^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$/.test(value)
}

/** Últimos `count` meses civis terminando em `month`, truncando no primeiro mês suportado. */
export function lastCivilMonths(month: string, count = 6): string[] {
  if (!isCivilMonth(month) || count <= 0) return []
  const months: string[] = []
  let cursor = month
  for (let index = 0; index < count; index += 1) {
    months.unshift(cursor)
    if (cursor === FIRST_MONTH) break
    cursor = shiftCivilMonth(cursor, -1)
  }
  return months
}

function isCivilDate(value: string): boolean {
  const month = value.slice(0, 7)
  return (
    isCivilMonth(month) &&
    /^[0-9]{4}-[0-9]{2}-(0[1-9]|[12][0-9]|3[01])$/.test(value) &&
    value <= monthBounds(month).to
  )
}

type PeriodSurface = 'dashboard' | 'transactions' | 'monthly'
type MonthMode = 'month' | 'interval' | 'week' | 'year' | 'all'

export function readMonthPeriod(params: URLSearchParams, surface: PeriodSurface = 'monthly') {
  const explicit = params.get('month')
  const from = surface === 'monthly' ? undefined : (params.get('from') ?? undefined)
  const to = surface === 'monthly' ? undefined : (params.get('to') ?? undefined)
  const validFrom = from !== undefined && isCivilDate(from)
  const validTo = to !== undefined && isCivilDate(to)
  const month = isCivilMonth(explicit)
    ? explicit
    : (validFrom ? from : validTo ? to : currentCivilMonth()).slice(0, 7)
  const period = params.get('period')
  let mode: MonthMode = 'month'
  let error: string | undefined
  if (from !== undefined || to !== undefined) {
    mode = 'interval'
    if ((from !== undefined && !validFrom) || (to !== undefined && !validTo)) {
      error = 'Informe datas válidas para consultar o intervalo.'
    } else if (from && to && from > to) {
      error = 'A data inicial deve ser anterior ou igual à data final.'
    }
  } else if (surface === 'dashboard' && period === 'WEEK') {
    mode = 'week'
  } else if (surface === 'dashboard' && period === 'YEAR') {
    mode = 'year'
  } else if (surface === 'transactions' && params.get('range') === 'all') {
    mode = 'all'
  }
  return { month, mode, from, to, error }
}

export function useMonthParam(surface: PeriodSurface = 'monthly') {
  const [params, setParams] = useSearchParams()
  const reference = readMonthPeriod(params, surface)

  function setMonth(month: string, clear: readonly string[] = []) {
    if (!isCivilMonth(month) || (reference.mode === 'month' && month === reference.month)) return
    const next = new URLSearchParams(params)
    next.set('month', month)
    for (const key of ['from', 'to', 'period', 'range', ...clear]) next.delete(key)
    setParams(next)
  }

  return { ...reference, setMonth }
}
