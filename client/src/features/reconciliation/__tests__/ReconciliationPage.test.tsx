import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ReconciliationPage } from '@/features/reconciliation/pages/ReconciliationPage'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

const DEBIT_LEG = {
  id: 'tx-debit',
  description: 'Transferência enviada',
  accountId: 'acc-1',
  accountName: 'Conta Casa',
  postedOn: '2026-10-20',
  amount: '-1500.00',
  currency: 'BRL',
  status: 'POSTED',
}

const CREDIT_LEG = {
  id: 'tx-credit',
  description: 'Transferência recebida',
  accountId: 'acc-2',
  accountName: 'Poupança',
  postedOn: '2026-10-21',
  amount: '1500.00',
  currency: 'BRL',
  status: 'POSTED',
}

interface MatchFixture {
  readonly id: string
  readonly kind: string
  readonly debitTransactionId: string
  readonly creditTransactionId: string
  readonly debit: typeof DEBIT_LEG | null
  readonly credit: typeof CREDIT_LEG | null
  readonly differenceAmount: string | null
  readonly differenceDays: number | null
  readonly score: number
  readonly status: string
  readonly criteriaVersion: string
  readonly reason: string
}

const MATCH: MatchFixture = {
  id: 'match-1',
  kind: 'TRANSFER',
  debitTransactionId: 'tx-debit',
  creditTransactionId: 'tx-credit',
  debit: DEBIT_LEG,
  credit: CREDIT_LEG,
  differenceAmount: '0.00',
  differenceDays: 1,
  score: 96,
  status: 'PENDING',
  criteriaVersion: 'v2',
  reason: 'Valor dentro da tolerância; contas distintas.',
}

const DEBIT_DETAIL = {
  id: 'tx-debit',
  accountId: 'acc-1',
  source: 'MANUAL',
  type: 'DEBIT',
  status: 'POSTED',
  postedOn: '2026-10-20',
  amount: '-1500.00',
  currency: 'BRL',
  description: 'Transferência enviada',
  reconciliationState: 'PENDING_MATCH',
}

