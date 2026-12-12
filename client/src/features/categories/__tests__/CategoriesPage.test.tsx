import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CategoriesPage } from '@/features/categories/pages/CategoriesPage'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

const CATEGORIES = {
  items: [
    {
      id: 'cat-moradia',
      name: 'Moradia',
      kind: 'EXPENSE',
      predefined: true,
      active: true,
    },
    {
      id: 'cat-feira',
      name: 'Feira',
      kind: 'EXPENSE',
      predefined: false,
      active: true,
    },
    {
      id: 'cat-salario',
      name: 'Salário',
      kind: 'INCOME',
      predefined: true,
      active: true,
    },
    {
      id: 'cat-transfer',
      name: 'Transferências internas',
      kind: 'TRANSFER',
      predefined: true,
      active: true,
    },
    {
      id: 'cat-resgates',
      name: 'Resgates',
      kind: 'INCOME',
      predefined: false,
      active: false,
    },
  ],
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

const TAGS = {
  tags: [
    {
      id: 'tag-cafe',
      name: 'café',
      color: '#FF8800',
      createdAt: '2026-10-01T12:00:00Z',
      archivedAt: null,
    },
    {
      id: 'tag-trabalho',
      name: 'trabalho',
      color: '#64748B',
      createdAt: '2026-10-01T12:00:00Z',
      archivedAt: '2026-10-02T12:00:00Z',
    },
  ],
}

function stubApi() {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET'
      if (url.includes('/categories') && method === 'GET') {
        return jsonResponse(CATEGORIES)
      }
      if (url.includes('/tags') && method === 'GET') {
        return jsonResponse(TAGS)
      }
      if (url.includes('/tags') && method === 'POST') {
        return jsonResponse(
          {
            id: 'tag-new',
            name: 'nova',
            color: '#64748B',
            createdAt: '2026-10-01T12:00:00Z',
            archivedAt: null,
          },
          201,
        )
      }
      if (url.includes('/tags/') && method === 'PATCH') {
        return jsonResponse({ ...TAGS.tags[0], color: '#112233' })
      }
      if (url.includes('/tags/') && method === 'DELETE') {
        return new Response(null, { status: 204 })
      }
      return jsonResponse({}, 404)
    }),
  )
}

