import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CardsPage } from '@/features/cards/pages/CardsPage'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

const OVERVIEW = {
  totalOutstanding: '180.00',
  totalLimit: '8000.00',
  totalUsed: '180.00',
  nextDueDate: '2026-11-15',
  items: [
    {
      accountId: 'card-1',
      alias: 'Cartão Alfa',
      institutionName: 'Banco Alfa',
      status: 'ACTIVE',
      currency: 'BRL',
      hasCycle: true,
      closingDay: 5,
      dueDay: 15,
      creditLimit: '5000.00',
      creditBalance: '0.00',
      availableCreditLimit: '4820.00',
      brand: 'VISA',
      level: 'PLATINUM',
      last4: '1234',
      usedAmount: '180.00',
      usedAmountEstimated: false,
      creditLimitSource: 'PROVIDER',
      cycleSource: 'PROVIDER',
      lastSyncAt: '2026-10-23T12:00:00Z',
      outstanding: '180.00',
      invoicedOutstanding: '180.00',
      providerDifference: '0.00',
      utilization: '3.60',
      nextDueDate: '2026-11-15',
      currentInvoice: {
        id: 'invoice-1',
        cardAccountId: 'card-1',
        cycleStart: '2026-09-06',
        cycleEnd: '2026-10-05',
        closingDate: '2026-10-05',
        dueDate: '2026-11-15',
        status: 'CLOSED',
        total: '180.00',
        paymentsTotal: '0.00',
        outstanding: '180.00',
        appliedCredit: '0.00',
        minimumPayment: null,
        source: 'LOCAL',
        hasAdjustments: false,
        adjustmentCount: 0,
      },
      nextDueInvoice: {
        id: 'invoice-1',
        cardAccountId: 'card-1',
        cycleStart: '2026-09-06',
        cycleEnd: '2026-10-05',
        closingDate: '2026-10-05',
        dueDate: '2026-11-15',
        status: 'CLOSED',
        total: '180.00',
        paymentsTotal: '0.00',
        outstanding: '180.00',
        appliedCredit: '0.00',
        minimumPayment: null,
        source: 'LOCAL',
        hasAdjustments: false,
        adjustmentCount: 0,
      },
      unallocatedCount: 0,
    },
    {
      accountId: 'card-2',
      alias: 'Cartão sem ciclo',
      institutionName: 'Banco Beta',
      status: 'ACTIVE',
      currency: 'BRL',
      hasCycle: false,
      closingDay: null,
      dueDay: null,
      creditLimit: null,
      creditBalance: null,
      usedAmount: '30.00',
      usedAmountEstimated: true,
      creditLimitSource: null,
      cycleSource: null,
      lastSyncAt: null,
      outstanding: '0.00',
      invoicedOutstanding: '0.00',
      providerDifference: '0.00',
      utilization: null,
      nextDueDate: null,
      currentInvoice: null,
      nextDueInvoice: null,
      unallocatedCount: 2,
    },
  ],
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function stubApi(overview: unknown = OVERVIEW) {
  const mock = vi.fn((url: string) => {
    if (url.includes('/cards/overview')) return jsonResponse(overview)
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

describe('painel de cartões', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    stubApi()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('distingue limite ausente, zero declarado e subtotal parcial', async () => {
    const base = OVERVIEW.items[0]!
    stubApi({
      ...OVERVIEW,
      totalLimit: '5000.00',
      items: [
        base,
        { ...base, accountId: 'card-2', alias: 'Sem limite', creditLimit: null },
        {
          ...base,
          accountId: 'card-3',
          alias: 'Limite zero',
          creditLimit: '0.00',
          availableCreditLimit: '0.00',
          usedAmount: '0.00',
        },
      ],
    })
    renderWithProviders(<CardsPage />, { route: '/cards' })

    expect(await screen.findByText('Limite total conhecido')).toBeInTheDocument()
    expect(screen.getByText(/Soma de 2 de 3 cartões/)).toBeInTheDocument()
    expect(screen.queryByText(/Ordenados pela API/)).not.toBeInTheDocument()
    expect(screen.queryByText(/na base informada pela instituição/)).not.toBeInTheDocument()
  })

  it('não apresenta zero quando nenhum limite é conhecido', async () => {
    const base = OVERVIEW.items[0]!
    stubApi({
      ...OVERVIEW,
      totalLimit: '0.00',
      items: [{ ...base, creditLimit: null }],
    })
    renderWithProviders(<CardsPage />, { route: '/cards' })

    const label = await screen.findByText('Limite total conhecido')
    expect(
      within(label.parentElement as HTMLElement).getByText('Não informado'),
    ).toBeInTheDocument()
  })

  it('mostra totais, fatura, utilização e pendência de ciclo sem misturar contas', async () => {
    renderWithProviders(<CardsPage />, { route: '/cards' })

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cartões de crédito' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('R$ 8.000,00')).toBeInTheDocument()

    expect(screen.getAllByText('R$ 180,00').length).toBeGreaterThan(0)
    expect(screen.getAllByText('3,6%').length).toBeGreaterThan(0)

    const cardHeading = screen.getByRole('heading', { level: 3, name: 'Cartão Alfa' })
    const card = cardHeading.closest('article')
    expect(card).not.toBeNull()
    expect(within(card as HTMLElement).getAllByText('R$ 180,00').length).toBeGreaterThan(0)
    expect(within(card as HTMLElement).getByText('Fechada')).toBeInTheDocument()
    expect(within(card as HTMLElement).getByText('Última fatura')).toBeInTheDocument()
    expect(within(card as HTMLElement).queryByText('Fatura atual')).not.toBeInTheDocument()
    expect(within(card as HTMLElement).getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '3.6',
    )
    expect(within(card as HTMLElement).getByText('VISA · PLATINUM · •••• 1234')).toBeInTheDocument()
    expect(within(card as HTMLElement).getByText('R$ 4.820,00')).toBeInTheDocument()
    expect(
      within(card as HTMLElement)
        .getByRole('link', { name: 'Abrir cartão' })
        .getAttribute('href'),
    ).toMatch(/^\/cards\/card-1\?month=\d{4}-\d{2}$/)
    expect(
      within(card as HTMLElement)
        .getByRole('link', { name: 'Faturas' })
        .getAttribute('href'),
    ).toMatch(/^\/cards\/card-1\/invoices\?month=\d{4}-\d{2}$/)

    expect(screen.getByText('Ciclo não configurado')).toBeInTheDocument()
    expect(screen.getByText(/2 compras sem fatura/)).toBeInTheDocument()
    expect(screen.getByText('Utilizado (estimativa)')).toBeInTheDocument()
    expect(screen.getAllByText(/utilizado pela posição da instituição/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/limite informado pela instituição/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/ciclo informado pela instituição/).length).toBeGreaterThan(0)
  })

  it('abre o diálogo de pagamento diretamente do resumo do cartão', async () => {
    const user = userEvent.setup()
    renderWithProviders(<CardsPage />, { route: '/cards' })

    await screen.findByRole('heading', { level: 3, name: 'Cartão Alfa' })
    await user.click(screen.getAllByRole('button', { name: 'Registrar pagamento' })[0]!)
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/Cartão Alfa · ciclo/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Restante atual:/)).toHaveTextContent('R$ 180,00')
    expect(within(dialog).getByLabelText('Conta de pagamento')).toBeInTheDocument()
  })

  it('distingue carregamento e ausência de conta elegível no diálogo', async () => {
    let resolveAccounts: ((response: Response) => void) | null = null
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/cards/overview')) return jsonResponse(OVERVIEW)
        if (url.includes('/accounts')) {
          return new Promise<Response>((resolve) => {
            resolveAccounts = resolve
          })
        }
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderWithProviders(<CardsPage />, { route: '/cards' })

    await screen.findByRole('heading', { level: 3, name: 'Cartão Alfa' })
    await user.click(screen.getAllByRole('button', { name: 'Registrar pagamento' })[0]!)
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Carregando contas de pagamento…')).toBeInTheDocument()

    await act(async () => {
      resolveAccounts?.(jsonResponse({ items: [] }))
    })

    expect(await within(dialog).findByText(/Nenhuma conta ativa compatível/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Registrar pagamento' })).toBeDisabled()
  })

  it('permite tentar novamente quando a consulta de contas falha', async () => {
    let fail = true
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/cards/overview')) return jsonResponse(OVERVIEW)
        if (url.includes('/accounts')) {
          return fail
            ? jsonResponse({}, 500)
            : jsonResponse({
                items: [
                  {
                    id: 'acc-bank',
                    type: 'BANK',
                    status: 'ACTIVE',
                    currency: 'BRL',
                    alias: 'Conta de pagamento',
                  },
                ],
              })
        }
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderWithProviders(<CardsPage />, { route: '/cards' })

    await screen.findByRole('heading', { level: 3, name: 'Cartão Alfa' })
    await user.click(screen.getAllByRole('button', { name: 'Registrar pagamento' })[0]!)
    const dialog = screen.getByRole('dialog')
    expect(await within(dialog).findByText('Contas de pagamento indisponíveis')).toBeInTheDocument()

    fail = false
    await user.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }))
    expect(
      await within(dialog).findByRole('option', { name: 'Conta de pagamento' }),
    ).toBeInTheDocument()
  })

  it('permite tentar novamente quando o resumo dos cartões falha', async () => {
    let fail = true
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/cards/overview')) {
          return fail ? jsonResponse({}, 500) : jsonResponse(OVERVIEW)
        }
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderWithProviders(<CardsPage />, { route: '/cards' })

    expect(await screen.findByText('Não foi possível carregar os cartões')).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    expect(await screen.findByText('R$ 8.000,00')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Cartão Alfa' })).toBeInTheDocument()
  })

  it('não tem violações WCAG 2.1 A/AA', async () => {
    renderWithProviders(<CardsPage />, { route: '/cards' })
    await screen.findByText('R$ 8.000,00')
    await expectNoA11yViolations()
  })

  it('usa “Conectar instituição” como CTA primária', async () => {
    stubApi()
    renderWithProviders(<CardsPage />)

    await screen.findByRole('heading', { level: 1, name: 'Cartões de crédito' })
    const connect = screen.getAllByRole('link', { name: 'Conectar instituição' })[0]!
    expect(connect).toHaveAttribute('href', '/settings/integration/connect?from=cards&step=intro')
    expect(screen.getByRole('link', { name: 'Ver contas' })).toBeInTheDocument()
  })
})

