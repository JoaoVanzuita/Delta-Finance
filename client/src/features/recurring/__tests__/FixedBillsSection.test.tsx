import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { accountsApi, categoriesApi, recurringApi } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

import { FixedBillsSection } from '../components/FixedBillsSection'
import { occurrence } from './fixtures'

function bill(overrides: Partial<typeof occurrence>) {
  return { ...occurrence, ...overrides }
}

describe('FixedBillsSection', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(accountsApi, 'accounts').mockResolvedValue({ items: [] })
    vi.spyOn(categoriesApi, 'categories').mockResolvedValue({ items: [] })
    vi.spyOn(recurringApi, 'rules').mockResolvedValue({ items: [], nextCursor: null })
    vi.spyOn(recurringApi, 'agenda').mockResolvedValue({
      items: [
        bill({
          id: 'a',
          name: 'Internet',
          status: 'PAID',
          amount: '100.00',
          expectedOn: '2027-05-02',
        }),
        bill({
          id: 'b',
          name: 'Academia',
          status: 'DUE',
          amount: '300.00',
          expectedOn: '2027-05-20',
        }),
        bill({
          id: 'c',
          name: 'Aluguel',
          status: 'OVERDUE',
          amount: '530.00',
          expectedOn: '2027-05-05',
        }),
        bill({
          id: 'd',
          name: 'Seguro',
          status: 'DUE',
          amount: '50.00',
          skipped: true,
          expectedOn: '2027-05-25',
        }),
      ],
      nextCursor: null,
      today: '2027-05-10',
      zone: 'America/Sao_Paulo',
      generatedThrough: '2027-12-31',
      coverage: { complete: true, gapFrom: null, gapTo: null },
    })
  })

  it('mostra quanto falta no cabeçalho e o vencimento no subtítulo', async () => {
    renderWithProviders(<FixedBillsSection month="2027-05" />)
    const section = (await screen.findByRole('heading', { name: 'Contas fixas' })).closest(
      'section',
    )!
    await screen.findByText('Aluguel')
    expect(within(section).getByText(/^Falta/)).toHaveTextContent(/Falta\s*R\$\s*830,00/)
    expect(within(section).getByText('1 de 3 pagas')).toBeInTheDocument()
    expect(within(section).getByText('Venceu dia 05')).toBeInTheDocument()
    expect(within(section).getByText('Vence dia 20')).toBeInTheDocument()
    expect(within(section).getByText('Paga')).toBeInTheDocument()
    expect(within(section).queryByText('05')).not.toBeInTheDocument()
  })
})
