import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { TransactionFiltersDrawer } from '@/features/transactions/components/TransactionFiltersDrawer'
import { renderWithProviders } from '@/test/render'

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

describe('filtros avançados de transações', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('selecionar categoria remove “sem categoria” do filtro', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/categories')) {
          return jsonResponse({
            items: [{ id: 'cat-1', name: 'Casa', kind: 'EXPENSE', active: true }],
          })
        }
        if (url.includes('/accounts')) {
          return jsonResponse({ items: [] })
        }
        return jsonResponse({})
      }),
    )
    const user = userEvent.setup()
    const onApply = vi.fn()
    renderWithProviders(
      <TransactionFiltersDrawer
        open
        onClose={vi.fn()}
        value={{ uncategorized: 'true' }}
        accounts={[]}
        categories={[{ id: 'cat-1', name: 'Casa', kind: 'EXPENSE', active: true } as never]}
        onApply={onApply}
      />,
    )

    await user.selectOptions(screen.getByLabelText('Categoria'), 'cat-1')
    await user.click(screen.getByRole('button', { name: 'Aplicar filtros' }))

    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: 'cat-1', uncategorized: undefined }),
    )
  })
})
