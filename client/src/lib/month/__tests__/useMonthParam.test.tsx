import { act, render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { lastCivilMonths, monthBounds, readMonthPeriod, useMonthParam } from '../useMonthParam'
import { shiftCivilMonth } from '@/lib/format'

describe('mês civil no endereço', () => {
  it.each([
    ['month=2024-02&range=all&to=2025-07-31', '2024-02', 'interval', undefined],
    ['to=2025-07-31', '2025-07', 'interval', undefined],
    ['month=2024-02&period=WEEK', '2024-02', 'week', undefined],
    ['month=2024-02&period=YEAR', '2024-02', 'year', undefined],
    ['month=2024-02&range=all', '2024-02', 'all', undefined],
    ['month=2024-02&period=MONTH', '2024-02', 'month', undefined],
    ['month=2024-02&from=2025-02-29', '2024-02', 'interval', true],
    ['month=2024-02&from=2025-04-02&to=2025-04-01', '2024-02', 'interval', true],
  ])('interpreta %s', (query, month, mode, invalid) => {
    const period = readMonthPeriod(new URLSearchParams(query), 'dashboard')
    expect(period.month).toBe(month)
    expect(period.mode).toBe(mode === 'all' ? 'month' : mode)
    expect(Boolean(period.error)).toBe(Boolean(invalid))
    if (mode === 'all') {
      expect(readMonthPeriod(new URLSearchParams(query), 'transactions').mode).toBe('all')
    }
  })

  it('usa São Paulo e calcula os limites sem tratar anos baixos como 1900', () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2027-01-01T01:00:00Z'))
      expect(readMonthPeriod(new URLSearchParams('month=0000-01')).month).toBe('2026-12')
      expect(monthBounds('0004-02').to).toBe('0004-02-29')
      expect(monthBounds('0099-02').to).toBe('0099-02-28')
      expect(shiftCivilMonth('0001-12', 1)).toBe('0002-01')
      expect(shiftCivilMonth('9999-12', 1)).toBe('9999-12')
    } finally {
      vi.useRealTimers()
    }
  })

  it('calcula os últimos seis meses civis e trunca no primeiro suportado', () => {
    expect(lastCivilMonths('2026-03')).toEqual([
      '2025-10',
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
      '2026-03',
    ])
    expect(lastCivilMonths('0001-03')).toEqual(['0001-01', '0001-02', '0001-03'])
    expect(lastCivilMonths('inválido')).toEqual([])
  })

  it('preserva parâmetros repetidos e cria histórico somente ao trocar o recorte', async () => {
    let current!: ReturnType<typeof useMonthParam>
    function Probe() {
      current = useMonthParam()
      return null
    }
    const router = createMemoryRouter([{ path: '/', element: <Probe /> }], {
      initialEntries: ['/?month=2024-02&accountId=a&accountId=b'],
    })
    render(<RouterProvider router={router} />)
    act(() => current.setMonth('2024-02'))
    expect(router.state.historyAction).toBe('POP')
    act(() => current.setMonth('2024-03'))
    expect(router.state.historyAction).toBe('PUSH')
    expect(router.state.location.search).toBe('?month=2024-03&accountId=a&accountId=b')
    await act(() => router.navigate(-1))
    expect(current.month).toBe('2024-02')
  })
})
