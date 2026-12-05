import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { TransactionTotalsBar } from '@/features/transactions/components/TransactionTotalsBar'
import type { TransactionFilters } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

const MONTHS = [
  '2025-12',
  ...Array.from({ length: 11 }, (_, index) => `2026-${String(index + 1).padStart(2, '0')}`),
].map((month) => ({ month, expenses: month === '2026-11' ? '31.00' : '0.00' }))

const SUMMARY = {
  scope: 'PERIOD',
  from: '2026-11-01',
  to: '2026-11-30',
  income: '0.00',
  expenses: '31.00',
  result: '-31.00',
  countedCount: 2,
  excluded: [],
  otherCurrencies: [],
  carriedInstallments: null,
  months: MONTHS,
  coverage: null,
}

function respond(body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    ),
  )
}

function render(filters: TransactionFilters, onSelectMonth = vi.fn()) {
  renderWithProviders(
    <ValueVisibilityProvider namespace="teste">
      <TransactionTotalsBar filters={filters} onSelectMonth={onSelectMonth} />
    </ValueVisibilityProvider>,
  )
  return onSelectMonth
}

function series() {
  return screen.findByRole('list', { name: 'Saídas por mês' })
}

function names(list: HTMLElement) {
  return within(list)
    .getAllByRole('button')
    .map((button) => (button.getAttribute('aria-label') ?? '').replace(/\s/g, ' '))
}

describe('saídas por mês', () => {
  afterEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('mostra os 12 meses com o mês final em destaque', async () => {
    respond(SUMMARY)
    render({ q: 'café' })

    const list = await series()
    expect(within(list).getAllByRole('listitem')).toHaveLength(12)
    expect(names(list)[11]).toBe('nov de 2026: R$ 31,00')
    expect(within(list).getByRole('button', { current: 'date' })).toHaveTextContent('nov')
  })

  it('aplica o período do mês tocado', async () => {
    respond(SUMMARY)
    const user = userEvent.setup()
    const onSelectMonth = render({ categoryId: 'cat-1' })

    const list = await series()
    await user.click(within(list).getByRole('button', { name: /^fev/ }))

    expect(onSelectMonth).toHaveBeenCalledWith('2026-02-01', '2026-02-28')
  })

  it('continua disponível quando o mês escolhido não tem lançamentos', async () => {
    respond({ ...SUMMARY, countedCount: 0, expenses: '0.00', result: '0.00' })
    render({ uncategorized: true })

    expect(await series()).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Totais do filtro' })).not.toBeInTheDocument()
  })

  it('não aparece sem busca nem categoria', async () => {
    respond(SUMMARY)
    render({ accountId: 'acc-1' })

    await screen.findByText('Entradas')
    expect(screen.queryByRole('list', { name: 'Saídas por mês' })).not.toBeInTheDocument()
  })

  it('não expõe valores nem proporções quando a máscara está ativa', async () => {
    window.localStorage.setItem('delta.dashboard.visibility.teste', 'true')
    respond(SUMMARY)
    render({ q: 'café' })

    const list = await series()
    expect(list.outerHTML).not.toContain('31,00')
    expect(list.querySelector('[style]')).toBeNull()
    expect(names(list)[11]).toBe('nov de 2026: Valor oculto')
  })
})