describe('categorias', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    stubApi()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('lista as categorias em seções nomeadas, com Nova categoria no rodapé', async () => {
    renderWithProviders(<CategoriesPage />, { route: '/categories' })

    const despesas = within(await screen.findByRole('region', { name: 'Despesas' }))
    expect(await despesas.findByText('Moradia')).toBeInTheDocument()
    expect(despesas.getByText('Feira')).toBeInTheDocument()
    expect(
      within(screen.getByRole('region', { name: 'Receitas' })).getByText('Salário'),
    ).toBeVisible()
    expect(screen.getByRole('region', { name: 'Movimentos internos' })).toBeInTheDocument()
    expect(screen.queryByText('Personalizada')).not.toBeInTheDocument()
    expect(despesas.getAllByText('Predefinida')).toHaveLength(1)

    const adds = screen.getAllByRole('button', { name: 'Nova categoria' })
    expect(adds).toHaveLength(1)
    expect(adds[0]?.closest('li')).toHaveClass('justify-between')
    expect(adds[0]?.closest('section')).not.toBeNull()
    expect(screen.getByRole('link', { name: 'Regras' })).toHaveAttribute(
      'href',
      '/categories/rules',
    )
  })

  it('esconde categorias inativas por padrão e as mostra pelo botão', async () => {
    const user = userEvent.setup()
    renderWithProviders(<CategoriesPage />, { route: '/categories' })

    expect(await screen.findByText('Moradia')).toBeInTheDocument()
    expect(screen.queryByText('Resgates')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Mostrar categorias inativas (1)' }))
    const receitas = within(screen.getByRole('region', { name: 'Receitas' }))
    expect(receitas.getByText('Resgates')).toBeInTheDocument()
    expect(receitas.getByText('Inativa')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ocultar categorias inativas' }))
    expect(screen.queryByText('Resgates')).not.toBeInTheDocument()
  })

  it('busca localmente e desativa pelo diálogo de edição', async () => {
    const user = userEvent.setup()
    renderWithProviders(<CategoriesPage />, { route: '/categories' })

    expect(await screen.findByRole('heading', { level: 1, name: 'Categorias' })).toBeInTheDocument()
    await user.type(await screen.findByLabelText('Buscar categoria'), 'feira')
    expect(screen.getByText('Feira')).toBeInTheDocument()
    expect(screen.queryByText('Moradia')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Feira/ }))
    const edit = await screen.findByRole('dialog', { name: 'Editar categoria' })
    await user.click(within(edit).getByRole('button', { name: 'Desativar' }))

    const dialog = await screen.findByRole('dialog', { name: /Desativar “Feira”/ })
    expect(
      within(dialog).getByText(/Transações existentes desta categoria serão reatribuídas/),
    ).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Reatribuir transações para')).toBeInTheDocument()
    expect(
      within(dialog).getByRole('button', { name: 'Confirmar desativação' }),
    ).toBeInTheDocument()
  })

  it('mantém Nova categoria uma vez quando a busca não encontra nada', async () => {
    const user = userEvent.setup()
    renderWithProviders(<CategoriesPage />, { route: '/categories' })
    await user.type(await screen.findByLabelText('Buscar categoria'), 'zzzz')
    expect(screen.getAllByRole('button', { name: 'Nova categoria' })).toHaveLength(1)
  })

  it('categorias predefinidas não abrem edição', async () => {
    renderWithProviders(<CategoriesPage />, { route: '/categories' })
    await screen.findByText('Moradia')
    expect(screen.queryByRole('button', { name: /Moradia/ })).not.toBeInTheDocument()
  })

  it('gerencia tags ativas e arquivadas pela lista e pelo diálogo de edição', async () => {
    const user = userEvent.setup()
    renderWithProviders(<CategoriesPage />, { route: '/categories' })

    expect(await screen.findByRole('heading', { name: 'Tags' })).toBeInTheDocument()
    expect(await screen.findByText('café')).toBeInTheDocument()
    expect(screen.getByText('trabalho')).toBeInTheDocument()
    expect(screen.getByText('Arquivada')).toBeInTheDocument()
    expect(screen.queryByText(/#[0-9a-f]{6}/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Rótulos livres/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'café' }))
    const editDialog = await screen.findByRole('dialog', { name: 'Editar tag' })
    expect(within(editDialog).queryByText(/O nome é único/)).not.toBeInTheDocument()
    expect(within(editDialog).queryByText(/#[0-9a-f]{6}/i)).not.toBeInTheDocument()
    await user.click(within(editDialog).getByRole('button', { name: 'Excluir' }))

    const dialog = await screen.findByRole('dialog', { name: /Excluir “café”/ })
    expect(within(dialog).getByText(/remove as associações desta tag/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Excluir tag' }))
  })

  it('arquiva uma tag pelo diálogo de edição', async () => {
    const user = userEvent.setup()
    renderWithProviders(<CategoriesPage />, { route: '/categories' })

    await user.click(await screen.findByRole('button', { name: 'café' }))
    const editDialog = await screen.findByRole('dialog', { name: 'Editar tag' })
    expect(within(editDialog).getByRole('button', { name: 'Arquivar' })).toBeInTheDocument()
    await user.click(within(editDialog).getByRole('button', { name: 'Arquivar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('mostra o estado vazio de tags sem exemplos', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init: RequestInit = {}) => {
        const method = init.method ?? 'GET'
        if (url.includes('/categories') && method === 'GET') return jsonResponse(CATEGORIES)
        if (url.includes('/tags') && method === 'GET') return jsonResponse({ tags: [] })
        return jsonResponse({}, 404)
      }),
    )
    renderWithProviders(<CategoriesPage />, { route: '/categories' })

    expect(await screen.findByText('Nenhuma tag.')).toBeInTheDocument()
    expect(screen.queryByText(/café/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Nova tag' })).toBeInTheDocument()
  })

  it('mostra o conflito de nome na mensagem de erro do diálogo', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init: RequestInit = {}) => {
        const method = init.method ?? 'GET'
        if (url.includes('/categories') && method === 'GET') return jsonResponse(CATEGORIES)
        if (url.includes('/tags') && method === 'GET') return jsonResponse(TAGS)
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
    renderWithProviders(<CategoriesPage />, { route: '/categories' })

    await user.click(await screen.findByRole('button', { name: 'Nova tag' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nova tag' })
    expect(within(dialog).queryByText(/O nome é único/)).not.toBeInTheDocument()
    await user.type(within(dialog).getByLabelText(/Nome/), 'café')
    await user.click(within(dialog).getByRole('button', { name: 'Criar tag' }))

    expect(
      await within(dialog).findByText('Já existe uma tag com esse nome, ativa ou arquivada.'),
    ).toBeInTheDocument()
  })

  it('não tem violações WCAG 2.1 A/AA', async () => {
    renderWithProviders(<CategoriesPage />, { route: '/categories' })
    await screen.findByText('Moradia')
    await expectNoA11yViolations()
  })
})
