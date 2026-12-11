import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TransactionsPage } from '@/features/transactions/pages/TransactionsPage'
import { CARD_UNDETAILED_CATEGORY_ID, CARD_UNDETAILED_CATEGORY_NAME } from '@/lib/labels'
import { todayIsoDate } from '@/lib/format'
import { renderWithProviders } from '@/test/render'

const MANUAL = {
  id: 'manual-1',
  accountId: 'acc-1',
  categoryId: 'cat-1',
  categoryName: 'Casa',
  source: 'MANUAL',
  type: 'DEBIT',
  status: 'POSTED',
  postedOn: '2026-10-20',
  amount: '-45.00',
  currency: 'BRL',
  description: 'Conta de luz',
  editedFields: [],
  reconciliationState: 'NONE',
  notes: null,
  adjustmentReason: null,
  relatedTransactionId: null,
  counterpartTransactionId: null,
  invoiceId: null,
}

const IMPORTED = {
  ...MANUAL,
  id: 'imported-1',
  source: 'IMPORTED',
  description: 'Compra importada',
  amount: '-30.00',
}

const OLD = {
  ...IMPORTED,
  id: 'old-1',
  description: 'Compra antiga',
  amount: '-12.00',
}

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location">{location.search}</output>
}

function BackButton() {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => navigate(-1)}>
      voltar
    </button>
  )
}

