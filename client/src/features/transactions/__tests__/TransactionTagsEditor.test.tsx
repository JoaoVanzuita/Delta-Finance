import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Transaction } from '@/lib/api/finance'
import { TransactionTagsEditor } from '@/features/transactions/components/TransactionTagsEditor'
import { renderWithProviders } from '@/test/render'

const TRANSACTION = { id: 'tx-1', tags: [] } as unknown as Transaction

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('TransactionTagsEditor', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init: RequestInit = {}) => {
        const method = init.method ?? 'GET'
        if (url.includes('/tags') && method === 'GET') return jsonResponse({ tags: [] })
        if (url.includes('/tags') && method === 'POST') {
          return jsonResponse(
            {
              type: 'about:blank',
              title: 'Conflito',
              status: 409,
              code: 'TAG_NAME_CONFLICT',
              detail: 'Já existe uma tag com esse nome.',
            },
            409,
          )
        }
        return jsonResponse({}, 404)
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('não mostra a dica de seleção nem exemplos no campo de nova tag', async () => {
    renderWithProviders(<TransactionTagsEditor transaction={TRANSACTION} />, {
      route: '/transactions',
    })

    const section = await screen.findByRole('region', { name: 'Tags' })
    expect(within(section).queryByText(/Marque quantas quiser/)).not.toBeInTheDocument()
    expect(within(section).queryByPlaceholderText(/Ex\.:/)).not.toBeInTheDocument()
  })

  it('mostra o conflito de nome ao criar uma tag repetida', async () => {
    const user = userEvent.setup()
    renderWithProviders(<TransactionTagsEditor transaction={TRANSACTION} />, {
      route: '/transactions',
    })

    await user.type(await screen.findByLabelText('Nova tag'), 'café')
    await user.click(screen.getByRole('button', { name: 'Criar e marcar' }))

    expect(
      await screen.findByText('Já existe uma tag com esse nome, ativa ou arquivada.'),
    ).toBeInTheDocument()
  })
})
