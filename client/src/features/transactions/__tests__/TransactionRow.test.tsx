import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { TransactionRow } from '@/features/transactions/components/TransactionRow'
import type { Transaction } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

const TRANSACTION = {
  id: 'tx-1',
  accountId: 'acc-1',
  categoryId: 'cat-1',
  categoryName: 'Casa',
  source: 'MANUAL',
  type: 'DEBIT',
  status: 'POSTED',
  postedOn: '2026-10-20',
  amount: '-45.00',
  currency: 'BRL',
  description: 'Padaria',
  editedFields: [],
  reconciliationState: 'NONE',
  excludedFromAnalysis: false,
} as Transaction

function stub() {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            items: [{ id: 'cat-1', name: 'Casa', kind: 'EXPENSE', active: true }],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    ),
  )
}

describe('linha de transação', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('mostra a data na linha e mantém alvo de seleção de 44 px', async () => {
    stub()
    renderWithProviders(
      <TransactionRow
        transaction={TRANSACTION}
        accountName="Conta Casa"
        categoryName="Casa"
        selected={false}
        onSelectChange={vi.fn()}
        onDetails={vi.fn()}
        onCorrect={vi.fn()}
      />,
    )

    expect(await screen.findByText(/20\/10\/2026/)).toBeInTheDocument()
    const checkbox = screen.getByLabelText('Selecionar Padaria')
    expect(checkbox.closest('label')).toHaveClass('min-h-11', 'min-w-11')
  })

  it.each([
    ['PENDING', 'Pendente'],
    ['SOURCE_REMOVED', 'Removida na origem'],
  ])('exibe badge do estado técnico %s', async (status, label) => {
    stub()
    renderWithProviders(
      <TransactionRow
        transaction={{ ...TRANSACTION, status } as Transaction}
        accountName="Conta Casa"
        categoryName="Casa"
        selected={false}
        onSelectChange={vi.fn()}
        onDetails={vi.fn()}
        onCorrect={vi.fn()}
      />,
    )

    expect(await screen.findByText(label)).toBeInTheDocument()
    expect(screen.getByLabelText('Selecionar Padaria')).toBeInTheDocument()
  })

  it('não exibe badge para transação efetiva', async () => {
    stub()
    renderWithProviders(
      <TransactionRow
        transaction={TRANSACTION}
        accountName="Conta Casa"
        categoryName="Casa"
        selected={false}
        onSelectChange={vi.fn()}
        onDetails={vi.fn()}
        onCorrect={vi.fn()}
      />,
    )

    expect(await screen.findByText(/20\/10\/2026/)).toBeInTheDocument()
    expect(screen.queryByText('Efetivada')).not.toBeInTheDocument()
  })

  it('identifica a linha ignorada e oferece a ação inversa', async () => {
    stub()
    const user = userEvent.setup()
    renderWithProviders(
      <TransactionRow
        transaction={{ ...TRANSACTION, excludedFromAnalysis: true } as Transaction}
        accountName="Conta Casa"
        categoryName="Casa"
        onDetails={vi.fn()}
        onCorrect={vi.fn()}
      />,
    )

    expect(await screen.findByText('Ignorada')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ações de Padaria' }))
    expect(await screen.findByRole('button', { name: 'Incluir nas análises' })).toBeInTheDocument()
  })

  it('explica em que fatura a compra conta, sem trocar a data da linha', async () => {
    stub()
    renderWithProviders(
      <TransactionRow
        transaction={{ ...TRANSACTION, invoiceDueDate: '2026-11-05' }}
        accountName="Cartão Alfa"
        categoryName="Casa"
        onDetails={vi.fn()}
        onCorrect={vi.fn()}
      />,
    )

    expect(await screen.findByText(/20\/10\/2026/)).toBeInTheDocument()
    expect(screen.getByText(/Fatura vence 05\/11/)).toBeInTheDocument()
  })

  it('mostra chips de tag na linha', () => {
    stub()
    renderWithProviders(
      <TransactionRow
        transaction={{
          ...TRANSACTION,
          tags: [
            {
              id: 'tag-1',
              name: 'café',
              color: '#FF8800',
              createdAt: '2026-10-01T12:00:00Z',
              archivedAt: null,
            },
            {
              id: 'tag-2',
              name: 'trabalho',
              color: '#64748B',
              createdAt: '2026-10-01T12:00:00Z',
              archivedAt: null,
            },
          ],
        }}
        accountName="Conta Casa"
        categoryName="Casa"
        onDetails={vi.fn()}
        onCorrect={vi.fn()}
      />,
    )
    expect(screen.getByText('café')).toBeInTheDocument()
    expect(screen.getByText('trabalho')).toBeInTheDocument()
  })
})
