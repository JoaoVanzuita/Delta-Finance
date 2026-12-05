import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DashboardOpenInvoices } from '@/features/dashboard/components/DashboardOpenInvoices'
import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { renderWithProviders } from '@/test/render'

const NUBANK = {
  invoiceId: 'inv-1',
  cardAccountId: 'card-1',
  cardLabel: 'Nubank',
  total: '830.00',
  currency: 'BRL',
  dueDate: '2026-12-10',
}

describe('DashboardOpenInvoices', () => {
  it('mostra uma linha por cartão com valor e vencimento', () => {
    renderWithProviders(
      <ValueVisibilityProvider namespace="open-invoices-test">
        <DashboardOpenInvoices
          invoices={[
            NUBANK,
            { ...NUBANK, invoiceId: 'inv-2', cardLabel: 'Inter', dueDate: '2026-12-15' },
          ]}
        />
      </ValueVisibilityProvider>,
    )

    const list = screen.getByRole('list', { name: 'Faturas abertas' })
    expect(list).toBeInTheDocument()
    const nubank = screen.getByRole('link', { name: /Fatura aberta do Nubank/ })
    expect(nubank).toHaveTextContent('Fatura aberta do Nubank: R$ 830,00 · vence 10/12')
    expect(nubank).toHaveAttribute('href', '/invoices/inv-1')
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })

  it('não renderiza nada sem faturas abertas', () => {
    const { container } = renderWithProviders(
      <ValueVisibilityProvider namespace="open-invoices-empty">
        <DashboardOpenInvoices invoices={[]} />
      </ValueVisibilityProvider>,
    )
    expect(container).toBeEmptyDOMElement()
    expect(screen.queryByText(/Fatura aberta/)).not.toBeInTheDocument()
  })

  it('mascara o valor com a preferência de ocultar valores', () => {
    window.localStorage.setItem('delta.dashboard.visibility.open-invoices-hidden', 'true')
    renderWithProviders(
      <ValueVisibilityProvider namespace="open-invoices-hidden">
        <DashboardOpenInvoices invoices={[NUBANK]} />
      </ValueVisibilityProvider>,
    )
    expect(screen.queryByText(/830/)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Valor oculto')).toBeInTheDocument()
    window.localStorage.removeItem('delta.dashboard.visibility.open-invoices-hidden')
  })
})