describe('origem do limite e do ciclo', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('distingue limite local, limite importado e origem ausente sem recalcular valores', async () => {
    const overview = {
      ...OVERVIEW,
      items: [
        {
          ...OVERVIEW.items[0]!,
          accountId: 'card-local',
          alias: 'Cartão local',
          creditLimitSource: 'USER',
          cycleSource: 'USER',
          lastSyncAt: null,
        },
        {
          ...OVERVIEW.items[0]!,
          accountId: 'card-unknown',
          alias: 'Cartão sem origem',
          creditLimitSource: null,
          cycleSource: null,
          usedAmountEstimated: true,
        },
      ],
    }
    stubApi(overview)
    renderWithProviders(<CardsPage />, { route: '/cards' })

    const local = (await screen.findByRole('heading', { level: 3, name: 'Cartão local' })).closest(
      'article',
    ) as HTMLElement
    expect(within(local).getByText(/limite configurado localmente/)).toBeInTheDocument()
    expect(within(local).getByText(/ciclo configurado localmente/)).toBeInTheDocument()
    expect(within(local).getByText(/De onde vêm estes números/)).toBeInTheDocument()
    expect(
      within(local).getByText(/utilizado derivado do limite local e do disponível da instituição/),
    ).toBeInTheDocument()
    expect(
      within(local).queryByText(/utilizado pela posição da instituição/),
    ).not.toBeInTheDocument()

    const unknown = screen
      .getByRole('heading', { level: 3, name: 'Cartão sem origem' })
      .closest('article') as HTMLElement
    expect(within(unknown).getByText(/utilizado estimado pela dívida/)).toBeInTheDocument()
    expect(within(unknown).queryByText(/origem do ciclo não informada/)).not.toBeInTheDocument()
    expect(within(unknown).getByText('Utilizado (estimativa)')).toBeInTheDocument()
  })
})
