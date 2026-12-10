import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { BatchToolbar } from '@/features/transactions/components/BatchToolbar'
import { renderWithProviders } from '@/test/render'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function stub() {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (url.includes('/categories')) {
        return jsonResponse({
          items: [
            { id: 'cat-1', name: 'Casa', kind: 'EXPENSE', active: true },
            { id: 'cat-2', name: 'Lazer', kind: 'EXPENSE', active: true },
          ],
        })
      }
      return jsonResponse({}, 404)
    }),
  )
}

describe('barra de lote', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('só dispara o lote depois de escolher categoria', async () => {
    stub()
    const user = userEvent.setup()
    const onPreview = vi.fn()
    renderWithProviders(
      <BatchToolbar
        selectedCount={2}
        totalCount={5}
        onClear={vi.fn()}
        onSelectAll={vi.fn()}
        onPreview={onPreview}
      />,
    )

    const apply = screen.getByRole('button', { name: 'Aplicar categoria' })
    expect(apply).toBeDisabled()
    await screen.findByRole('option', { name: 'Casa' })
    await user.selectOptions(screen.getByLabelText('Categoria de destino'), 'cat-1')
    await user.click(apply)
    expect(onPreview).toHaveBeenCalledWith('cat-1')
  })

  it('oferece ignorar e incluir sem exigir categoria', async () => {
    stub()
    const user = userEvent.setup()
    const onPreviewExcluded = vi.fn()
    renderWithProviders(
      <BatchToolbar
        selectedCount={2}
        totalCount={5}
        onClear={vi.fn()}
        onPreview={vi.fn()}
        onPreviewExcluded={onPreviewExcluded}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Mais ações' }))
    await user.click(screen.getByRole('button', { name: 'Ignorar nas análises' }))
    expect(onPreviewExcluded).toHaveBeenCalledWith(true)
    await user.click(screen.getByRole('button', { name: 'Mais ações' }))
    await user.click(screen.getByRole('button', { name: 'Incluir nas análises' }))
    expect(onPreviewExcluded).toHaveBeenCalledWith(false)
  })

  it('oferece adicionar e remover a tag-alvo sem congelar a seleção', async () => {
    stub()
    const user = userEvent.setup()
    const onPreviewTag = vi.fn()
    renderWithProviders(
      <BatchToolbar
        selectedCount={2}
        totalCount={5}
        onClear={vi.fn()}
        onPreview={vi.fn()}
        onPreviewTag={onPreviewTag}
        tags={[
          {
            id: 'tag-1',
            name: 'trabalho',
            color: '#64748B',
            createdAt: '2026-10-01T12:00:00Z',
            archivedAt: null,
          },
        ]}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Mais ações' }))
    const add = screen.getByRole('button', { name: 'Adicionar tag' })
    expect(add).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Remover tag' })).toBeDisabled()
    await screen.findByRole('option', { name: 'trabalho' })
    await user.selectOptions(screen.getByLabelText('Tag-alvo'), 'tag-1')
    await user.click(add)
    expect(onPreviewTag).toHaveBeenCalledWith('tag-1', true)
    await user.click(screen.getByRole('button', { name: 'Mais ações' }))
    await user.click(screen.getByRole('button', { name: 'Remover tag' }))
    expect(onPreviewTag).toHaveBeenCalledWith('tag-1', false)
  })

  it('seleciona todos os N resultados pelo filtro', async () => {
    stub()
    const user = userEvent.setup()
    const onSelectAll = vi.fn()
    renderWithProviders(
      <BatchToolbar
        selectedCount={2}
        totalCount={5}
        onClear={vi.fn()}
        onSelectAll={onSelectAll}
        onPreview={vi.fn()}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Selecionar todos os 5 resultados' }))
    expect(onSelectAll).toHaveBeenCalled()
  })
})
