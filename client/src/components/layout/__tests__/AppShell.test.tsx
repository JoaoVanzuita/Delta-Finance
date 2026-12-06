import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppShell } from '@/components/layout/AppShell'
import { NAVIGATION_GROUPS } from '@/components/layout/navigation'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

function mobileViewport() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
}

describe('AppShell', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('expõe skip link, navegação agrupada e landmark principal', () => {
    renderWithProviders(
      <AppShell>
        <h1>Conteúdo</h1>
      </AppShell>,
      { route: '/dashboard' },
    )

    expect(screen.getByRole('link', { name: 'Pular para o conteúdo' })).toHaveAttribute(
      'href',
      '#conteudo',
    )
    expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveAttribute('id', 'conteudo')
    expect(screen.getByRole('link', { name: 'Início' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByText(/saldos consolidados em BRL/)).toBeInTheDocument()
    expect(screen.queryByText(/valores em BRL/)).not.toBeInTheDocument()
  })

  it('organiza os quinze destinos em cinco grupos, com Configurações ao final', () => {
    renderWithProviders(
      <AppShell>
        <h1>Conteúdo</h1>
      </AppShell>,
      { route: '/dashboard' },
    )

    for (const group of [
      'Início',
      'Movimentações',
      'Contas e cartões',
      'Planejamento',
      'Configurações',
    ]) {
      expect(screen.getAllByText(group).length).toBeGreaterThan(0)
    }
    expect(NAVIGATION_GROUPS).toHaveLength(5)
    expect(NAVIGATION_GROUPS[4]?.label).toBe('Configurações')
    expect(NAVIGATION_GROUPS[4]?.kind).toBe('admin')
    expect(NAVIGATION_GROUPS.flatMap((group) => group.items)).toHaveLength(15)

    const navigation = screen.getByRole('navigation', { name: 'Navegação principal' })
    expect(navigation.querySelectorAll('a')).toHaveLength(15)
    expect(screen.getByRole('link', { name: 'Instituições conectadas' })).toHaveAttribute(
      'href',
      '/settings/integration',
    )
    expect(screen.getByRole('link', { name: 'Reconciliação' })).toHaveAttribute(
      'href',
      '/reconciliation',
    )
  })

  it('mostra contador de ação necessária e omite badge quando zero', () => {
    const { unmount } = renderWithProviders(
      <AppShell actionCounts={{ '/reconciliation': 3, '/transactions': 0 }}>
        <h1>Conteúdo</h1>
      </AppShell>,
      { route: '/dashboard' },
    )

    expect(screen.getByText('Ação necessária:')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
    unmount()

    renderWithProviders(
      <AppShell actionCounts={{ '/reconciliation': 0 }}>
        <h1>Conteúdo</h1>
      </AppShell>,
      { route: '/dashboard' },
    )
    expect(screen.queryByText('Ação necessária:')).not.toBeInTheDocument()
  })

  it('usa drawer mobile com grupos expansíveis e abre o grupo da rota atual', async () => {
    mobileViewport()
    const user = userEvent.setup()
    renderWithProviders(
      <AppShell>
        <h1>Conteúdo</h1>
      </AppShell>,
      { route: '/cards' },
    )

    expect(
      screen.queryByRole('navigation', { name: 'Navegação principal' }),
    ).not.toBeInTheDocument()
    const trigger = screen.getByRole('button', { name: 'Abrir navegação' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')

    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    const drawer = screen.getByRole('dialog', { name: 'Navegação' })
    expect(within(drawer).getByRole('navigation', { name: 'Navegação principal' })).toBeVisible()

    // Grupo da rota atual aberto; os demais acessíveis em uma interação.
    expect(within(drawer).getByRole('link', { name: 'Cartões' })).toBeVisible()
    const movimentacoes = within(drawer).getByRole('button', { name: /Movimentações/ })
    expect(movimentacoes).toHaveAttribute('aria-expanded', 'false')
    await user.click(movimentacoes)
    expect(movimentacoes).toHaveAttribute('aria-expanded', 'true')
    expect(within(drawer).getByRole('link', { name: 'Transações' })).toBeVisible()

    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
  })

  it('fecha o drawer ao navegar', async () => {
    mobileViewport()
    const user = userEvent.setup()
    renderWithProviders(
      <AppShell>
        <h1>Conteúdo</h1>
      </AppShell>,
      { route: '/accounts' },
    )

    await user.click(screen.getByRole('button', { name: 'Abrir navegação' }))
    await user.click(screen.getByRole('link', { name: 'Cartões' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('mantém “Cartões” ativo no contexto de fatura', () => {
    renderWithProviders(
      <AppShell>
        <h1>Conteúdo</h1>
      </AppShell>,
      { route: '/invoices/inv-open' },
    )

    expect(screen.getByRole('link', { name: 'Cartões' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Início' })).not.toHaveAttribute('aria-current')
  })

  it('não tem violações WCAG 2.1 A/AA', async () => {
    renderWithProviders(
      <AppShell>
        <h1>Conteúdo</h1>
      </AppShell>,
      { route: '/dashboard' },
    )

    await expectNoA11yViolations()
  })
})

it.each([
  ['/invoices/inv-1?month=2024-02&itemId=item-1', '2024-02', 'Cartões'],
  ['/transactions?month=invalido&to=2024-02-29&q=café', '2024-02', 'Transações'],
])('leva somente o mês de %s aos destinos mensais', (route, month, active) => {
  renderWithProviders(
    <AppShell>
      <h1>Conteúdo</h1>
    </AppShell>,
    { route },
  )
  for (const [name, path] of [
    ['Início', '/dashboard'],
    ['Transações', '/transactions'],
    ['Orçamento', '/budgets'],
    ['Previsões', '/recurring'],
    ['Cartões', '/cards'],
  ]) {
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', `${path}?month=${month}`)
  }
  expect(screen.getByRole('link', { name: active })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('link', { name: 'Contas' })).toHaveAttribute('href', '/accounts')
})