const CREDIT_DETAIL = {
  ...DEBIT_DETAIL,
  id: 'tx-credit',
  accountId: 'acc-2',
  type: 'CREDIT',
  amount: '1500.00',
  description: 'Transferência recebida',
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function problemResponse(status: number, code: string, detail: string): Response {
  return jsonResponse({ type: 'about:blank', title: 'Erro', status, code, detail }, status)
}

interface StubOptions {
  readonly match?: MatchFixture
  readonly matchesStatus?: number
  readonly detailStatus?: number
}

function stubApi(options: StubOptions = {}) {
  let decided = false
  const match = options.match ?? MATCH
  const mock = vi.fn((url: string, init: RequestInit = {}) => {
    const path = String(url)
    if (path.includes('/internal-matches/match-1/confirm') && init.method === 'POST') {
      decided = true
      return jsonResponse({ ...match, status: 'CONFIRMED' })
    }
    if (path.includes('/internal-matches/match-1/reject') && init.method === 'POST') {
      decided = true
      return jsonResponse({ ...match, status: 'REJECTED' })
    }
    if (path.includes('/internal-matches')) {
      if (options.matchesStatus) {
        return problemResponse(options.matchesStatus, 'INTERNAL_ERROR', 'Falha na fila.')
      }
      return jsonResponse({ items: decided ? [] : [match], hasMore: false })
    }
    if (path.includes('/transactions/tx-debit')) {
      if (options.detailStatus) {
        return problemResponse(options.detailStatus, 'INTERNAL_ERROR', 'Falha no detalhe.')
      }
      return jsonResponse(DEBIT_DETAIL)
    }
    if (path.includes('/transactions/tx-credit')) {
      if (options.detailStatus) {
        return problemResponse(options.detailStatus, 'INTERNAL_ERROR', 'Falha no detalhe.')
      }
      return jsonResponse(CREDIT_DETAIL)
    }
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

describe('reconciliação', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('mostra a frase financeira, diferença de dias e confirma explicitamente', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderWithProviders(<ReconciliationPage />, { route: '/reconciliation' })

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Reconciliação' }),
    ).toBeInTheDocument()
    expect(await screen.findByText(/Saída de R\$\s*1\.500,00 na Conta Casa/)).toBeInTheDocument()
    expect(screen.getByText(/entrada de R\$\s*1\.500,00 na Poupança/)).toBeInTheDocument()
    expect(screen.getByText(/Diferença: R\$\s*0,00 · 1 dia/)).toBeInTheDocument()
    expect(screen.getByText(/Motivo:/)).toBeInTheDocument()

    const summary = screen.getByText('Por que sugerimos?')
    const disclosure = summary.closest('details') as HTMLDetailsElement
    expect(disclosure.open).toBe(false)
    const score = within(disclosure).getByText('96 de 100')
    expect(score.closest('details')).toBe(disclosure)
    expect(within(disclosure).getByText('v2')).toBeInTheDocument()

    await user.click(summary)
    expect(disclosure.open).toBe(true)
    expect(within(disclosure).getByText(/Tolerância e janela/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Confirmar correspondência' }))
    expect(
      await screen.findByRole('heading', { name: 'Nenhuma sugestão pendente' }),
    ).toBeInTheDocument()
    expect(await screen.findByText(/Correspondência confirmada/)).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/match-1/confirm'))).toBe(
      true,
    )
    // A fila usa as pernas da própria sugestão, nunca a lista das 100 transações recentes.
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/transactions?'))).toBe(false)
  })

  it('rejeita explicitamente e retira a sugestão da fila', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderWithProviders(<ReconciliationPage />, { route: '/reconciliation' })

    await screen.findByText(/Saída de R\$/)
    await user.click(screen.getByRole('button', { name: 'Rejeitar' }))

    expect(
      await screen.findByRole('heading', { name: 'Nenhuma sugestão pendente' }),
    ).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/match-1/reject'))).toBe(true)
  })

  it('bloqueia confirmação quando uma perna não está disponível', async () => {
    stubApi({
      match: {
        ...MATCH,
        credit: null,
        differenceAmount: null,
        differenceDays: null,
      },
    })
    renderWithProviders(<ReconciliationPage />, { route: '/reconciliation' })

    expect(await screen.findByText(/entrada indisponível/)).toBeInTheDocument()
    expect(screen.getByText('Perna indisponível')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirmar correspondência' })).toBeDisabled()
    expect(
      screen.queryByRole('button', { name: /Abrir transação: Transferência recebida/ }),
    ).not.toBeInTheDocument()
  })

  it('bloqueia confirmação quando as moedas são diferentes', async () => {
    stubApi({
      match: {
        ...MATCH,
        credit: { ...CREDIT_LEG, currency: 'USD' },
        differenceAmount: null,
      },
    })
    renderWithProviders(<ReconciliationPage />, { route: '/reconciliation' })

    expect(await screen.findByText('Moedas diferentes')).toBeInTheDocument()
    expect(screen.getByText(/diferença não calculada/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirmar correspondência' })).toBeDisabled()
  })

  it('abre o detalhe da perna por GET /transactions/{id}', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderWithProviders(<ReconciliationPage />, { route: '/reconciliation' })

    await screen.findByText(/Saída de R\$/)
    await user.click(screen.getByRole('button', { name: /Abrir transação: Transferência enviada/ }))

    expect(
      await screen.findByRole('heading', { name: 'Detalhes da transação' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Aguardando confirmação')).toBeInTheDocument()
    expect(screen.getByText('Conta Casa')).toBeInTheDocument()
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes('/transactions/tx-debit')),
    ).toBe(true)

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('heading', { name: 'Detalhes da transação' })).not.toBeInTheDocument()
  })

  it('permite abrir a justificativa e confirmar pelo teclado', async () => {
    stubApi()
    const user = userEvent.setup()
    renderWithProviders(<ReconciliationPage />, { route: '/reconciliation' })

    await screen.findByText(/Saída de R\$/)
    const summary = screen.getByText('Por que sugerimos?')
    summary.focus()
    expect(summary).toHaveFocus()
    await user.click(summary)
    expect((summary.closest('details') as HTMLDetailsElement).open).toBe(true)

    const confirm = screen.getByRole('button', { name: 'Confirmar correspondência' })
    confirm.focus()
    expect(confirm).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(
      await screen.findByRole('heading', { name: 'Nenhuma sugestão pendente' }),
    ).toBeInTheDocument()
  })

  it('mostra erro acionável quando a fila não carrega', async () => {
    stubApi({ matchesStatus: 500 })
    renderWithProviders(<ReconciliationPage />, { route: '/reconciliation' })

    expect(await screen.findByText('Não foi possível carregar as sugestões')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
  })

  it('mostra erro acionável no drawer quando o detalhe falha', async () => {
    const fetchMock = stubApi({ detailStatus: 500 })
    const user = userEvent.setup()
    renderWithProviders(<ReconciliationPage />, { route: '/reconciliation' })

    await screen.findByText(/Saída de R\$/)
    await user.click(screen.getByRole('button', { name: /Abrir transação: Transferência enviada/ }))

    expect(await screen.findByText('Não foi possível carregar a transação')).toBeInTheDocument()
    const retry = screen.getByRole('button', { name: 'Tentar novamente' })
    const detailCalls = () =>
      fetchMock.mock.calls.filter(([url]) => String(url).includes('/transactions/tx-debit')).length
    const before = detailCalls()
    await user.click(retry)
    await waitFor(() => expect(detailCalls()).toBeGreaterThan(before))
  })

  it('não tem violações WCAG 2.1 A/AA', async () => {
    stubApi()
    renderWithProviders(<ReconciliationPage />, { route: '/reconciliation' })
    await screen.findByText(/Saída de R\$/)
    await expectNoA11yViolations()
  })
})
