import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ConnectionOnboardingWizard } from '@/features/integration/components/ConnectionOnboardingWizard'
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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function problemResponse(body: unknown, status: number): Response {
  return new Response(
    JSON.stringify({
      type: 'urn:delta-finance:error',
      title: 'Erro',
      status,
      ...(body as Record<string, unknown>),
    }),
    {
      status,
      headers: { 'content-type': 'application/problem+json' },
    },
  )
}

interface StubOptions {
  readonly configured?: boolean
  readonly connectionCount?: number
  readonly connectionLimit?: number
  readonly addStatus?: number
  readonly addBody?: unknown
}

function stub(options: StubOptions = {}) {
  const configured = options.configured ?? true
  const integration = {
    ...INTEGRATION,
    clientIdMasked: configured ? INTEGRATION.clientIdMasked : undefined,
    status: configured ? 'ACTIVE' : 'INCOMPLETE',
    connectionCount: options.connectionCount ?? 0,
    connectionLimit: options.connectionLimit ?? 5,
  }
  const fetchMock = vi.fn((url: string, init: RequestInit = {}) => {
    const value = String(url)
    if (value.includes('/integrations/pluggy') && init.method === 'PUT') {
      return Promise.resolve(
        jsonResponse({
          ...integration,
          clientIdMasked: INTEGRATION.clientIdMasked,
          status: 'ACTIVE',
        }),
      )
    }
    if (value.includes('/integrations/pluggy/validate')) {
      return Promise.resolve(jsonResponse({ valid: true, itemValidated: false }))
    }
    if (value.includes('/integrations/pluggy')) {
      return Promise.resolve(jsonResponse(integration))
    }
    if (value.includes('/connections') && init.method === 'POST') {
      if (options.addStatus) {
        return Promise.resolve(
          problemResponse(
            options.addBody ?? { code: 'VALIDATION_FAILED', detail: 'Código inválido.' },
            options.addStatus,
          ),
        )
      }
      return Promise.resolve(
        jsonResponse(
          {
            id: 'conn-new',
            itemIdMasked: 'item…0001',
            institutionName: 'Banco Novo',
            displayName: 'Banco Novo',
            nameCustomized: false,
            status: 'ACTIVE',
            accountCount: 0,
            quality: { state: 'IMPORT_PENDING', action: 'WAIT_IMPORT' },
          },
          201,
        ),
      )
    }
    if (value.includes('/connections')) {
      return Promise.resolve(jsonResponse({ items: [], hasMore: false }))
    }
    return Promise.resolve(new Response('{}', { status: 404 }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function renderWizard(route = '/settings/integration/connect?from=accounts&step=intro') {
  return renderWithProviders(
    <Routes>
      <Route path="/settings/integration/connect" element={<ConnectionOnboardingWizard />} />
      <Route path="/settings/integration" element={<h1>Central de instituições</h1>} />
    </Routes>,
    { route },
  )
}

describe('ConnectionOnboardingWizard', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    localStorage.clear()
    sessionStorage.clear()
  })

  afterEach(() => vi.unstubAllGlobals())

  it('avança da introdução para o código quando as credenciais já existem', async () => {
    stub()
    const user = userEvent.setup()
    renderWizard()

    expect(await screen.findByText('Entenda como conectar sua instituição')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByText('Informe o código da conexão')).toBeInTheDocument()
    expect(screen.getByText('Conectar')).toHaveAttribute('aria-current', 'step')
  })

  it('abre a etapa de credenciais quando não configuradas', async () => {
    stub({ configured: false })
    const user = userEvent.setup()
    renderWizard()

    await user.click(await screen.findByRole('button', { name: 'Continuar' }))

    expect(await screen.findByText('Configure o Meu Pluggy')).toBeInTheDocument()
    expect(screen.getByLabelText('Client Secret')).toHaveAttribute('type', 'password')
    expect(screen.getByLabelText('Client Secret')).toHaveAttribute('autocomplete', 'off')
  })

  it('salva credenciais e continua para o código sem expor o segredo', async () => {
    const fetchMock = stub({ configured: false })
    const user = userEvent.setup()
    renderWizard('/settings/integration/connect?from=accounts&step=credentials')

    await user.type(await screen.findByLabelText('Client ID'), 'client-novo')
    await user.type(screen.getByLabelText('Client Secret'), 'segredo-novo')
    await user.click(screen.getByRole('button', { name: 'Salvar e continuar' }))

    expect(await screen.findByText('Informe o código da conexão')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/integrations/pluggy'),
      expect.objectContaining({ method: 'PUT' }),
    )
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })

  it('cria a conexão com importação inicial assíncrona e navega imediatamente', async () => {
    const fetchMock = stub()
    const user = userEvent.setup()
    renderWizard('/settings/integration/connect?from=cards&step=code')

    await user.type(await screen.findByLabelText(/Código da conexão/), 'codigo-valido')
    await user.click(screen.getByRole('button', { name: 'Validar e conectar' }))

    expect(await screen.findByText('Central de instituições')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/connections?enqueueInitialImport=true',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ itemId: 'codigo-valido' }),
      }),
    )
  })

  it('exibe erro no campo e permanece na etapa quando o código é inválido', async () => {
    stub({
      addStatus: 422,
      addBody: {
        code: 'VALIDATION_FAILED',
        detail: 'O itemId informado não pertence à aplicação.',
        errors: [{ field: 'itemId', message: 'O itemId informado não pertence à aplicação.' }],
      },
    })
    const user = userEvent.setup()
    renderWizard('/settings/integration/connect?from=accounts&step=code')

    await user.type(await screen.findByLabelText(/Código da conexão/), 'codigo-invalido')
    await user.click(screen.getByRole('button', { name: 'Validar e conectar' }))

    expect(await screen.findByText(/não pertence à aplicação/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Código da conexão/)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByText('Central de instituições')).not.toBeInTheDocument()
  })

  it('trata duplicidade sem criar outra conexão', async () => {
    stub({
      addStatus: 409,
      addBody: { code: 'ITEM_ALREADY_CONNECTED', detail: 'Este item já está conectado.' },
    })
    const user = userEvent.setup()
    renderWizard('/settings/integration/connect?from=accounts&step=code')

    await user.type(await screen.findByLabelText(/Código da conexão/), 'codigo-duplicado')
    await user.click(screen.getByRole('button', { name: 'Validar e conectar' }))

    expect(await screen.findByText('Instituição já conectada')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ver instituições conectadas' })).toBeInTheDocument()
  })

  it('bloqueia o envio quando o limite do conector foi atingido', async () => {
    stub({ connectionCount: 5, connectionLimit: 5 })
    renderWizard('/settings/integration/connect?from=accounts&step=code')

    expect(await screen.findByText(/Limite atingido/)).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Validar e conectar' })).toBeDisabled(),
    )
  })

  it('revisa credenciais no contexto da etapa de código sem perder a origem', async () => {
    stub()
    const user = userEvent.setup()
    renderWizard('/settings/integration/connect?from=cards&step=code')

    expect(await screen.findByText(/Meu Pluggy configurado/)).toBeInTheDocument()
    expect(screen.getByText('clie…lice')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Revisar credenciais' }))
    expect(screen.getByLabelText('Client ID')).toBeInTheDocument()
    expect(screen.getByLabelText('Client Secret')).toBeInTheDocument()
    expect(screen.getByText('Informe o código da conexão')).toBeInTheDocument()
  })

  it('volta da etapa de código sem perder o contexto', async () => {
    stub()
    const user = userEvent.setup()
    renderWizard('/settings/integration/connect?from=cards&step=code')

    await screen.findByLabelText(/Código da conexão/)
    await user.click(screen.getByRole('button', { name: 'Voltar' }))

    expect(await screen.findByText('Entenda como conectar sua instituição')).toBeInTheDocument()
  })

  it('mantém a etapa na URL e limpa campos sensíveis ao recarregar', async () => {
    stub()
    const user = userEvent.setup()
    const { unmount } = renderWizard('/settings/integration/connect?from=accounts&step=code')

    await user.type(await screen.findByLabelText(/Código da conexão/), 'codigo-parcial')
    unmount()

    renderWizard('/settings/integration/connect?from=accounts&step=code')
    const input = await screen.findByLabelText(/Código da conexão/)
    expect(input).toHaveValue('')
  })
})
