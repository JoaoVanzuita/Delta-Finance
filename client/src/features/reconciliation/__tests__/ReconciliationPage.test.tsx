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

  it('usa o tipo da sugestão como título e mostra cada lado uma vez', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderWithProviders(<ReconciliationPage />, { route: '/reconciliation' })

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Confirmar transferências' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Transferência entre contas' }),
    ).toBeInTheDocument()

    // Conta, data, valor e descrição aparecem uma única vez por lado.
    expect(screen.getAllByText('Saída')).toHaveLength(1)
    expect(screen.getAllByText('Entrada')).toHaveLength(1)
    expect(screen.getAllByText('Conta Casa')).toHaveLength(1)
    expect(screen.getAllByText('Poupança')).toHaveLength(1)
    expect(screen.getAllByText('Transferência enviada')).toHaveLength(1)
    expect(screen.getAllByText('Transferência recebida')).toHaveLength(1)
    expect(screen.getAllByText(/R\$\s*1\.500,00/)).toHaveLength(2)

    // O título não repete os nomes e valores que já estão logo abaixo.
    expect(screen.queryByText(/Saída de R\$\s*1\.500,00 na Conta Casa/)).not.toBeInTheDocument()
    expect(screen.getByText(/Diferença: R\$\s*0,00 · 1 dia/)).toBeInTheDocument()

    // O motivo financeiro fica sob demanda.
    const summary = screen.getByText('Por que sugerimos?')
    const disclosure = summary.closest('details') as HTMLDetailsElement
    expect(disclosure.open).toBe(false)
    await user.click(summary)
    expect(disclosure.open).toBe(true)
    expect(within(disclosure).getByText(/Valor dentro da tolerância/)).toBeInTheDocument()
    expect(within(disclosure).queryByText(/Score/)).not.toBeInTheDocument()
    expect(within(disclosure).queryByText(/Versão dos critérios/)).not.toBeInTheDocument()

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

    await screen.findByRole('heading', { name: 'Transferência entre contas' })
    await user.click(screen.getByRole('button', { name: 'Rejeitar' }))

    expect(
      await screen.findByRole('heading', { name: 'Nenhuma sugestão pendente' }),
    ).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/match-1/reject'))).toBe(true)
  })

  it('bloqueia confirmação e mostra uma única explicação quando falta uma perna', async () => {
    stubApi({
      match: {
        ...MATCH,
        credit: null,
        differenceAmount: null,
        differenceDays: null,
      },
    })
    renderWithProviders(<ReconciliationPage />, { route: '/reconciliation' })

    expect(await screen.findByText('Perna de entrada indisponível')).toBeInTheDocument()
    expect(screen.getByText('Entrada')).toBeInTheDocument()
    expect(screen.getAllByText(/não está mais disponível/)).toHaveLength(1)
    expect(screen.queryByText('Transação não disponível.')).not.toBeInTheDocument()
    expect(screen.getByText('Diferença indisponível')).toBeInTheDocument()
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

  it('mantém textos longos sem espaços legíveis e sem duplicação', async () => {
    const longAccount = 'C'.repeat(176)
    const longDescription = 'D'.repeat(390)
    const longReason = 'R'.repeat(420)
    stubApi({
      match: {
        ...MATCH,
        debit: {
          ...DEBIT_LEG,
          accountName: longAccount,
          description: longDescription,
        },
        reason: longReason,
      },
    })
    renderWithProviders(<ReconciliationPage />, { route: '/reconciliation' })

    expect(await screen.findByText(longDescription)).toBeInTheDocument()
    expect(screen.getByText(longAccount)).toBeInTheDocument()
    expect(screen.getAllByText(longDescription)).toHaveLength(1)
    expect(screen.getAllByText(longAccount)).toHaveLength(1)

    const summary = screen.getByText('Por que sugerimos?')
    await userEvent.setup().click(summary)
    expect(screen.getByText(longReason)).toBeInTheDocument()
  })

  it('abre o detalhe integral por GET /transactions/{id} e devolve o foco', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderWithProviders(<ReconciliationPage />, { route: '/reconciliation' })

    await screen.findByRole('heading', { name: 'Transferência entre contas' })
    const trigger = screen.getByRole('button', {
      name: /Abrir transação: Transferência enviada/,
    })
    await user.click(trigger)

    expect(
      await screen.findByRole('heading', { name: 'Detalhes da transação' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Aguardando confirmação')).toBeInTheDocument()
    const drawer = screen.getByRole('dialog')
    expect(within(drawer).getByText('Conta Casa')).toBeInTheDocument()
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes('/transactions/tx-debit')),
    ).toBe(true)

    const reason = within(drawer).getByText('Por que esta sugestão?')
    await user.click(reason)
    expect(within(drawer).getByText(/Valor dentro da tolerância/)).toBeInTheDocument()
    expect(within(drawer).getByText(/Diferença entre os lançamentos/)).toBeInTheDocument()
    expect(within(drawer).getByText(/1 dia entre os movimentos/)).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('heading', { name: 'Detalhes da transação' })).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('permite abrir a justificativa e confirmar pelo teclado', async () => {
    stubApi()
    const user = userEvent.setup()
    renderWithProviders(<ReconciliationPage />, { route: '/reconciliation' })

    await screen.findByRole('heading', { name: 'Transferência entre contas' })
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

    await screen.findByRole('heading', { name: 'Transferência entre contas' })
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
    await screen.findByRole('heading', { name: 'Transferência entre contas' })
    await expectNoA11yViolations()
  })
})
