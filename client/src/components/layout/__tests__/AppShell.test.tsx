import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fireEvent } from '@testing-library/react'

import { AppShell } from '@/components/layout/AppShell'
import { NAVIGATION_ITEMS } from '@/components/layout/navigation'
import { writeShortcutDisabled } from '@/features/transactions/quick-entry-preferences'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

function stubSession() {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (String(url).includes('/auth/me')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: 'user-1',
              username: 'alice.familia',
              createdAt: '2026-10-22T12:00:00Z',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
        )
      }
      if (String(url).includes('/auth/logout')) {
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      if (String(url).includes('/accounts')) {
        return Promise.resolve(
          new Response(JSON.stringify({ items: [] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
        )
      }
      if (String(url).includes('/categories')) {
        return Promise.resolve(
          new Response(JSON.stringify({ items: [] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
        )
      }
      return Promise.resolve(new Response('{}', { status: 404 }))
    }),
  )
}

function renderShell(route = '/dashboard') {
  return renderWithProviders(
    <AppShell>
      <h1>Conteúdo</h1>
    </AppShell>,
    { route },
  )
}

function mainNavigation() {
  return screen.getAllByRole('navigation', { name: 'Navegação principal' })[0]!
}

async function waitForSession() {
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Menu da conta/ })).toHaveTextContent('AF'),
  )
}

