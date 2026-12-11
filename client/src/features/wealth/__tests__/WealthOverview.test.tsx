import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { currentCivilMonth } from '@/lib/format'
import { lastCivilMonths } from '@/lib/month/useMonthParam'
import { WealthPage } from '@/features/wealth/pages/WealthPage'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

const USER = {
  id: 'user-1',
  username: 'alice.wealth',
  createdAt: '2026-10-20T12:00:00Z',
}

const OVERVIEW = {
  referenceDate: '2026-10-24',
  grossAssets: '1500.00',
  liabilities: '300.00',
  netWorth: '1200.00',
  completeness: 'PARTIAL',
  hasData: true,
  items: [
    {
      sourceType: 'ACCOUNT',
      sourceId: 'acc-bank',
      description: 'Conta Alfa',
      value: '1000.00',
      included: true,
      origin: 'IMPORTED',
      referenceDate: '2026-10-24',
      stale: false,
    },
    {
      sourceType: 'ACCOUNT',
      sourceId: 'acc-gap',
      description: 'Conta sem saldo',
      value: '0.00',
      included: false,
      exclusionReason: 'Saldo não informado.',
      origin: 'IMPORTED',
      stale: false,
    },
    {
      sourceType: 'CARD',
      sourceId: 'card-1',
      description: 'Cartão Alfa',
      value: '100.00',
      included: true,
      origin: 'IMPORTED',
      referenceDate: '2026-10-24',
      stale: false,
    },
    {
      sourceType: 'MANUAL_ASSET',
      sourceId: 'item-1',
      description: 'Tesouro reserva',
      value: '500.00',
      included: true,
      origin: 'MANUAL',
      referenceDate: '2026-10-23',
      stale: false,
    },
    {
      sourceType: 'MANUAL_LIABILITY',
      sourceId: 'item-2',
      description: 'Empréstimo',
      value: '200.00',
      included: true,
      origin: 'MANUAL',
      referenceDate: '2026-10-23',
      stale: false,
    },
  ],
}

const SNAPSHOTS = [
  {
    id: 'snap-2',
    referenceDate: '2026-10-31',
    capturedAt: '2026-11-01T03:10:00Z',
    trigger: 'SCHEDULED',
    completeness: 'PARTIAL',
    grossAssets: '1500.00',
    liabilities: '300.00',
    netWorth: '1200.00',
    itemCount: 5,
    includedItemCount: 4,
    hasPartialData: true,
  },
  {
    id: 'snap-1',
    referenceDate: '2026-09-30',
    capturedAt: '2026-10-01T03:10:00Z',
    trigger: 'SCHEDULED',
    completeness: 'COMPLETE',
    grossAssets: '1400.00',
    liabilities: '250.00',
    netWorth: '1150.00',
    itemCount: 4,
    includedItemCount: 4,
    hasPartialData: false,
  },
]

const MANUAL_ITEMS = [
  {
    id: 'item-1',
    kind: 'ASSET',
    type: 'INVESTMENT',
    description: 'Tesouro reserva',
    referenceValue: '500.00',
    referenceDate: '2026-10-23',
  },
  {
    id: 'item-2',
    kind: 'LIABILITY',
    type: 'LOAN',
    description: 'Empréstimo',
    referenceValue: '200.00',
    referenceDate: '2026-10-23',
  },
]

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

interface StubState {
  manualItems: Array<Record<string, unknown>>
}

const CARDS = {
  totalOutstanding: '100.00',
  totalLimit: '5000.00',
  totalUsed: '100.00',
  nextDueDate: '2026-11-10',
  items: [
    {
      accountId: 'card-1',
      alias: 'Cartão Alfa',
      institutionName: 'Banco Alfa',
      status: 'ACTIVE',
      currency: 'BRL',
      invoiceSummary: { amount: '100.00', dueDate: '2026-11-10', status: 'OPEN' },
      availableLimit: '4900.00',
      overdueAmount: null,
    },
  ],
}

const ACCOUNT = {
  id: 'acc-bank',
  type: 'BANK',
  origin: 'IMPORTED',
  institutionName: 'Banco Alfa',
  alias: 'Conta Alfa',
  currency: 'BRL',
  currentBalance: '1000.00',
  hasReservedBalance: true,
  reservedBalanceTotal: '300.00',
  status: 'ACTIVE',
}

