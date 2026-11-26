import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { CorrectionDialog } from '@/features/transactions/components/CorrectionDialog'
import type { Transaction } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

const USD_TRANSACTION = {
  id: 'tx-usd',
  accountId: 'acc-usd',
  categoryId: null,
  categoryName: null,
  source: 'IMPORTED',
  type: 'DEBIT',
  status: 'POSTED',
  postedOn: '2026-10-20',
  amount: '-45.00',
  currency: 'USD',
  description: 'Compra no exterior',
  editedFields: [],
  reconciliationState: 'NONE',
} as unknown as Transaction

describe('correção de transação', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('identifica a moeda real no campo de valor', async () => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/categories')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                items: [{ id: 'cat-1', name: 'Casa', kind: 'EXPENSE', active: true }],
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          )
        }
        return Promise.resolve(new Response('{}', { status: 200 }))
      }),
    )

    renderWithProviders(<CorrectionDialog transaction={USD_TRANSACTION} onClose={vi.fn()} />)

    expect(await screen.findByLabelText('Valor (USD)')).toBeInTheDocument()
    expect(screen.queryByLabelText('Valor (R$)')).not.toBeInTheDocument()
  })
})