describe('AppShell', () => {
  beforeEach(() => {
    window.localStorage.clear()
    stubSession()
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    window.localStorage.clear()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('expõe skip link, navegação, landmark principal e avatar', async () => {
    renderShell()

    expect(screen.getByRole('link', { name: 'Pular para o conteúdo' })).toHaveAttribute(
      'href',
      '#conteudo',
    )
    expect(screen.getByRole('main')).toHaveAttribute('id', 'conteudo')
    expect(mainNavigation().querySelectorAll('a')).toHaveLength(5)
    expect(screen.getAllByRole('link', { name: 'Início' })[0]).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('button', { name: /Menu da conta/ })).toBeInTheDocument()
    expect(screen.getByText(/saldos consolidados em BRL/)).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Menu da conta/ })).toBeInTheDocument(),
    )
  })

  it('exibe os cinco destinos de rotina na ordem fixa e Configurações apenas no avatar', () => {
    renderShell()

    expect(NAVIGATION_ITEMS).toHaveLength(6)
    expect(NAVIGATION_ITEMS.map((item) => item.label)).toEqual([
      'Início',
      'Transações',
      'Contas e cartões',
      'Planejamento',
      'Investimentos',
      'Configurações',
    ])
    const labels = within(mainNavigation())
      .getAllByRole('link')
      .map((link) => link.textContent?.trim())
    expect(labels).toEqual([
      'Início',
      'Transações',
      'Contas e cartões',
      'Planejamento',
      'Investimentos',
    ])
    expect(within(mainNavigation()).queryByRole('link', { name: 'Configurações' })).toBeNull()
  })

  it('mostra contador de ação necessária em Transações e omite quando zero', () => {
    const { unmount } = renderWithProviders(
      <AppShell actionCounts={{ '/transactions': 3 }}>
        <h1>Conteúdo</h1>
      </AppShell>,
      { route: '/dashboard' },
    )
    expect(screen.getAllByText('Ação necessária:').length).toBeGreaterThan(0)
    expect(screen.getAllByText('3').length).toBeGreaterThan(0)
    unmount()

    renderShell()
    expect(screen.queryByText('Ação necessária:')).not.toBeInTheDocument()
  })

  it('mantém Contas e cartões ativo no contexto de fatura', () => {
    renderShell('/invoices/inv-open')
    expect(screen.getAllByRole('link', { name: 'Contas e cartões' })[0]).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getAllByRole('link', { name: 'Início' })[0]).not.toHaveAttribute('aria-current')
  })

  it('mantém Transações ativo em Confirmar transferências', () => {
    renderShell('/reconciliation')
    expect(screen.getAllByRole('link', { name: 'Transações' })[0]).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('abre Configurações e controles de sessão pelo avatar', async () => {
    const user = userEvent.setup()
    renderShell('/dashboard')

    await user.click(screen.getByRole('button', { name: /Menu da conta/ }))
    expect(screen.getByRole('link', { name: 'Configurações' })).toHaveAttribute('href', '/settings')
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument()
    expect(screen.getByText('alice.familia')).toBeInTheDocument()
  })

  it('indica o contexto administrativo no avatar', () => {
    renderShell('/settings/preferences')
    expect(screen.getByRole('button', { name: /Menu da conta, Configurações/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('usa barra inferior sem acionador de gaveta', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    renderShell('/dashboard')

    expect(screen.queryByRole('button', { name: 'Abrir navegação' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('navigation', { name: 'Navegação principal' })).toHaveLength(2)
  })

  it('monta um único acionador por largura: “Novo” no desktop e “+” no celular', () => {
    const { unmount } = renderShell('/dashboard')
    expect(screen.getByRole('button', { name: 'Novo' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Novo lançamento' })).not.toBeInTheDocument()
    unmount()

    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width: 767px'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    renderShell('/dashboard')
    expect(screen.getByRole('button', { name: 'Novo lançamento' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Novo' })).not.toBeInTheDocument()
  })

  it('abre o painel pelo acionador, contém o foco e devolve ao fechar por Escape', async () => {
    const user = userEvent.setup()
    renderShell('/dashboard')
    const trigger = screen.getByRole('button', { name: 'Novo' })

    await user.click(trigger)
    const dialog = await screen.findByRole('dialog', { name: 'Novo lançamento' })
    expect(dialog.contains(document.activeElement)).toBe(true)

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
  })

  it('abre o painel com N e ignora digitação, IME, modificadores, repetição e sobreposição', async () => {
    const user = userEvent.setup()
    renderShell('/dashboard')
    await waitForSession()

    await user.keyboard('n')
    expect(await screen.findByRole('dialog', { name: 'Novo lançamento' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()
    await user.keyboard('n')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    input.remove()

    fireEvent.keyDown(document, { key: 'n', isComposing: true })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'n', ctrlKey: true })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'n', repeat: true })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    const existing = document.createElement('div')
    existing.setAttribute('role', 'dialog')
    existing.setAttribute('aria-label', 'Outro diálogo')
    document.body.appendChild(existing)
    await user.keyboard('n')
    expect(screen.queryByRole('dialog', { name: 'Novo lançamento' })).not.toBeInTheDocument()
    existing.remove()
  })

  it('respeita a desativação do atalho N nas preferências', async () => {
    writeShortcutDisabled('user-1', true)
    const user = userEvent.setup()
    renderShell('/dashboard')
    await waitForSession()

    await user.keyboard('n')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('não tem violações WCAG 2.1 A/AA', async () => {
    renderShell('/dashboard')
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Menu da conta/ })).toBeInTheDocument(),
    )
    await expectNoA11yViolations()
  })
})

it.each([
  ['/invoices/inv-1?month=2024-02&itemId=item-1', '2024-02', 'Contas e cartões'],
  ['/transactions?month=invalido&to=2024-02-29&q=café', '2024-02', 'Transações'],
])('leva o mês de %s aos destinos mensais', (route, month) => {
  stubSession()
  renderShell(route)
  for (const [name, path] of [
    ['Início', '/dashboard'],
    ['Transações', '/transactions'],
    ['Contas e cartões', '/accounts'],
    ['Planejamento', '/budgets'],
  ]) {
    expect(screen.getAllByRole('link', { name })[0]).toHaveAttribute(
      'href',
      `${path}?month=${month}`,
    )
  }
  expect(screen.getAllByRole('link', { name: 'Investimentos' })[0]).toHaveAttribute(
    'href',
    '/investments',
  )
})
