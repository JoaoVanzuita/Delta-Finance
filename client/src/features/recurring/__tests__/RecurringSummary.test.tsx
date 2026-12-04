import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import type { RecurringSummary as Summary } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

import { RecurringSummary } from '../components/RecurringSummary'
import { expectCleanCopy } from './fixtures'

function summary(knownAmount: string | null, partial: boolean): Summary {
  return {
    scope: 'MONTH_ALL',
    period: '2027-05',
    today: '2027-05-04',
    groups: [
      {
        direction: 'EXPENSE',
        currency: 'BRL',
        knownAmount,
        openCount: 2,
        unknownCount: partial ? 1 : 0,
        partial,
      },
    ],
  }
}

describe('RecurringSummary', () => {
  it('nomeia o mês inteiro e marca a parcialidade só quando aplicável', () => {
    const { rerender } = render(<RecurringSummary summary={summary('280.00', true)} />)
    expect(screen.getByRole('heading', { name: /Todas as previsões de maio/ })).toBeVisible()
    expect(screen.getByText('Despesas ainda previstas')).toBeInTheDocument()
    expect(screen.getAllByText(/280,00/)).toHaveLength(1)
    expect(screen.getByText('Total parcial')).toBeInTheDocument()

    rerender(<RecurringSummary summary={summary('280.00', false)} />)
    expect(screen.queryByText('Total parcial')).not.toBeInTheDocument()

    rerender(<RecurringSummary summary={summary('0.00', false)} />)
    expect(screen.getByText(/0,00/)).toBeInTheDocument()
    expectCleanCopy()
  })

  it('omite a soma totalmente desconhecida sem criar zero', () => {
    const { container } = render(<RecurringSummary summary={summary(null, true)} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('oculta o valor também no nome acessível', () => {
    window.localStorage.setItem('delta.dashboard.visibility.teste', 'true')
    renderWithProviders(
      <ValueVisibilityProvider namespace="teste">
        <RecurringSummary summary={summary('280.00', false)} />
      </ValueVisibilityProvider>,
    )
    expect(document.body.innerHTML).not.toContain('280')
    expect(screen.getByLabelText('Valor oculto')).toBeInTheDocument()
    window.localStorage.clear()
  })
})
