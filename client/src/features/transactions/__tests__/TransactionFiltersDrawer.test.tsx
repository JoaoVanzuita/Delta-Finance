import { fireEvent, screen } from '@testing-library/react'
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

it('aplica todo o histórico e remove os limites do intervalo', async () => {
  const onApply = vi.fn()
  renderWithProviders(
    <TransactionFiltersDrawer
      open
      onClose={vi.fn()}
      value={{ from: '2024-02-01' }}
      accounts={[]}
      categories={[]}
      onApply={onApply}
    />,
  )
  const user = userEvent.setup()
  await user.selectOptions(screen.getByLabelText('Período'), 'all')
  await user.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
  expect(onApply).toHaveBeenCalledWith(
    expect.objectContaining({ range: 'all', from: undefined, to: undefined }),
  )
})

it('mantém o intervalo invertido no rascunho até cancelar', async () => {
  const onApply = vi.fn()
  const onClose = vi.fn()
  renderWithProviders(
    <TransactionFiltersDrawer
      open
      onClose={onClose}
      value={{}}
      accounts={[]}
      categories={[]}
      onApply={onApply}
    />,
  )
  const user = userEvent.setup()
  await user.selectOptions(screen.getByLabelText('Período'), 'interval')
  fireEvent.change(screen.getByLabelText('De'), { target: { value: '2024-03-01' } })
  fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2024-02-29' } })
  await user.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
  expect(screen.getByRole('alert')).toHaveTextContent(
    'A data inicial deve ser anterior à data final.',
  )
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(onClose).toHaveBeenCalledOnce()
  expect(onApply).not.toHaveBeenCalled()
})
