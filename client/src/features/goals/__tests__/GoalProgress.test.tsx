import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GoalsPage } from '@/features/goals/pages/GoalsPage'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

const USER = {
  id: 'user-1',
  username: 'alice.goals',
  createdAt: '2026-10-20T12:00:00Z',
}

interface GoalFixture {
  id: string
  name: string
  targetAmount: string
  targetDate?: string | null
  sourceType: 'ACCOUNT' | 'INVESTMENT' | 'MANUAL'
  sourceId?: string | null
  sourceLabel: string
  manualAmount?: string | null
  status: 'ACTIVE' | 'ACHIEVED' | 'PAUSED' | 'ARCHIVED' | 'OVERDUE' | 'CHANGED'
  createdAt: string
  changedAt?: string | null
  currentValue?: string | null
  percentage?: string | null
  remainingAmount?: string | null
  monthlyAmount?: string | null
  quality: 'AVAILABLE' | 'STALE' | 'FROZEN' | 'UNAVAILABLE'
  referenceDate?: string | null
  negativeBalance: boolean
  migrationNotice?: { reason: string } | null
}

function goal(overrides: Partial<GoalFixture> = {}): GoalFixture {
  return {
    id: 'goal-1',
    name: 'Reserva de emergência',
    targetAmount: '3000.00',
    targetDate: null,
    sourceType: 'ACCOUNT',
    sourceId: 'acc-1',
    sourceLabel: 'Conta Alfa',
    manualAmount: null,
    status: 'ACTIVE',
    createdAt: '2026-10-20T12:00:00Z',
    currentValue: '1200.00',
    percentage: '40.00',
    remainingAmount: '1800.00',
    monthlyAmount: null,
    quality: 'AVAILABLE',
    referenceDate: '2026-12-07',
    negativeBalance: false,
    migrationNotice: null,
    ...overrides,
  }
}

