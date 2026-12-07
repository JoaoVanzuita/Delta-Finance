import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { CategoryQuickEdit } from '@/features/transactions/components/CategoryQuickEdit'
import type { Transaction } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

const TRANSACTION = {
  id: 'tx-1',
  accountId: 'acc-1',
  categoryId: 'cat-1',
  categoryName: 'Feira',
  source: 'IMPORTED',
  type: 'DEBIT',
  status: 'POSTED',
  postedOn: '2026-10-20',
  amount: '-45.00',
  currency: 'BRL',
  description: 'Mercado',
  editedFields: [],
  reconciliationState: 'NONE',
  excludedFromAnalysis: false,
} as Transaction

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function stub(correctionStatus = 200) {
  const mock = vi.fn((url: string, init: RequestInit) => {
    if (url.includes('/transactions/tx-1') && init.method === 'PATCH') {
      if (correctionStatus !== 200) {
        return jsonResponse(
          {
            type: 'about:blank',
            title: 'Categoria inativa',
            status: correctionStatus,
            code: 'CATEGORY_INACTIVE',
            detail: 'A categoria está inativa.',
          },
          correctionStatus,
        )
      }
      return jsonResponse({ ...TRANSACTION, categoryId: 'cat-2' })
    }
    if (url.includes('/categories')) {
      return jsonResponse({
        items: [
          { id: 'cat-1', name: 'Feira', kind: 'EXPENSE', active: true },
          { id: 'cat-2', name: 'Casa', kind: 'EXPENSE', active: true },
        ],
      })
    }
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

describe('categoria rápida', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('salva a categoria escolhida sem sair da transação', async () => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const fetchMock = stub()
    const user = userEvent.setup()
    renderWithProviders(<CategoryQuickEdit transaction={TRANSACTION} />)

    await screen.findByRole('option', { name: 'Casa' })
    await user.selectOptions(screen.getByLabelText('Categoria'), 'cat-2')
    await user.click(screen.getByRole('button', { name: 'Salvar categoria' }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/transactions/tx-1',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ categoryId: 'cat-2' }),
        }),
      )
    })
  })

  it('limpa a categoria com override explícito', async () => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const fetchMock = stub()
    const user = userEvent.setup()
    renderWithProviders(<CategoryQuickEdit transaction={TRANSACTION} />)

    await screen.findByRole('option', { name: 'Casa' })
    await user.selectOptions(screen.getByLabelText('Categoria'), '')
    await user.click(screen.getByRole('button', { name: 'Salvar categoria' }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/transactions/tx-1',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ clearCategory: true }),
        }),
      )
    })
  })

  it('mostra o erro acionável do servidor sem falso sucesso', async () => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    stub(422)
    const user = userEvent.setup()
    renderWithProviders(<CategoryQuickEdit transaction={TRANSACTION} />)

    await screen.findByRole('option', { name: 'Casa' })
    await user.selectOptions(screen.getByLabelText('Categoria'), 'cat-2')
    await user.click(screen.getByRole('button', { name: 'Salvar categoria' }))

    expect(await screen.findByText('A categoria está inativa.')).toBeInTheDocument()
  })

  it('sincroniza o select quando a categoria muda por reversão externa', async () => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    stub()
    const user = userEvent.setup()
    function Harness() {
      const [categoryId, setCategoryId] = useState('cat-2')
      return (
        <>
          <CategoryQuickEdit transaction={{ ...TRANSACTION, categoryId }} key={categoryId} />
          <button type="button" onClick={() => setCategoryId('cat-1')}>
            reverter
          </button>
        </>
      )
    }
    renderWithProviders(<Harness />)

    await screen.findByRole('option', { name: 'Casa' })
    expect(screen.getByLabelText('Categoria')).toHaveValue('cat-2')
    await user.click(screen.getByRole('button', { name: 'reverter' }))
    expect(screen.getByLabelText('Categoria')).toHaveValue('cat-1')
  })
})
