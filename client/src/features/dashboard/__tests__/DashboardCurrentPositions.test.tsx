import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { DashboardSummary } from '@/features/dashboard/api'
import { DashboardCurrentPositions } from '@/features/dashboard/components/DashboardCurrentPositions'
import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { renderWithProviders } from '@/test/render'

const SUMMARY = {
  currentBalance: '1100.00',
  cardOutstandingBalance: '310.00',
  openInvoices: [
    {
      invoiceId: 'invoice-1',
      cardAccountId: 'card-1',
      cardLabel: 'Nubank',
      total: '830.00',
      currency: 'BRL',
      dueDate: '2026-12-10',
    },
  ],
} as unknown as DashboardSummary

describe('DashboardCurrentPositions', () => {
  it('mostra saldo, dívida e fatura aberta como posições atuais', () => {
    renderWithProviders(
      <ValueVisibilityProvider namespace="positions-test">
        <DashboardCurrentPositions summary={SUMMARY} />
      </ValueVisibilityProvider>,
    )
    expect(screen.getByRole('heading', { name: 'Saldo e cartões' })).toBeVisible()
    expect(screen.getByText('Saldo atual em contas')).toBeVisible()
    expect(screen.getByText(/R\$\s*1\.100,00/)).toBeVisible()
    expect(screen.getByText('Dívida atual de cartões')).toBeVisible()
    expect(screen.getByText(/R\$\s*310,00/)).toBeVisible()
    expect(screen.getByText(/Fatura aberta do Nubank/)).toBeVisible()
    expect(screen.queryByText(/Referência dos saldos/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Cobertura/)).not.toBeInTheDocument()
  })

  it('não transforma ausência de conta elegível em zero', () => {
    renderWithProviders(
      <ValueVisibilityProvider namespace="positions-empty-test">
        <DashboardCurrentPositions summary={SUMMARY} noEligibleBalanceAccounts />
      </ValueVisibilityProvider>,
    )
    expect(screen.getByText('Nenhuma conta ativa em BRL atende ao filtro')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Criar conta manual' })).toHaveAttribute(
      'href',
      '/accounts/new',
    )
  })
})
