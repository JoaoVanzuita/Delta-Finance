import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Integration } from '@/lib/api/finance'
import { AdvancedPluggyCredentialsSection } from '@/features/integration/components/AdvancedPluggyCredentialsSection'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

const INTEGRATION: Integration = {
  id: 'int-1',
  provider: 'MEU_PLUGGY',
  clientIdMasked: 'clie…lice',
  status: 'ACTIVE',
  connectionCount: 0,
  connectionLimit: 5,
  connectionLimitCheckedAt: '2026-11-22',
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function problemResponse(code: string, detail: string, status = 502): Response {
  return new Response(
    JSON.stringify({
      type: 'urn:delta-finance:error:provider_auth_failed',
      code,
      detail,
      title: 'Bad Gateway',
      status,
    }),
    {
      status,
      headers: { 'content-type': 'application/problem+json' },
    },
  )
}

describe('AdvancedPluggyCredentialsSection', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    localStorage.clear()
    sessionStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('não repete a frase sobre a aplicação pessoal', () => {
    renderWithProviders(
      <AdvancedPluggyCredentialsSection integration={undefined} submitLabel="Salvar" />,
    )
    expect(
      screen.queryByText(/Use a aplicação pessoal criada no Meu Pluggy/),
    ).not.toBeInTheDocument()
  })

  it('valida antes de salvar e limpa o segredo após sucesso', async () => {
    const onSaved = vi.fn()
    const fetchMock = vi.fn((url: string, init: RequestInit = {}) => {
      if (String(url).includes('/integrations/pluggy') && init.method === 'PUT') {
        return Promise.resolve(jsonResponse({ ...INTEGRATION, clientIdMasked: 'clie…lice' }))
      }
      return Promise.resolve(new Response('{}', { status: 404 }))
    })
    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    const { container } = renderWithProviders(
      <AdvancedPluggyCredentialsSection integration={INTEGRATION} onSaved={onSaved} />,
    )

    const secret = container.querySelector('input[type="password"]') as HTMLInputElement
    await user.type(screen.getByLabelText('Client ID'), 'client-new')
    await user.type(secret, 'segredo-super-secreto')
    await user.click(screen.getByRole('button', { name: 'Salvar credenciais' }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(secret.value).toBe('')
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/integrations/pluggy'),
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ clientId: 'client-new', clientSecret: 'segredo-super-secreto' }),
      }),
    )
  })

  it('mantém a configuração anterior quando a validação falha', async () => {
    const onSaved = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(problemResponse('PROVIDER_AUTH_FAILED', 'Credenciais recusadas.')),
      ),
    )

    const user = userEvent.setup()
    renderWithProviders(
      <AdvancedPluggyCredentialsSection integration={INTEGRATION} onSaved={onSaved} />,
    )

    await user.type(screen.getByLabelText('Client ID'), 'client-invalido')
    await user.type(screen.getByLabelText('Client Secret'), 'segredo-invalido')
    await user.click(screen.getByRole('button', { name: 'Salvar credenciais' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/Credenciais recusadas/)
    expect(screen.getByText('clie…lice')).toBeInTheDocument()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('oferece validação sem persistir', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(jsonResponse({ valid: true, itemValidated: false })),
    )
    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    renderWithProviders(<AdvancedPluggyCredentialsSection integration={INTEGRATION} />)

    await user.type(screen.getByLabelText('Client ID'), 'client-new')
    await user.type(screen.getByLabelText('Client Secret'), 'segredo')
    await user.click(screen.getByRole('button', { name: 'Validar sem salvar' }))

    expect(await screen.findByText(/Credenciais válidas/)).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/integrations/pluggy/validate'),
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('não tem violações de acessibilidade', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(jsonResponse({}))),
    )
    const { container } = renderWithProviders(
      <AdvancedPluggyCredentialsSection integration={INTEGRATION} />,
    )
    await expectNoA11yViolations(container)
  })
})