function renderTransactions(route = '/transactions') {
  return renderWithProviders(
    <>
      <TransactionsPage />
      <LocationProbe />
      <BackButton />
    </>,
    { route },
  )
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

const TODAY = todayIsoDate()
const CARD_BUY_1 = {
  ...IMPORTED,
  id: 'card-1',
  accountId: 'card-acc',
  description: 'Mercado',
  amount: '-100.00',
  postedOn: '2026-10-05',
  invoiceDueDate: '2026-10-15',
}
const CARD_BUY_2 = {
  ...CARD_BUY_1,
  id: 'card-2',
  description: 'Padaria',
  amount: '-20.50',
  postedOn: '2026-10-06',
  status: 'PENDING',
}
const SUMMARY = {
  scope: 'PERIOD',
  from: '2026-10-01',
  to: '2026-10-31',
  income: '1000.00',
  expenses: '165.50',
  result: '834.50',
  countedCount: 4,
  excluded: [],
  otherCurrencies: [],
  months: [],
  coverage: { status: 'FULL', indexedCount: 4, totalCount: 4 },
}

type Handler = (url: URL, init: RequestInit) => Response | undefined

function stubApi(handler: Handler = () => undefined) {
  const mock = vi.fn((url: string, init: RequestInit = {}) => {
    const parsed = new URL(url, 'http://localhost')
    const custom = handler(parsed, init)
    if (custom) return custom
    const path = parsed.pathname
    if (path.endsWith('/transactions/summary')) return jsonResponse(SUMMARY)
    if (path.includes('/category-history')) return jsonResponse({ items: [], hasMore: false })
    if (/\/transactions\/[^/]+$/.test(path) && init.method === 'DELETE') {
      return jsonResponse(null, 204)
    }
    if (/\/transactions\/[^/]+$/.test(path) && (!init.method || init.method === 'GET')) {
      const id = path.split('/transactions/')[1] ?? ''
      return jsonResponse(id === 'imported-1' ? IMPORTED : MANUAL)
    }
    if (path.endsWith('/transactions')) {
      const q = parsed.searchParams.get('q')
      if (q === 'indisponivel') {
        return jsonResponse(
          {
            type: 'about:blank',
            title: 'Serviço indisponível',
            status: 503,
            code: 'SEARCH_INDEX_UNAVAILABLE',
            detail: 'O índice de busca está indisponível. Tente novamente mais tarde.',
          },
          503,
        )
      }
      if (q === 'nada') return jsonResponse({ items: [], hasMore: false, total: 0 })
      return jsonResponse({
        items: [MANUAL, IMPORTED, CARD_BUY_1, CARD_BUY_2, { ...OLD, postedOn: TODAY }],
        hasMore: false,
        total: 5,
        coverage: null,
      })
    }
    if (path.endsWith('/accounts')) {
      return jsonResponse({
        items: [
          {
            id: 'acc-1',
            type: 'BANK',
            origin: 'MANUAL',
            alias: 'Conta Casa',
            currency: 'BRL',
            currentBalance: '500.00',
            status: 'ACTIVE',
          },
          {
            id: 'card-acc',
            type: 'CREDIT_CARD',
            origin: 'IMPORTED',
            alias: 'Nubank',
            currency: 'BRL',
            currentBalance: '0.00',
            status: 'ACTIVE',
          },
        ],
      })
    }
    if (path.endsWith('/categories')) {
      return jsonResponse({
        items: [
          { id: 'cat-1', name: 'Casa', kind: 'EXPENSE', active: true },
          { id: 'cat-outros', name: 'Outros', kind: 'INCOME', active: true },
          { id: 'cat-pix', name: 'Pix e transferências', kind: 'EXPENSE', active: true },
        ],
      })
    }
    if (path.endsWith('/tags')) return jsonResponse({ tags: [] })
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

describe('Extrato', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('agrupa por dia e mostra as entradas, saídas e o resultado', async () => {
    stubApi()
    renderTransactions('/transactions?month=2026-10')

    expect(await screen.findByText('Conta de luz')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Hoje' })).toBeVisible()
    expect(screen.getByRole('heading', { name: /^\w{3}, 20 out$/ })).toBeVisible()
    const totals = await screen.findByRole('region', { name: 'Totais do mês' })
    expect(within(totals).getByText('Entradas')).not.toHaveClass('sr-only')
    expect(within(totals).getByText('Saídas')).not.toHaveClass('sr-only')
    expect(within(totals).getByText('Resultado')).not.toHaveClass('sr-only')
  })

  it('agrupa as compras do cartão em uma linha de fatura expansível (Q3)', async () => {
    stubApi()
    const user = userEvent.setup()
    renderTransactions('/transactions?month=2026-10')

    const group = await screen.findByRole('button', {
      name: 'Fatura Nubank · vence 15/10 · 2 compras, expandir',
    })
    expect(screen.queryByText('Mercado')).not.toBeInTheDocument()
    expect(within(group).getByText(/120,50/)).toBeInTheDocument()

    await user.click(group)
    expect(screen.getByText('Mercado')).toBeVisible()
    expect(screen.getByText('Nubank · Pendente')).toBeVisible()
    expect(
      screen.getByRole('button', { name: /Fatura Nubank · vence 15\/10 · 2 compras, recolher/ }),
    ).toBeVisible()
  })

  it('busca é um ícone que expande e consulta o servidor', async () => {
    const request = stubApi()
    const user = userEvent.setup()
    renderTransactions('/transactions?month=2026-10')
    await screen.findByText('Conta de luz')

    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Buscar' }))
    await user.type(screen.getByRole('searchbox'), 'nada')
    expect(
      await screen.findByRole('heading', { name: 'Nenhum resultado para esta busca' }),
    ).toBeVisible()
    expect(request.mock.calls.some(([url]) => String(url).includes('q=nada'))).toBe(true)
    expect(screen.getByTestId('location')).toHaveTextContent('q=nada')
  })

  it('mostra indisponibilidade do índice em vez de lista vazia enganosa', async () => {
    stubApi()
    renderTransactions('/transactions?month=2026-10&q=indisponivel')

    expect(await screen.findByText('A busca está indisponível')).toBeVisible()
    expect(screen.queryByText('Nada neste mês')).not.toBeInTheDocument()
  })

  it('aplica filtros pela folha, mostra só chips ativos e preserva na URL', async () => {
    stubApi()
    const user = userEvent.setup()
    renderTransactions('/transactions?month=2026-10')
    await screen.findByText('Conta de luz')
    expect(screen.queryByText(/Remover filtro/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Filtros' }))
    const sheet = await screen.findByRole('dialog', { name: 'Filtros' })
    await user.selectOptions(within(sheet).getByLabelText('Conta'), 'acc-1')
    await user.click(within(sheet).getByRole('switch', { name: 'A confirmar' }))
    await user.click(within(sheet).getByRole('switch', { name: 'Não contam' }))
    await user.click(within(sheet).getByRole('button', { name: 'Aplicar' }))

    await waitFor(() => {
      const search = screen.getByTestId('location').textContent ?? ''
      expect(search).toContain('accountId=acc-1')
      expect(search).toContain('toConfirm=true')
      expect(search).toContain('excludedFromAnalysis=true')
    })
    expect(screen.getByText('Conta: Conta Casa')).toBeVisible()
    expect(screen.getByText('Não contam')).toBeVisible()
  })

  it('"Outras receitas" também lista o Pix recebido', async () => {
    const request = stubApi((url) => {
      if (url.pathname.endsWith('/transactions') && url.searchParams.get('categoryId')) {
        const id = url.searchParams.get('categoryId')
        return jsonResponse({
          items: [
            id === 'cat-pix'
              ? {
                  ...MANUAL,
                  id: 'pix-1',
                  description: 'Pix recebido',
                  amount: '50.00',
                  type: 'CREDIT',
                  categoryId: 'cat-pix',
                }
              : {
                  ...MANUAL,
                  id: 'out-1',
                  description: 'Estorno avulso',
                  amount: '10.00',
                  type: 'CREDIT',
                  categoryId: 'cat-outros',
                },
          ],
          hasMore: false,
          total: 1,
        })
      }
      return undefined
    })
    renderTransactions('/transactions?month=2026-10&categoryId=cat-outros&direction=IN')

    expect(await screen.findByText('Pix recebido')).toBeVisible()
    expect(screen.getByText('Estorno avulso')).toBeVisible()
    const listed = request.mock.calls
      .map(([url]) => new URL(String(url), 'http://localhost'))
      .filter((url) => url.pathname.endsWith('/transactions'))
    expect(listed.map((url) => url.searchParams.get('categoryId')).sort()).toEqual([
      'cat-outros',
      'cat-pix',
    ])
    expect(listed.every((url) => url.searchParams.get('type') === 'CREDIT')).toBe(true)
  })

  it('seleciona por toque longo, sem checkbox permanente, e envia exclusões ao preview', async () => {
    const request = stubApi((url) => {
      if (url.pathname.includes('/category-batches/preview')) {
        return jsonResponse({
          id: 'batch-1',
          mode: 'ALL_FILTER',
          status: 'PREVIEW',
          categoryId: 'cat-1',
          categoryName: 'Casa',
          candidateCount: 1,
          affectedCount: 1,
          protectedCount: 0,
          overrideCount: 0,
          appliedCount: 0,
          failedCount: 0,
          previewExpiresAt: '2026-11-24T23:59:59Z',
          sample: [],
        })
      }
      return undefined
    })
    const user = userEvent.setup()
    renderTransactions('/transactions?month=2024-02')
    await screen.findByText('Conta de luz')
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Selecionar/, hidden: true }))
    await user.click(
      await screen.findByRole('button', { name: /Selecionar todos os 5 resultados/ }),
    )
    await user.click(screen.getByRole('button', { name: /Compra importada/ }))
    await user.selectOptions(screen.getByLabelText('Categoria de destino'), 'cat-1')
    await user.click(screen.getByRole('button', { name: 'Aplicar categoria' }))

    await waitFor(() => {
      const preview = request.mock.calls.find(([url]) =>
        String(url).includes('/category-batches/preview'),
      )
      expect(preview).toBeTruthy()
      expect(JSON.parse(String(preview?.[1]?.body))).toMatchObject({
        excludedTransactionIds: ['imported-1'],
        from: '2024-02-01',
        to: '2024-02-29',
      })
    })
  })

  it('só oferece exclusão para lançamento manual e exige confirmação', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderTransactions('/transactions?month=2026-10')

    await user.click(await screen.findByText('Compra importada'))
    let sheet = await screen.findByRole('dialog', { name: 'Detalhes' })
    expect(
      within(sheet).queryByRole('button', { name: 'Excluir lançamento' }),
    ).not.toBeInTheDocument()
    await user.keyboard('{Escape}')

    await user.click(screen.getByText('Conta de luz'))
    sheet = await screen.findByRole('dialog', { name: 'Detalhes' })
    await user.click(within(sheet).getByRole('button', { name: 'Excluir lançamento' }))
    await user.click(within(sheet).getByRole('button', { name: 'Confirmar exclusão' }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/transactions/manual-1',
        expect.objectContaining({ method: 'DELETE' }),
      )
    })
  })

  it('abre o detalhe por transactionId fora da lista e limpa a origem ao fechar', async () => {
    stubApi()
    const user = userEvent.setup()
    renderTransactions('/transactions?month=2024-02&transactionId=manual-fora-da-lista')

    const dialog = await screen.findByRole('dialog', { name: 'Detalhes' })
    expect(screen.getByTestId('location')).toHaveTextContent('transactionId=manual-fora-da-lista')
    await user.click(within(dialog).getAllByRole('button', { name: 'Fechar' })[0] as HTMLElement)
    await waitFor(() =>
      expect(screen.getByTestId('location')).not.toHaveTextContent('transactionId'),
    )
  })

  it('consulta as mesmas datas na lista e nos totais e volta ao mês anterior pelo histórico', async () => {
    const request = stubApi()
    renderTransactions('/transactions?month=2024-02')
    const user = userEvent.setup()
    await waitFor(() =>
      expect(
        request.mock.calls.filter(
          ([url]) =>
            /transactions(?:\/summary)?\?/.test(String(url)) &&
            String(url).includes('to=2024-02-29'),
        ).length,
      ).toBeGreaterThanOrEqual(2),
    )
    await user.click(screen.getByRole('button', { name: 'Próximo mês' }))
    expect(screen.getByTestId('location')).toHaveTextContent('month=2024-03')
    await user.click(screen.getByRole('button', { name: 'voltar' }))
    expect(screen.getByTestId('location')).toHaveTextContent('month=2024-02')
  })

  it('explica a fatura sem compras individuais', async () => {
    stubApi((url) =>
      url.pathname.endsWith('/transactions')
        ? jsonResponse({ items: [], hasMore: false, total: 0 })
        : undefined,
    )
    renderTransactions(`/transactions?month=2026-10&categoryId=${CARD_UNDETAILED_CATEGORY_ID}`)

    expect(
      await screen.findByRole('heading', { name: 'Fatura sem compras individuais' }),
    ).toBeVisible()
    expect(screen.getByText(`Categoria: ${CARD_UNDETAILED_CATEGORY_NAME}`)).toBeVisible()
  })

  it('descarta busca pendente ao voltar para outra entrada com o mesmo termo', async () => {
    const request = stubApi()
    renderTransactions('/transactions?month=2026-11&q=parcial')
    const user = userEvent.setup()
    await screen.findByText('Conta de luz')
    await user.click(screen.getByRole('button', { name: 'Próximo mês' }))
    await user.type(screen.getByRole('searchbox'), 'x')
    await user.click(screen.getByRole('button', { name: 'voltar' }))
    expect(screen.getByRole('searchbox')).toHaveValue('parcial')
    expect(screen.getByTestId('location')).toHaveTextContent('month=2026-11')
    await new Promise((resolve) => window.setTimeout(resolve, 350))
    expect(request.mock.calls.some(([url]) => String(url).includes('q=parcialx'))).toBe(false)
  })
})

describe('retorno para a origem do lançamento', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  const back = '&returnTo=%2Finvestments%3Ftab%3Dincome'

  function stubMissing() {
    stubApi((url) =>
      url.pathname.includes('/transactions/ausente')
        ? jsonResponse({ code: 'NOT_FOUND' }, 404)
        : undefined,
    )
  }

  it('volta para Investimentos pelo detalhe e depois de fechá-lo', async () => {
    stubApi()
    const user = userEvent.setup()
    renderTransactions(`/transactions?transactionId=manual-fora-da-lista${back}`)

    const dialog = await screen.findByRole('dialog', { name: 'Detalhes' })
    expect(within(dialog).getByRole('link', { name: 'Voltar para Investimentos' })).toHaveAttribute(
      'href',
      '/investments?tab=income',
    )
    await user.click(within(dialog).getAllByRole('button', { name: 'Fechar' })[0] as HTMLElement)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('link', { name: 'Voltar para Investimentos' })).toHaveAttribute(
      'href',
      '/investments?tab=income',
    )
  })

  it.each([
    [back, 'Voltar para Investimentos', '/investments?tab=income'],
    ['&returnTo=%2Fbudgets%2F2026-11', 'Voltar à composição', '/budgets/2026-11'],
    ['&returnTo=https%3A%2F%2Fexample.test', 'Voltar para o Extrato', '/transactions'],
    ['&returnTo=%2F%2Fexample.test', 'Voltar para o Extrato', '/transactions'],
    ['&returnTo=%2Foutra', 'Voltar para o Extrato', '/transactions'],
  ])('com %s oferece %s', async (query, label, href) => {
    stubMissing()
    renderTransactions(`/transactions?transactionId=ausente${query}`)

    expect(await screen.findByRole('link', { name: label })).toHaveAttribute('href', href)
  })
})
