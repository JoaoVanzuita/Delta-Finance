import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { ReportEntry } from '@/features/dashboard/api'
import { renderWithProviders } from '@/test/render'

import { DashboardDrillDownDrawer } from '../components/DashboardDrillDownDrawer'

const ENTRY = {
  id: 'line-1',
  source: 'TRANSACTION',
  sourceId: 'tx-1',
  origin: 'MANUAL',
  occurredOn: '2026-11-02',
  amount: '-100.00',
  description: 'Compra 100',
  categoryId: 'cat-food',
  accountId: 'account-1',
  invoiceId: null,
  transactionId: 'tx-1',
  type: 'DEBIT',
  lineId: 'line-1',
  sourceType: 'TRANSACTION',
  contribution: '100.00',
  originalAmount: '-100.00',
  originalCurrency: 'BRL',
  sourceCategoryId: 'cat-food',
  allocatedCategoryId: 'cat-food',
  itemId: null,
  paymentId: null,
  purchaseId: null,
  received: null,
  acceptedAgainstPurchase: null,
  appliedToMonth: null,
  unappliedAmount: null,
  reasonCode: null,
} as unknown as ReportEntry

function drawer(changed: boolean) {
  return (
    <DashboardDrillDownDrawer
      open
      onClose={vi.fn()}
      title="Composição do mês"
      entries={[ENTRY]}
      accountNames={new Map([['account-1', 'Conta']])}
      categoryNames={new Map([['cat-food', 'Alimentação']])}
      isLoading={false}
      isError={false}
      changed={changed}
      isFetchingNextPage={false}
      hasMore={false}
      onLoadMore={vi.fn()}
      onRetry={vi.fn()}
      onReload={vi.fn()}
    />
  )
}

describe('DashboardDrillDownDrawer', () => {
  it('não mantém linhas de uma revisão antiga ao receber 409', () => {
    const { rerender } = renderWithProviders(drawer(false))

    expect(screen.getByText('Compra 100')).toBeInTheDocument()

    rerender(drawer(true))

    expect(
      screen.getByText('Os lançamentos mudaram. Abra a composição atualizada.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Compra 100')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument()
  })
})
