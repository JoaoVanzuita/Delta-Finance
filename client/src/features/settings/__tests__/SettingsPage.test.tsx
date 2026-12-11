import { render, screen, waitFor } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SettingsLayout } from '@/features/settings/pages/SettingsLayout'
import { SettingsPage } from '@/features/settings/pages/SettingsPage'
import { expectNoA11yViolations } from '@/test/axe'
import { createTestQueryClient } from '@/test/render'

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

function dispatchTouch(target: HTMLElement, type: string, clientY: number) {
  const event = new Event(type, { bubbles: true })
  Object.defineProperty(event, 'touches', { value: [{ clientY }] })
  target.dispatchEvent(event)
}

function renderIndex() {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter initialEntries={['/settings']}>
        <Routes>
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<h1>Outra página</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('índice de Configurações', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('lista as seções como links para as páginas existentes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(jsonResponse({ items: [] }))),
    )
    renderIndex()

    expect(await screen.findByRole('heading', { level: 1, name: 'Configurações' })).toBeVisible()
    const expected: Array<[string, string]> = [
      ['Instituições', '/settings/integration'],
      ['Categorias e regras', '/categories'],
      ['Tags', '/categories#tags'],
      ['Aparência', '/settings/preferences'],
      ['Privacidade', '/settings/privacy'],
      ['Conta', '/account'],
    ]
    for (const [name, href] of expected) {
      expect(screen.getByRole('link', { name: new RegExp(name) })).toHaveAttribute('href', href)
    }
    expect(screen.queryByText('Configuração Meu Pluggy')).not.toBeInTheDocument()
    expect(screen.queryByText('Áreas')).not.toBeInTheDocument()
  })

  it('pede a consulta de todas as conexões ao puxar para baixo no topo', async () => {
    const calls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        const method = init?.method ?? 'GET'
        calls.push(`${method} ${String(url)}`)
        if (method === 'GET') {
          return Promise.resolve(
            jsonResponse({ items: [{ id: 'conn-1' }, { id: 'conn-2' }], hasMore: false }),
          )
        }
        return Promise.resolve(jsonResponse({ id: 'sync' }))
      }),
    )
    const { container } = renderIndex()
    await screen.findByRole('heading', { level: 1, name: 'Configurações' })
    const root = container.firstElementChild as HTMLElement

    dispatchTouch(root, 'touchstart', 0)
    dispatchTouch(root, 'touchmove', 120)
    dispatchTouch(root, 'touchend', 120)

    await waitFor(() =>
      expect(calls).toEqual(
        expect.arrayContaining([
          'POST /api/v1/connections/conn-1/sync',
          'POST /api/v1/connections/conn-2/sync',
        ]),
      ),
    )
  })

  it('não tem violações WCAG 2.1 A/AA', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(jsonResponse({ items: [] }))),
    )
    renderIndex()
    await screen.findByRole('heading', { level: 1, name: 'Configurações' })
    await expectNoA11yViolations()
  })
})

function stubMobileWidth(mobile: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: mobile && query.includes('max-width: 767px'),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
}

function renderLayout(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/settings" element={<SettingsLayout />}>
          <Route index element={<h1>Índice</h1>} />
          <Route path="privacy" element={<h1>Privacidade</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe('navegação das configurações', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('não mostra navegação no índice /settings', () => {
    stubMobileWidth(false)
    renderLayout('/settings')
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('mostra a navegação das áreas nas subpáginas no desktop', () => {
    stubMobileWidth(false)
    renderLayout('/settings/privacy')
    expect(screen.getByRole('navigation', { name: 'Áreas das configurações' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Configurações' })).not.toBeInTheDocument()
  })

  it('troca a navegação por um link de volta para Configurações no celular', () => {
    stubMobileWidth(true)
    renderLayout('/settings/privacy')
    expect(screen.getByRole('link', { name: 'Configurações' })).toHaveAttribute('href', '/settings')
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })
})