function stubApi({
  snapshots = SNAPSHOTS,
  overview = OVERVIEW,
}: {
  readonly snapshots?: readonly Record<string, unknown>[]
  readonly overview?: Record<string, unknown>
} = {}): {
  mock: ReturnType<typeof vi.fn>
  state: StubState
} {
  const state: StubState = { manualItems: [...MANUAL_ITEMS] }
  const mock = vi.fn((url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET'
    if (url.includes('/auth/me')) return jsonResponse(USER)
    if (url.includes('/wealth/overview')) return jsonResponse(overview)
    if (url.includes('/wealth/history') && method === 'GET') {
      return jsonResponse(snapshots)
    }
    if (url.endsWith('/cards/overview')) return jsonResponse(CARDS)
    if (url.includes('/accounts/acc-bank')) return jsonResponse(ACCOUNT)
    if (url.includes('/transactions')) {
      return jsonResponse({
        items: [
          {
            id: 'tx-1',
            accountId: 'acc-bank',
            type: 'DEBIT',
            description: 'Mercado',
            postedOn: '2026-10-20',
            amount: '-80.00',
            currency: 'BRL',
          },
        ],
        hasMore: false,
      })
    }
    if (url.includes('/investments/returns')) {
      return jsonResponse({
        months: [{ month: '2026-10', gain: '120.00', rate: '0.800000', quality: 'COMPLETE' }],
      })
    }
    if (url.endsWith('/wealth/manual-items') && method === 'GET') {
      return jsonResponse({ items: state.manualItems })
    }
    if (url.endsWith('/wealth/manual-items') && method === 'POST') {
      const body = JSON.parse(String(init.body)) as Record<string, string>
      const created = {
        id: 'item-new',
        kind: body.kind,
        type: body.type,
        description: body.description,
        referenceValue: body.referenceValue,
        referenceDate: body.referenceDate,
        notes: body.notes,
      }
      state.manualItems = [created, ...state.manualItems]
      return jsonResponse(created, 201)
    }
    if (url.includes('/wealth/manual-items/') && method === 'DELETE') {
      const id = url.split('/').pop() ?? ''
      state.manualItems = state.manualItems.filter((item) => item.id !== id)
      return new Response(null, { status: 204 })
    }
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return { mock, state }
}

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/wealth" element={<WealthPage />} />
    </Routes>,
    { route: '/wealth' },
  )
}

