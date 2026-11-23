import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ConnectionOnboardingWizard } from '@/features/integration/components/ConnectionOnboardingWizard'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

const INTEGRATION = {
  id: 'int-1',
  provider: 'MEU_PLUGGY',
  clientIdMasked: 'clie…lice',
  status: 'ACTIVE',
  connectionCount: 0,
  connectionLimit: 5,
  connectionLimitCheckedAt: '2026-11-22',
}

function stub() {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (String(url).includes('/integrations/pluggy'))
        return Promise.resolve(jsonResponse(INTEGRATION))
      if (String(url).includes('/connections')) {
        return Promise.resolve(jsonResponse({ items: [], hasMore: false }))
      }
      return Promise.resolve(new Response('{}', { status: 404 }))
    }),
  )
}

function renderWizard(route: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/settings/integration/connect" element={<ConnectionOnboardingWizard />} />
    </Routes>,
    { route },
  )
}

describe('ConnectionOnboardingWizard acessibilidade', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => vi.unstubAllGlobals())

  it('introdução sem violações e com foco no título da etapa', async () => {
    stub()
    const { container } = renderWizard('/settings/integration/connect?from=accounts&step=intro')

    await screen.findByText('Entenda como conectar sua instituição')
    const heading = screen.getByRole('heading', { name: 'Entenda como conectar sua instituição' })
    await vi.waitFor(() => expect(document.activeElement).toBe(heading))
    await expectNoA11yViolations(container)
  })

  it('etapa de código sem violações e operável por teclado', async () => {
    stub()
    const user = userEvent.setup()
    const { container } = renderWizard('/settings/integration/connect?from=cards&step=code')

    const codeInput = await screen.findByLabelText(/Código da conexão/)
    for (let index = 0; index < 6; index += 1) {
      if (document.activeElement === codeInput) break
      await user.tab()
    }
    expect(document.activeElement).toBe(codeInput)
    await expectNoA11yViolations(container)
    expect(screen.getByText('Conectar')).toHaveAttribute('aria-current', 'step')
  })

  it('avança de etapa movendo o foco para o novo título', async () => {
    stub()
    const user = userEvent.setup()
    renderWizard('/settings/integration/connect?from=accounts&step=intro')

    await user.click(await screen.findByRole('button', { name: 'Continuar' }))
    const heading = await screen.findByText('Informe o código da conexão')
    await vi.waitFor(() => expect(document.activeElement).toBe(heading))
  })
})
