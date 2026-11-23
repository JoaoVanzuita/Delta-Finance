import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ConnectionOnboardingPage } from '@/features/integration/pages/ConnectionOnboardingPage'
import { renderWithProviders } from '@/test/render'

const INTEGRATION = {
  id: 'int-1',
  provider: 'MEU_PLUGGY',
  clientIdMasked: 'clie…lice',
  status: 'ACTIVE',
  connectionCount: 0,
  connectionLimit: 5,
  connectionLimitCheckedAt: '2026-11-22',
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

function stub(configured: boolean) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (String(url).includes('/integrations/pluggy')) {
        return Promise.resolve(
          jsonResponse(
            configured
              ? INTEGRATION
              : { ...INTEGRATION, clientIdMasked: undefined, status: 'INCOMPLETE' },
          ),
        )
      }
      if (String(url).includes('/connections')) {
        return Promise.resolve(jsonResponse({ items: [], hasMore: false }))
      }
      return Promise.resolve(new Response('{}', { status: 404 }))
    }),
  )
}

function renderPage(route: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/settings/integration/connect" element={<ConnectionOnboardingPage />} />
    </Routes>,
    { route },
  )
}

describe('ConnectionOnboardingPage', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('é acessível por deep link e exibe a rota do wizard', async () => {
    stub(true)
    renderPage('/settings/integration/connect?from=cards&step=code')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Conectar instituição' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Informe o código da conexão')).toBeInTheDocument()
    expect(screen.getByText('Conectar')).toHaveAttribute('aria-current', 'step')
  })

  it('normaliza a etapa de código para credenciais quando não configuradas', async () => {
    stub(false)
    renderPage('/settings/integration/connect?from=accounts&step=code')

    expect(await screen.findByText('Configure o Meu Pluggy')).toBeInTheDocument()
    expect(screen.getByText('Credenciais')).toHaveAttribute('aria-current', 'step')
  })

  it('normaliza a etapa de credenciais para código quando já configuradas', async () => {
    stub(true)
    renderPage('/settings/integration/connect?from=dashboard&step=credentials')

    expect(await screen.findByText('Informe o código da conexão')).toBeInTheDocument()
    expect(screen.getByText('Conectar')).toHaveAttribute('aria-current', 'step')
  })

  it('inicia na introdução por padrão e retoma o contexto de origem', async () => {
    stub(true)
    const { container } = renderPage('/settings/integration/connect?from=dashboard')
    expect(await screen.findByText('Entenda como conectar sua instituição')).toBeInTheDocument()
    expect(container.textContent).toContain('Meu Pluggy')
  })
})