describe('Patrimônio v2', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('mostra o patrimônio líquido, as seções e o rendimento do mês', async () => {
    stubApi()
    renderPage()

    expect(await screen.findByRole('heading', { level: 1, name: 'Patrimônio' })).toBeInTheDocument()
    const hero = await screen.findByRole('region', { name: 'Patrimônio líquido' })
    expect(within(hero).getByText(/R\$\s*1\.200,00/)).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Últimos 12 meses' })).toBeInTheDocument()

    const accounts = screen.getByRole('region', { name: 'Contas' })
    expect(within(accounts).getByText('Conta Alfa')).toBeInTheDocument()
    // Conta fora do cálculo não aparece na lista.
    expect(within(accounts).queryByText('Conta sem saldo')).toBeNull()

    const investments = screen.getByRole('region', { name: 'Investimentos' })
    expect(await within(investments).findByText(/0,80%/)).toBeInTheDocument()

    const cards = await screen.findByRole('region', { name: 'Cartões' })
    expect(within(cards).getByText('Cartão Alfa')).toBeInTheDocument()

    const assets = screen.getByRole('region', { name: 'Outros bens' })
    expect(within(assets).getByText('Tesouro reserva')).toBeInTheDocument()
    expect(within(assets).getByText('Empréstimo')).toBeInTheDocument()
    // Sem abas: contas, cartões e investimentos moram na mesma página.
    expect(screen.queryByRole('tablist')).toBeNull()
  })

  it('abre a conta em folha com reserva e últimos lançamentos', async () => {
    stubApi()
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: /Conta Alfa/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Conta Alfa' })
    expect(await within(sheet).findByText(/soma no patrimônio/)).toBeInTheDocument()
    expect(await within(sheet).findByText('Mercado')).toBeInTheDocument()
    expect(within(sheet).getByRole('link', { name: 'Ver no Extrato' })).toHaveAttribute(
      'href',
      '/transactions?accountId=acc-bank',
    )
  })

  it('cria item manual como ativo com valor e data de referência', async () => {
    const { mock } = stubApi()
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Patrimônio' })
    await user.click(await screen.findByRole('button', { name: 'Adicionar' }))
    const sheet = await screen.findByRole('dialog', { name: 'Novo bem' })
    await user.selectOptions(within(sheet).getByLabelText('Natureza'), 'ASSET')
    await user.type(within(sheet).getByLabelText('Tipo do item'), 'IMOVEL')
    await user.type(within(sheet).getByLabelText('Descrição'), 'Apartamento')
    await user.type(within(sheet).getByLabelText('Valor de referência'), '250000.00')
    fireEvent.change(within(sheet).getByLabelText('Data de referência'), {
      target: { value: '2026-10-22' },
    })
    await user.click(within(sheet).getByRole('button', { name: 'Salvar' }))

    await waitFor(() => {
      const post = mock.mock.calls.find(
        ([url, init]) => String(url).endsWith('/wealth/manual-items') && init?.method === 'POST',
      )
      expect(post).toBeDefined()
      expect(JSON.parse(String(post?.[1]?.body))).toEqual({
        kind: 'ASSET',
        type: 'IMOVEL',
        description: 'Apartamento',
        referenceValue: '250000.00',
        referenceDate: '2026-10-22',
      })
    })
    expect(await screen.findByText('Apartamento')).toBeInTheDocument()
  })

  it('mantém acessibilidade WCAG 2.1 A/AA', async () => {
    stubApi()
    renderPage()

    await screen.findByRole('region', { name: 'Patrimônio líquido' })
    await expectNoA11yViolations()
  })

  it('não apresenta zero artificial quando não há dados consolidáveis', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/wealth/overview')) {
          return jsonResponse({
            ...OVERVIEW,
            grossAssets: '0.00',
            liabilities: '0.00',
            netWorth: '0.00',
            completeness: 'PARTIAL',
            hasData: false,
            items: [],
          })
        }
        if (url.endsWith('/wealth/manual-items')) return jsonResponse({ items: [] })
        if (url.includes('/wealth/history')) return jsonResponse([])
        return jsonResponse({}, 404)
      }),
    )
    renderPage()

    const hero = await screen.findByRole('region', { name: 'Patrimônio líquido' })
    expect(within(hero).queryByText(/R\$\s*0,00/)).toBeNull()
  })

  it('não mostra notas técnicas de total parcial nem de reservas', async () => {
    stubApi()
    renderPage()

    await screen.findByRole('region', { name: 'Patrimônio líquido' })
    expect(screen.queryByText('Total parcial.')).toBeNull()
    expect(screen.queryByText('Meses antigos sem reservas.')).toBeNull()
  })

  it('mostra a variação desde o mês anterior abaixo do valor', async () => {
    const previous = lastCivilMonths(currentCivilMonth(), 2)[0] ?? ''
    stubApi({
      overview: { ...OVERVIEW, netWorth: '12300.00' },
      snapshots: [
        {
          ...SNAPSHOTS[1],
          id: 'snap-prev',
          referenceDate: `${previous}-28`,
          netWorth: '10000.00',
        },
      ],
    })
    renderPage()

    const line = await screen.findByText(/desde novembro|desde [a-zç]+$/)
    expect(line.textContent).toMatch(/^\+R\$\s*2\.300/)
    expect(line.textContent).toMatch(/desde [a-zç]+$/)
  })

  it('omite a variação quando não há snapshot do mês anterior', async () => {
    stubApi({ snapshots: [] })
    renderPage()

    await screen.findByRole('region', { name: 'Patrimônio líquido' })
    expect(screen.queryByText(/desde /)).toBeNull()
  })

  it('mostra a composição do patrimônio', async () => {
    stubApi()
    renderPage()

    expect(await screen.findByRole('img', { name: /Composição/ })).toBeInTheDocument()
  })
})