const SERIES = {
  basis: 'WEALTH_SNAPSHOT',
  items: [
    {
      month: '2026-09',
      capturedOn: '2026-10-01T12:00:00Z',
      referenceDate: '2026-09-30',
      currentValue: '900.00',
      quality: 'AVAILABLE',
    },
    {
      month: '2026-10',
      capturedOn: null,
      referenceDate: null,
      currentValue: null,
      quality: 'UNAVAILABLE',
    },
    {
      month: '2026-11',
      capturedOn: '2026-12-01T12:00:00Z',
      referenceDate: '2026-11-30',
      currentValue: '1200.00',
      quality: 'AVAILABLE',
    },
  ],
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function problem(status: number, code: string, detail: string): Response {
  return new Response(
    JSON.stringify({
      type: 'about:blank',
      title: 'Erro',
      status,
      code,
      detail,
    }),
    { status, headers: { 'content-type': 'application/problem+json' } },
  )
}

function stubApi(
  initialGoals: GoalFixture[],
  options: { conflict?: boolean; ackFailure?: boolean } = {},
) {
  let goals = initialGoals
  const calls: Array<{ url: string; method: string; body?: unknown }> = []
  const mock = vi.fn((url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET'
    const body = init.body ? JSON.parse(String(init.body)) : undefined
    calls.push({ url, method, body })
    if (url.includes('/auth/me')) return jsonResponse(USER)
    if (url.endsWith('/goals') && method === 'GET') {
      return jsonResponse({ items: goals })
    }
    if (url.includes('/goals/') && url.includes('/migration-notice/acknowledgement')) {
      if (options.ackFailure) {
        return problem(500, 'INTERNAL_ERROR', 'Não foi possível confirmar a conversão.')
      }
      return new Response(null, { status: 204 })
    }
    if (url.includes('/goals/') && url.includes('/progress') && method === 'GET') {
      return jsonResponse(SERIES)
    }
    if (url.includes('/goals/') && url.endsWith('/status') && method === 'POST') {
      const id = url.split('/').slice(-2)[0] ?? ''
      const updated = goals.find((item) => item.id === id)
      if (!updated) return jsonResponse({}, 404)
      const next = { ...updated, status: body.status as GoalFixture['status'] }
      goals = goals.map((item) => (item.id === id ? next : item))
      return jsonResponse(next)
    }
    if (url.endsWith('/goals') && method === 'POST') {
      if (options.conflict) {
        return problem(409, 'GOAL_SOURCE_IN_USE', 'Esta fonte já está vinculada a outra meta.')
      }
      const created = goal({
        id: 'goal-new',
        name: String(body.name),
        targetAmount: String(body.targetAmount),
        sourceType: body.sourceType as GoalFixture['sourceType'],
        sourceId: body.sourceId ?? null,
        sourceLabel: body.sourceType === 'MANUAL' ? 'Valor manual' : 'Conta Alfa',
        manualAmount: body.manualAmount ?? null,
        currentValue: body.manualAmount ?? '0.00',
        percentage: '0.00',
        remainingAmount: String(body.targetAmount),
      })
      goals = [created, ...goals]
      return jsonResponse(created, 201)
    }
    if (url.includes('/goals/') && method === 'PATCH') {
      const id = url.split('/').pop() ?? ''
      const updated = goals.find((item) => item.id === id)
      if (!updated) return jsonResponse({}, 404)
      const next = {
        ...updated,
        name: String(body.name),
        targetAmount: String(body.targetAmount),
        manualAmount: body.manualAmount ?? null,
        currentValue: body.manualAmount ?? updated.currentValue,
        status: 'CHANGED' as const,
      }
      goals = goals.map((item) => (item.id === id ? next : item))
      return jsonResponse(next)
    }
    if (url.includes('/goals/') && method === 'DELETE') {
      const id = url.split('/').pop() ?? ''
      goals = goals.filter((item) => item.id !== id)
      return new Response(null, { status: 204 })
    }
    if (url.endsWith('/accounts')) {
      return jsonResponse({
        items: [
          {
            id: 'acc-1',
            type: 'BANK',
            origin: 'MANUAL',
            alias: 'Conta Alfa',
            currency: 'BRL',
            status: 'ACTIVE',
          },
          {
            id: 'acc-usd',
            type: 'BANK',
            origin: 'MANUAL',
            alias: 'Conta Dólar',
            currency: 'USD',
            status: 'ACTIVE',
          },
          {
            id: 'acc-inactive',
            type: 'BANK',
            origin: 'MANUAL',
            alias: 'Conta Inativa',
            currency: 'BRL',
            status: 'INACTIVE',
          },
        ],
      })
    }
    if (url.includes('/investments/holdings')) {
      return jsonResponse({
        items: [
          {
            id: 'holding-1',
            name: 'Fundo imobiliário',
            code: 'HGLG11',
            currency: 'BRL',
            status: 'ACTIVE',
          },
        ],
      })
    }
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return {
    mock,
    calls,
    get goals() {
      return goals
    },
  }
}

async function renderPage() {
  const view = renderWithProviders(
    <Routes>
      <Route path="/goals" element={<GoalsPage />} />
    </Routes>,
    { route: '/goals' },
  )
  await screen.findByRole('heading', { level: 1, name: 'Metas' })
  // O provedor de ocultação deriva o namespace da sessão e remonta uma vez ao carregar /auth/me.
  await new Promise((resolve) => setTimeout(resolve, 25))
  return view
}

describe('metas financeiras', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
    window.localStorage.clear()
  })

  it('mostra fonte, guardado, restante e a evolução mensal com lacuna', async () => {
    const user = userEvent.setup()
    stubApi([goal({ monthlyAmount: '600.00', targetDate: '2027-03-10' })])
    await renderPage()

    expect(await screen.findByRole('heading', { level: 1, name: 'Metas' })).toBeInTheDocument()
    const card = await screen.findByRole('article', { name: 'Reserva de emergência' })
    expect(within(card).getByText(/Conta Alfa/)).toBeInTheDocument()
    expect(within(card).getByText(/40%/)).toBeInTheDocument()
    expect(within(card).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40')

    await user.click(within(card).getByRole('button', { name: 'Ver detalhes' }))
    const drawer = await screen.findByRole('dialog', { name: 'Reserva de emergência' })
    expect(within(drawer).getByText(/Conta Alfa/)).toBeInTheDocument()
    expect(within(drawer).getAllByText('R$ 1.200,00').length).toBeGreaterThan(0)
    expect(within(drawer).getByText('R$ 3.000,00')).toBeInTheDocument()
    expect(within(drawer).getByText('R$ 1.800,00')).toBeInTheDocument()
    expect(within(drawer).getByText(/por mês até o prazo/)).toBeInTheDocument()
    expect(await within(drawer).findByText('09/2026')).toBeInTheDocument()
    expect(within(drawer).getByText('10/2026')).toBeInTheDocument()
    expect(within(drawer).getAllByText('Sem observação').length).toBeGreaterThan(0)
    expect(within(drawer).getByText('11/2026')).toBeInTheDocument()
  })

  it('cria meta manual com quantia e envia apenas os quatro campos lógicos', async () => {
    const { mock } = stubApi([])
    const user = userEvent.setup()
    await renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Metas' })
    await user.click(screen.getByRole('button', { name: 'Nova meta' }))
    await screen.findByRole('dialog', { name: 'Nova meta' })
    await user.type(screen.getByLabelText('Nome da meta'), 'Viagem')
    await user.type(screen.getByLabelText('Valor-alvo'), '2000.00')
    await user.type(screen.getByLabelText(/Quantia manual/), '350.00')
    await user.click(
      within(screen.getByRole('dialog', { name: 'Nova meta' })).getByRole('button', {
        name: 'Criar meta',
      }),
    )

    await waitFor(() => {
      const post = mock.mock.calls.find(
        ([url, init]) => String(url).endsWith('/goals') && init?.method === 'POST',
      )
      expect(post).toBeDefined()
      expect(JSON.parse(String(post?.[1]?.body))).toEqual({
        name: 'Viagem',
        targetAmount: '2000.00',
        targetDate: null,
        sourceType: 'MANUAL',
        manualAmount: '350.00',
      })
    })
    expect(await screen.findByRole('article', { name: 'Viagem' })).toBeInTheDocument()
  })

  it('seleciona apenas conta BRL ativa e posição elegível', async () => {
    stubApi([])
    const user = userEvent.setup()
    await renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Metas' })
    await user.click(screen.getByRole('button', { name: 'Nova meta' }))
    const form = await screen.findByRole('dialog', { name: 'Nova meta' })
    const source = await within(form).findByLabelText('Fonte')
    expect(within(source).getByRole('option', { name: 'Conta Alfa' })).toBeInTheDocument()
    expect(within(source).queryByText('Conta Dólar')).not.toBeInTheDocument()
    expect(within(source).queryByText('Conta Inativa')).not.toBeInTheDocument()
    expect(within(source).getByRole('option', { name: /Fundo imobiliário/ })).toBeInTheDocument()
  })

  it('edita a quantia manual de uma meta existente', async () => {
    const { mock } = stubApi([
      goal({
        sourceType: 'MANUAL',
        sourceId: null,
        sourceLabel: 'Valor manual',
        manualAmount: '200.00',
        currentValue: '200.00',
      }),
    ])
    const user = userEvent.setup()
    await renderPage()

    const card = await screen.findByRole('article', { name: 'Reserva de emergência' })
    await user.click(within(card).getByRole('button', { name: 'Ver detalhes' }))
    const drawer = await screen.findByRole('dialog', { name: 'Reserva de emergência' })
    await user.click(within(drawer).getByRole('button', { name: 'Editar meta' }))
    await screen.findByRole('dialog', { name: 'Editar meta' })
    const amount = screen.getByLabelText(/Quantia manual/)
    await user.clear(amount)
    await user.type(amount, '350.00')
    await user.click(screen.getByRole('button', { name: 'Salvar meta' }))

    await waitFor(() => {
      const patch = mock.mock.calls.find(
        ([url, init]) => String(url).includes('/goals/goal-1') && init?.method === 'PATCH',
      )
      expect(patch).toBeDefined()
      expect(JSON.parse(String(patch?.[1]?.body)).manualAmount).toBe('350.00')
    })
  })

  it('pausa e reativa a meta', async () => {
    const { mock } = stubApi([goal()])
    const user = userEvent.setup()
    await renderPage()

    const card = await screen.findByRole('article', { name: 'Reserva de emergência' })
    await user.click(within(card).getByRole('button', { name: 'Ver detalhes' }))
    const drawer = await screen.findByRole('dialog', { name: 'Reserva de emergência' })
    await user.click(within(drawer).getByRole('button', { name: 'Pausar' }))
    expect(await within(drawer).findByText('Pausada')).toBeInTheDocument()
    expect(
      mock.mock.calls.some(
        ([url, init]) =>
          String(url).endsWith('/goals/goal-1/status') &&
          init?.method === 'POST' &&
          JSON.parse(String(init?.body)).status === 'PAUSED',
      ),
    ).toBe(true)

    await user.click(within(drawer).getByRole('button', { name: 'Reativar' }))
    expect(await within(drawer).findByText('Ativa')).toBeInTheDocument()
  })

  it('explica a conversão para manual e confirma com Entendi', async () => {
    const { mock } = stubApi([
      goal({
        sourceType: 'MANUAL',
        sourceId: null,
        sourceLabel: 'Valor manual',
        manualAmount: '8245.32',
        currentValue: '8245.32',
        remainingAmount: '0.00',
        migrationNotice: { reason: 'NET_WORTH' },
      }),
    ])
    const user = userEvent.setup()
    await renderPage()

    const card = await screen.findByRole('article', { name: 'Reserva de emergência' })
    await user.click(within(card).getByRole('button', { name: 'Ver detalhes' }))
    const drawer = await screen.findByRole('dialog', { name: 'Reserva de emergência' })
    expect(within(drawer).getByText(/acompanhava o patrimônio líquido/)).toBeInTheDocument()
    await user.click(within(drawer).getByRole('button', { name: 'Entendi' }))

    await waitFor(() => {
      expect(
        mock.mock.calls.some(([url]) =>
          String(url).endsWith('/goals/goal-1/migration-notice/acknowledgement'),
        ),
      ).toBe(true)
    })
    await waitFor(() => {
      expect(within(drawer).queryByText(/acompanhava o patrimônio líquido/)).not.toBeInTheDocument()
    })
  })

  it('mantém o aviso visível quando a confirmação falha', async () => {
    stubApi(
      [
        goal({
          sourceType: 'MANUAL',
          sourceId: null,
          sourceLabel: 'Valor manual',
          manualAmount: '8245.32',
          currentValue: '8245.32',
          migrationNotice: { reason: 'NET_WORTH' },
        }),
      ],
      { ackFailure: true },
    )
    const user = userEvent.setup()
    await renderPage()

    const card = await screen.findByRole('article', { name: 'Reserva de emergência' })
    await user.click(within(card).getByRole('button', { name: 'Ver detalhes' }))
    const drawer = await screen.findByRole('dialog', { name: 'Reserva de emergência' })
    await user.click(within(drawer).getByRole('button', { name: /^Entendi$/ }))
    expect(await within(drawer).findByRole('alert')).toHaveTextContent(
      'Não foi possível confirmar a conversão.',
    )
    expect(within(drawer).getByText(/acompanhava o patrimônio líquido/)).toBeInTheDocument()
  })

  it('mostra indisponibilidade e saldo negativo sem inventar zero', async () => {
    stubApi([
      goal({
        id: 'unavailable',
        name: 'Indisponível',
        quality: 'UNAVAILABLE',
        currentValue: null,
        percentage: null,
        remainingAmount: null,
      }),
      goal({
        id: 'negative',
        name: 'Negativa',
        negativeBalance: true,
        currentValue: '0.00',
        percentage: '0.00',
      }),
    ])
    await renderPage()

    const unavailable = await screen.findByRole('article', { name: 'Indisponível' })
    expect(within(unavailable).getByText('Valor indisponível')).toBeInTheDocument()
    const negative = screen.getByRole('article', { name: 'Negativa' })
    expect(within(negative).getByText(/saldo negativo/i)).toBeInTheDocument()
  })

  it('mantém valores ocultos também no detalhe e na tabela para leitor de tela', async () => {
    window.localStorage.setItem('delta.dashboard.visibility.user-1', 'true')
    stubApi([goal()])
    await renderPage()

    const card = await screen.findByRole('article', { name: 'Reserva de emergência' })
    expect(within(card).getAllByText('R$ ••••').length).toBeGreaterThan(0)
    const user = userEvent.setup()
    await user.click(within(card).getByRole('button', { name: 'Ver detalhes' }))
    const drawer = await screen.findByRole('dialog', { name: 'Reserva de emergência' })
    expect(within(drawer).getAllByText('R$ ••••').length).toBeGreaterThan(0)
    expect(within(drawer).getAllByLabelText('Valor oculto').length).toBeGreaterThan(0)
    expect(within(drawer).queryByText('R$ 1.200,00')).not.toBeInTheDocument()
    expect(within(drawer).queryByText('R$ 900,00')).not.toBeInTheDocument()
  })

  it('exibe conflito de fonte em uso de forma acessível', async () => {
    stubApi([], { conflict: true })
    const user = userEvent.setup()
    await renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Metas' })
    await user.click(screen.getByRole('button', { name: 'Nova meta' }))
    await screen.findByRole('dialog', { name: 'Nova meta' })
    await user.type(screen.getByLabelText('Nome da meta'), 'Duplicada')
    await user.type(screen.getByLabelText('Valor-alvo'), '100.00')
    await user.type(screen.getByLabelText(/Quantia manual/), '10.00')
    await user.click(
      within(screen.getByRole('dialog', { name: 'Nova meta' })).getByRole('button', {
        name: 'Criar meta',
      }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Esta fonte já está vinculada a outra meta.',
    )
  })

  it('não oferece CTA de transferência, compra, investimento ou ordem', async () => {
    stubApi([goal()])
    await renderPage()

    await screen.findByRole('article', { name: 'Reserva de emergência' })
    const forbidden = /transferir|pagar|comprar|vender|investir|aplicar|ordem/i
    expect(screen.queryByRole('button', { name: forbidden })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: forbidden })).not.toBeInTheDocument()
    expect(screen.queryByText(/recomendação de investimento/i)).not.toBeInTheDocument()
  })

  it('mantém acessibilidade WCAG 2.1 A/AA na lista e no detalhe', async () => {
    stubApi([goal()])
    const user = userEvent.setup()
    await renderPage()

    const card = await screen.findByRole('article', { name: 'Reserva de emergência' })
    await expectNoA11yViolations()
    await user.click(within(card).getByRole('button', { name: 'Ver detalhes' }))
    await screen.findByRole('dialog', { name: 'Reserva de emergência' })
    await expectNoA11yViolations()
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Reserva de emergência' }),
      ).not.toBeInTheDocument()
    })
  })
})
