import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AccountDetailPage } from '@/features/accounts/pages/AccountDetailPage'
import { type Account } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

const ACCOUNT: Account = {
  id: 'acc-1',
  type: 'BANK',
  subtype: 'CHECKING_ACCOUNT',
  origin: 'IMPORTED',
  institutionName: 'Banco Alfa',
  alias: 'Conta da Casa',
  providerName: 'Conta Alfa',
  nameCustomized: true,
  currency: 'BRL',
  currentBalance: '100.00',
  referenceBalance: '100.00',
  balanceReferenceAt: '2026-10-01T12:00:00Z',
  status: 'ACTIVE',
  lastSyncAt: '2026-10-23T12:00:00Z',
  connectionStatus: 'SYNCED',
}

let currentAccount: Account = { ...ACCOUNT }
let currentReserved = {
  id: 'rb-1',
  accountId: 'acc-1',
  name: 'Cofrinho Vai Brasil',
  providerName: 'Cofrinho Vai Brasil',
  nameCustomized: false,
  amount: '9000.00',
  currency: 'BRL',
  referenceDate: '2026-11-01',
  stale: false,
  amounts: [
    {
      amount: '9000.00',
      currency: 'BRL',
      indexer: 'CDI',
      rateType: 'EXPONENCIAL',
      calculation: 'DIAS_UTEIS',
      ratePeriodicity: 'ANUAL',
      preFixedRate: null,
      postFixedIndexerPercentage: '1.149992',
      indexerAdditionalInfo: null,
    },
  ],
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function stubApi() {
  const mock = vi.fn((url: string, init: RequestInit = {}) => {
    if (url.includes('/accounts/acc-1/cash-summary')) {
      return jsonResponse({
        from: '2026-10-01',
        to: '2026-10-31',
        currency: 'BRL',
        inflows: '0.00',
        outflows: '45.00',
        net: '-45.00',
        coverage: 'COMPLETE',
      })
    }
    if (url.includes('/accounts/acc-1/reserved-balances')) {
      return jsonResponse({ items: currentReserved ? [currentReserved] : [] })
    }
    if (url.includes('/wealth/reserved-balances/rb-1/history')) {
      return jsonResponse({ items: [] })
    }
    if (url.includes('/reserved-balances/rb-1/display-name') && init.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as { displayName: string }
      currentReserved = {
        ...currentReserved,
        name: body.displayName,
        nameCustomized: true,
      }
      return jsonResponse(currentReserved)
    }
    if (url.includes('/reserved-balances/rb-1/display-name') && init.method === 'DELETE') {
      currentReserved = {
        ...currentReserved,
        name: currentReserved.providerName,
        nameCustomized: false,
      }
      return jsonResponse(currentReserved)
    }
    if (url.includes('/accounts/acc-1/reserved-balance-treatment') && init.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as {
        treatment: NonNullable<Account['reservedBalanceTreatment']>
      }
      currentAccount = { ...currentAccount, reservedBalanceTreatment: body.treatment }
      return jsonResponse(currentAccount)
    }
    if (url.includes('/accounts/acc-1/investment') && init.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as { investmentAccount: boolean }
      currentAccount = { ...currentAccount, investmentAccount: body.investmentAccount }
      return jsonResponse(currentAccount)
    }
    if (url.includes('/accounts/acc-1/display-name') && init.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as { displayName: string }
      currentAccount = { ...currentAccount, alias: body.displayName }
      return jsonResponse(currentAccount)
    }
    if (url.includes('/accounts/acc-1/display-name') && init.method === 'DELETE') {
      currentAccount = {
        ...currentAccount,
        alias: currentAccount.providerName ?? currentAccount.institutionName,
        nameCustomized: false,
      }
      return jsonResponse(currentAccount)
    }
    if (url.includes('/accounts/acc-1')) return jsonResponse(currentAccount)
    if (url.includes('/transactions')) {
      return jsonResponse({
        items: [
          {
            id: 'tx-1',
            accountId: 'acc-1',
            source: 'MANUAL',
            type: 'DEBIT',
            status: 'POSTED',
            postedOn: '2026-10-20',
            amount: '-45.00',
            currency: 'BRL',
            description: 'Conta de luz',
            categoryName: 'Casa',
          },
        ],
        hasMore: false,
      })
    }
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/accounts/:id" element={<AccountDetailPage />} />
    </Routes>,
    { route: '/accounts/acc-1' },
  )
}

describe('detalhe da conta com nome personalizado', () => {
  beforeEach(() => {
    currentAccount = { ...ACCOUNT }
    currentReserved = {
      id: 'rb-1',
      accountId: 'acc-1',
      name: 'Cofrinho Vai Brasil',
      providerName: 'Cofrinho Vai Brasil',
      nameCustomized: false,
      amount: '9000.00',
      currency: 'BRL',
      referenceDate: '2026-11-01',
      stale: false,
      amounts: [
        {
          amount: '9000.00',
          currency: 'BRL',
          indexer: 'CDI',
          rateType: 'EXPONENCIAL',
          calculation: 'DIAS_UTEIS',
          ratePeriodicity: 'ANUAL',
          preFixedRate: null,
          postFixedIndexerPercentage: '1.149992',
          indexerAdditionalInfo: null,
        },
      ],
    }
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('exibe o nome original, renomeia e restaura o nome do Pluggy', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderPage()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Conta da Casa' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText(/Nome original: Conta Alfa/).length).toBeGreaterThan(0)

    await user.click(screen.getByRole('tab', { name: 'Configurações' }))
    const selectedTabs = screen.getAllByRole('tab', { selected: true })
    expect(selectedTabs).toHaveLength(1)
    expect(selectedTabs[0]).toHaveTextContent('Configurações')
    await user.click(screen.getByRole('button', { name: 'Renomear' }))
    const input = screen.getByLabelText('Nome de exibição')
    await user.clear(input)
    await user.type(input, 'Conta Nova')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Conta Nova' })).toBeInTheDocument()
    expect(await screen.findByText('Nome de exibição atualizado.')).toBeInTheDocument()
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/accounts/acc-1/display-name'),
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ displayName: 'Conta Nova' }),
        }),
      )
    })

    await user.click(screen.getByRole('button', { name: 'Restaurar nome original do Pluggy' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Conta Alfa' })).toBeInTheDocument()
    expect(screen.queryByText(/Nome original: Conta Alfa/)).not.toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/accounts/acc-1/display-name'),
      expect.objectContaining({ method: 'DELETE' }),
    )
  })

  it('marca a conta como perímetro de investimento', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Conta da Casa' })
    await user.click(screen.getByRole('tab', { name: 'Configurações' }))
    const checkbox = screen.getByRole('checkbox', {
      name: /Usar esta conta para aportes e resgates/i,
    })
    expect(checkbox).not.toBeChecked()
    await user.click(checkbox)

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/accounts/acc-1/investment'),
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ investmentAccount: true }),
        }),
      )
    })
  })

  it('mostra o saldo reservado em uma linha e mantém o nome editável', async () => {
    currentAccount = {
      ...ACCOUNT,
      hasReservedBalance: true,
      reservedBalanceTotal: '9000.00',
      reservedBalanceTreatment: 'SEPARATE_ASSET',
      reservedBalanceTreatmentSource: 'ACCOUNT',
    }
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Conta da Casa' })
    const section = await screen.findByRole('region', { name: 'Saldos reservados' })
    expect(within(section).getByText('Cofrinho Vai Brasil')).toBeInTheDocument()
    expect(within(section).getAllByText(/R\$\s*9\.000,00/).length).toBe(1)
    // Sem seletor de tratamento e sem série mensal: uma linha informativa.
    expect(within(section).queryByLabelText('Opções avançadas da conta')).not.toBeInTheDocument()
    expect(within(section).queryByRole('button', { name: /histórico/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/R\$\s*9\.100,00/)).not.toBeInTheDocument()

    await user.click(within(section).getByRole('button', { name: 'Renomear' }))
    const input = screen.getByLabelText('Nome de exibição')
    await user.clear(input)
    await user.type(input, 'Reserva de emergência')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByText('Reserva de emergência')).toBeInTheDocument()
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/reserved-balances/rb-1/display-name'),
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ displayName: 'Reserva de emergência' }),
        }),
      )
    })
    // O tratamento não é mais editável pela interface: nenhuma chamada ao endpoint obsoleto.
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).includes('/reserved-balance-treatment')),
    ).toHaveLength(0)
  })

  it('não mostra a linha quando a conta não tem saldo reservado', async () => {
    currentAccount = { ...ACCOUNT, hasReservedBalance: false, reservedBalanceTotal: '0.00' }
    stubApi()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Conta da Casa' })
    expect(screen.queryByRole('region', { name: 'Saldos reservados' })).not.toBeInTheDocument()
  })

  it('mostra reserva desconhecida como indisponível, nunca como zero', async () => {
    currentAccount = {
      ...ACCOUNT,
      hasReservedBalance: true,
      reservedBalanceTotal: undefined,
      reservedBalanceTreatment: 'UNKNOWN',
    }
    stubApi()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Conta da Casa' })
    const section = await screen.findByRole('region', { name: 'Saldos reservados' })
    expect(within(section).getByText('Indisponível')).toBeInTheDocument()
    expect(within(section).queryByText(/R\$\s*0,00/)).not.toBeInTheDocument()
  })

  it('mostra saldo, caixa do período e movimentações recentes antes dos dados técnicos', async () => {
    stubApi()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Conta da Casa' })
    expect(await screen.findByText('Caixa do período')).toBeInTheDocument()
    expect(screen.getByText('Entradas')).toBeInTheDocument()
    expect(screen.getByText('Saídas')).toBeInTheDocument()
    expect(screen.getByText('Variação de caixa')).toBeInTheDocument()
    expect(screen.getAllByText('Conta de luz').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/R\$\s*45,00/).length).toBeGreaterThan(0)
    expect(screen.queryByText('Disponível declarado')).not.toBeInTheDocument()
    expect(screen.queryByText(/Comparação de saldos/)).not.toBeInTheDocument()
  })

  it('mantém o editor fora de contas manuais', async () => {
    currentAccount = {
      ...ACCOUNT,
      origin: 'MANUAL',
      alias: 'Carteira',
      providerName: null,
      nameCustomized: false,
    }
    stubApi()
    renderPage()

    expect(await screen.findByRole('heading', { level: 1, name: 'Carteira' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Renomear' })).not.toBeInTheDocument()
  })
})

describe('comparação de saldos e leitura por seção', () => {
  beforeEach(() => {
    currentAccount = { ...ACCOUNT }
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('preserva o saldo conhecido e não inventa segunda posição quando a origem está desconectada', async () => {
    currentAccount = {
      ...ACCOUNT,
      referenceBalance: undefined,
      connectionStatus: 'ITEM_UNAVAILABLE',
      balanceCoverageState: 'ERROR',
      balanceFreshnessState: 'UNKNOWN',
    }
    stubApi()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Conta da Casa' })
    expect(screen.getAllByText(/R\$\s*100,00/).length).toBeGreaterThan(0)
    expect(screen.getByText('Saldo na origem')).toBeInTheDocument()
    expect(screen.getAllByText('Não informado').length).toBeGreaterThan(0)
    expect(screen.queryByText(/Comparação de saldos/)).not.toBeInTheDocument()
    expect(screen.getAllByText(/Conexão indisponível/).length).toBeGreaterThan(0)
  })

  it('repete apenas a seção que falhou e conserva a outra leitura', async () => {
    let failCash = true
    let failTransactions = true
    let cashCalls = 0
    let transactionCalls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/accounts/acc-1/cash-summary')) {
          cashCalls++
          return failCash
            ? jsonResponse({}, 500)
            : jsonResponse({
                from: '2026-10-01',
                to: '2026-10-31',
                currency: 'BRL',
                inflows: '0.00',
                outflows: '45.00',
                net: '-45.00',
                coverage: 'COMPLETE',
              })
        }
        if (url.includes('/accounts/acc-1')) return jsonResponse(currentAccount)
        if (url.includes('/transactions')) {
          transactionCalls++
          return failTransactions
            ? jsonResponse({}, 500)
            : jsonResponse({
                items: [
                  {
                    id: 'tx-1',
                    accountId: 'acc-1',
                    source: 'MANUAL',
                    type: 'DEBIT',
                    status: 'POSTED',
                    postedOn: '2026-10-20',
                    amount: '-45.00',
                    currency: 'BRL',
                    description: 'Conta de luz',
                    categoryName: 'Casa',
                  },
                ],
                hasMore: false,
              })
        }
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText('Caixa do período indisponível')).toBeInTheDocument()
    expect(screen.getAllByText('Movimentações indisponíveis').length).toBeGreaterThan(0)
    expect(cashCalls).toBe(1)
    expect(transactionCalls).toBe(1)

    failCash = false
    await user.click(screen.getAllByRole('button', { name: 'Tentar novamente' })[0]!)

    expect(await screen.findByText('Saídas')).toBeInTheDocument()
    expect(screen.getAllByText('Movimentações indisponíveis').length).toBeGreaterThan(0)
    expect(cashCalls).toBe(2)
    expect(transactionCalls).toBe(1)

    failTransactions = false
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findAllByText('Conta de luz')).toHaveLength(2)
    expect(transactionCalls).toBe(2)
  })

  it('permite tentar novamente quando a conta falha ao carregar', async () => {
    let fail = true
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/accounts/acc-1/cash-summary')) {
          return jsonResponse({
            from: '2026-10-01',
            to: '2026-10-31',
            currency: 'BRL',
            inflows: '0.00',
            outflows: '0.00',
            net: '0.00',
            coverage: 'COMPLETE',
          })
        }
        if (url.includes('/accounts/acc-1')) {
          return fail ? jsonResponse({}, 500) : jsonResponse(currentAccount)
        }
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText('Não foi possível carregar a conta')).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Conta da Casa' }),
    ).toBeInTheDocument()
  })

  it('permite tentar novamente o detalhe dos saldos reservados', async () => {
    currentAccount = { ...ACCOUNT, hasReservedBalance: true }
    let fail = true
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/accounts/acc-1/reserved-balances')) {
          return fail ? jsonResponse({}, 500) : jsonResponse({ items: [currentReserved] })
        }
        if (url.includes('/accounts/acc-1/cash-summary')) {
          return jsonResponse({
            from: '2026-10-01',
            to: '2026-10-31',
            currency: 'BRL',
            inflows: '0.00',
            outflows: '0.00',
            net: '0.00',
            coverage: 'COMPLETE',
          })
        }
        if (url.includes('/accounts/acc-1')) return jsonResponse(currentAccount)
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText('Saldos reservados indisponíveis')).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    expect(await screen.findByText('Cofrinho Vai Brasil')).toBeInTheDocument()
  })
})
