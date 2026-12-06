import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TransactionsPage } from '@/features/transactions/pages/TransactionsPage'
import { CARD_UNDETAILED_CATEGORY_ID, CARD_UNDETAILED_CATEGORY_NAME } from '@/lib/labels'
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

function stubApi(deleteResponse: () => Response = () => jsonResponse(null, 204)) {
  const mock = vi.fn((url: string, init: RequestInit) => {
    if (url.includes('/transactions/manual-1') && init.method === 'DELETE') {
      return deleteResponse()
    }
    if (url.includes('/transactions/summary')) {
      return jsonResponse({}, 404)
    }
    if (url.includes('/category-history')) {
      return jsonResponse({ items: [], hasMore: false })
    }
    if (/\/transactions\/[^/?]+$/.test(url) && (!init.method || init.method === 'GET')) {
      const id = url.split('/transactions/')[1]?.split('?')[0] ?? ''
      return jsonResponse(id === 'imported-1' ? IMPORTED : MANUAL)
    }
    if (url.includes('/transactions')) {
      const params = new URL(url, 'http://localhost').searchParams
      const q = params.get('q')
      if (q === 'antiga') {
        return jsonResponse({
          items: [OLD],
          hasMore: false,
          total: 1,
          coverage: { status: 'FULL', indexedCount: 2, totalCount: 2 },
        })
      }
      if (q === 'parcial') {
        return jsonResponse({
          items: [MANUAL],
          hasMore: false,
          total: 1,
          coverage: { status: 'PARTIAL', indexedCount: 1, totalCount: 3 },
        })
      }
      if (q === 'nada') {
        return jsonResponse({
          items: [],
          hasMore: false,
          total: 0,
          coverage: { status: 'FULL', indexedCount: 2, totalCount: 2 },
        })
      }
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
      if (q) {
        return jsonResponse({
          items: [MANUAL],
          hasMore: false,
          total: 1,
          coverage: { status: 'FULL', indexedCount: 2, totalCount: 2 },
        })
      }
      return jsonResponse({
        items: [MANUAL, IMPORTED],
        hasMore: false,
        total: null,
        coverage: null,
      })
    }
    if (url.includes('/accounts')) {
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
        ],
      })
    }
    if (url.includes('/categories')) {
      return jsonResponse({
        items: [{ id: 'cat-1', name: 'Casa', kind: 'EXPENSE', status: 'ACTIVE' }],
      })
    }
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

describe('exclusão de lançamento manual', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('só oferece exclusão para lançamento manual e exige confirmação', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderTransactions()

    await screen.findByText('Conta de luz')
    await screen.findByText('Compra importada')

    await user.click(screen.getByText('Compra importada'))
    let drawer = await screen.findByRole('dialog', { name: 'Detalhes da transação' })
    expect(
      within(drawer).queryByRole('button', { name: 'Excluir lançamento' }),
    ).not.toBeInTheDocument()
    await user.keyboard('{Escape}')

    await user.click(screen.getByText('Conta de luz'))
    drawer = await screen.findByRole('dialog', { name: 'Detalhes da transação' })
    await user.click(within(drawer).getByRole('button', { name: 'Excluir lançamento' }))
    expect(
      within(drawer).getByText(/Transferências manuais removem as duas pernas/),
    ).toBeInTheDocument()

    await user.click(within(drawer).getByRole('button', { name: 'Confirmar exclusão' }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/transactions/manual-1',
        expect.objectContaining({ method: 'DELETE' }),
      )
    })
    expect(await screen.findByText('Lançamento excluído.')).toBeInTheDocument()
  })

  it('mostra o erro do servidor ao recusar a exclusão', async () => {
    stubApi(() =>
      jsonResponse(
        {
          type: 'about:blank',
          title: 'Conflito',
          status: 409,
          code: 'TRANSACTION_HAS_RELATED_ENTRIES',
          detail: 'Exclua primeiro os reembolsos/chargebacks vinculados a esta transação.',
        },
        409,
      ),
    )
    const user = userEvent.setup()
    renderTransactions()

    await user.click(await screen.findByText('Conta de luz'))
    const drawer = await screen.findByRole('dialog', { name: 'Detalhes da transação' })
    await user.click(within(drawer).getByRole('button', { name: 'Excluir lançamento' }))
    await user.click(within(drawer).getByRole('button', { name: 'Confirmar exclusão' }))

    expect(
      await screen.findByText(
        'Exclua primeiro os reembolsos/chargebacks vinculados a esta transação.',
      ),
    ).toBeInTheDocument()
  })

  it('busca em todo o histórico do servidor, não apenas nos carregados', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderTransactions('/transactions?range=all')

    await screen.findByText('Conta de luz')
    await user.type(screen.getByRole('searchbox'), 'antiga')

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url]) => String(url).includes('/transactions') && String(url).includes('q=antiga'),
        ),
      ).toBe(true)
    })
    expect(await screen.findByText('Compra antiga')).toBeInTheDocument()
    expect(screen.queryByText('Compra importada')).not.toBeInTheDocument()
    expect(screen.getByText(/busca em todo o histórico/)).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByTestId('location').textContent ?? '').toContain('q=antiga')
    })
    expect(screen.queryByText(/Busca local/)).not.toBeInTheDocument()
  })

  it('sinaliza busca parcial e estado vazio por termo', async () => {
    stubApi()
    const user = userEvent.setup()
    renderTransactions()

    await screen.findByText('Conta de luz')
    await user.type(screen.getByRole('searchbox'), 'parcial')
    expect(await screen.findByText(/busca parcial \(1 de 3\)/)).toBeInTheDocument()
    expect(screen.queryByText(/Busque em todo o histórico/i)).not.toBeInTheDocument()

    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'nada')
    expect(await screen.findByText('Nenhum resultado para esta busca')).toBeInTheDocument()
    expect(screen.getAllByText(/Busca completa no período/).length).toBeGreaterThan(0)
  })

  it('não promete cobertura total quando a busca é parcial', async () => {
    stubApi()
    const user = userEvent.setup()
    renderTransactions()

    await screen.findByText('Conta de luz')
    await user.type(screen.getByRole('searchbox'), 'parcial')

    expect(await screen.findByRole('searchbox', { name: 'Buscar neste mês' })).toBeInTheDocument()
    expect(
      screen.queryByRole('searchbox', { name: 'Buscar em todas as transações' }),
    ).not.toBeInTheDocument()
  })

  it('não promete cobertura total antes de a cobertura ser conhecida', async () => {
    stubApi()
    renderTransactions()

    expect(await screen.findByRole('searchbox', { name: 'Buscar neste mês' })).toBeInTheDocument()
    expect(
      screen.queryByRole('searchbox', { name: 'Buscar em todas as transações' }),
    ).not.toBeInTheDocument()
  })

  it('usa a moeda do filtro nos chips de valor', async () => {
    stubApi()
    renderTransactions('/transactions?currency=USD&minAmount=10')

    await screen.findByText('Conta de luz')
    const chip = screen.getByText(/Mínimo:/)
    expect(chip).toHaveTextContent(/US\$|USD|10,00/)
    expect(chip).not.toHaveTextContent('R$')
  })

  it('mostra indisponibilidade do índice em vez de lista vazia enganosa', async () => {
    stubApi()
    const user = userEvent.setup()
    renderTransactions()

    await screen.findByText('Conta de luz')
    await user.type(screen.getByRole('searchbox'), 'indisponivel')

    expect(await screen.findByText('A busca está indisponível')).toBeInTheDocument()
    expect(screen.getByText(/índice de busca está indisponível/)).toBeInTheDocument()
    expect(screen.queryByText('Nenhum resultado para esta busca')).not.toBeInTheDocument()
  })

  it('ignora resposta obsoleta de um termo anterior', async () => {
    const pending = new Map<string, (response: Response) => void>()
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/transactions/summary')) {
          return jsonResponse({}, 404)
        }
        if (url.includes('/transactions')) {
          const q = new URL(url, 'http://localhost').searchParams.get('q')
          if (q === 'a' || q === 'ab') {
            return new Promise<Response>((resolve) => pending.set(q, resolve))
          }
          return Promise.resolve(
            jsonResponse({ items: [MANUAL], hasMore: false, total: 1, coverage: null }),
          )
        }
        if (url.includes('/accounts')) {
          return Promise.resolve(
            jsonResponse({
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
              ],
            }),
          )
        }
        if (url.includes('/categories')) {
          return Promise.resolve(
            jsonResponse({
              items: [{ id: 'cat-1', name: 'Casa', kind: 'EXPENSE', status: 'ACTIVE' }],
            }),
          )
        }
        return Promise.resolve(jsonResponse({}, 404))
      }),
    )
    const user = userEvent.setup()
    renderTransactions()

    await screen.findByText('Conta de luz')
    const input = screen.getByRole('searchbox')
    await user.type(input, 'a')
    await waitFor(() => expect(pending.has('a')).toBe(true))
    await user.type(input, 'b')
    await waitFor(() => expect(pending.has('ab')).toBe(true))

    pending.get('ab')?.(jsonResponse({ items: [OLD], hasMore: false, total: 1, coverage: null }))
    expect(await screen.findByText('Compra antiga')).toBeInTheDocument()

    pending.get('a')?.(
      jsonResponse({ items: [IMPORTED], hasMore: false, total: 1, coverage: null }),
    )
    await waitFor(() => {
      expect(screen.getByTestId('location').textContent ?? '').toContain('q=ab')
    })
    expect(screen.getByText('Compra antiga')).toBeInTheDocument()
    expect(screen.queryByText('Compra importada')).not.toBeInTheDocument()
  })

  it('mantém filtros comuns visíveis fora do drawer', async () => {
    stubApi()
    const user = userEvent.setup()
    renderTransactions()

    await screen.findByText('Conta de luz')
    expect(screen.getByLabelText('Conta')).toBeInTheDocument()
    expect(screen.getByLabelText('Categoria')).toBeInTheDocument()
    expect(screen.getByLabelText('Tipo')).toBeInTheDocument()
    expect(screen.queryByLabelText('De')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Até')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Conta'), 'acc-1')
    await user.selectOptions(screen.getByLabelText('Tipo'), 'DEBIT')
    await waitFor(() => {
      const location = screen.getByTestId('location').textContent ?? ''
      expect(location).toContain('accountId=acc-1')
      expect(location).toContain('type=DEBIT')
    })
    expect(screen.getByText(/Conta:/)).toBeInTheDocument()
  })

  it('restaura a janela de paginação a partir da URL', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/transactions/summary')) {
        return jsonResponse({}, 404)
      }
      if (url.includes('/transactions')) {
        const params = new URL(url, 'http://localhost').searchParams
        if (params.get('cursor') === 'page-2') {
          return Promise.resolve(
            jsonResponse({ items: [OLD], hasMore: false, total: 3, coverage: null }),
          )
        }
        return Promise.resolve(
          jsonResponse({
            items: [MANUAL],
            hasMore: true,
            nextCursor: 'page-2',
            total: 3,
            coverage: null,
          }),
        )
      }
      if (url.includes('/accounts')) {
        return Promise.resolve(jsonResponse({ items: [] }))
      }
      if (url.includes('/categories')) {
        return Promise.resolve(jsonResponse({ items: [] }))
      }
      return Promise.resolve(jsonResponse({}, 404))
    })
    vi.stubGlobal('fetch', fetchMock)
    renderTransactions('/transactions?page=2')

    expect(await screen.findByText('Compra antiga')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByTestId('location').textContent ?? '').toContain('page=2')
    })
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('cursor=page-2'))).toBe(true)
  })

  it('reflete selecionar todos e envia exclusões explícitas ao preview', async () => {
    const fetchMock = vi.fn((url: string, _init?: RequestInit) => {
      if (url.includes('/transactions/category-batches/preview')) {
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
      if (url.includes('/transactions/summary')) {
        return jsonResponse({}, 404)
      }
      if (url.includes('/transactions')) {
        return jsonResponse({
          items: [MANUAL, IMPORTED],
          hasMore: false,
          total: 2,
          coverage: null,
        })
      }
      if (url.includes('/accounts')) {
        return jsonResponse({ items: [] })
      }
      if (url.includes('/categories')) {
        return jsonResponse({
          items: [{ id: 'cat-1', name: 'Casa', kind: 'EXPENSE', active: true }],
        })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    const user = userEvent.setup()
    renderTransactions('/transactions?month=2024-02')

    await screen.findByText('Conta de luz')
    await user.click(screen.getByRole('button', { name: 'Selecionar todos os 2 resultados' }))
    expect(screen.getByRole('checkbox', { name: 'Selecionar Conta de luz' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Selecionar Compra importada' })).toBeChecked()

    await user.click(screen.getByRole('checkbox', { name: 'Selecionar Compra importada' }))
    expect(screen.getByRole('checkbox', { name: 'Selecionar Compra importada' })).not.toBeChecked()
    await user.selectOptions(screen.getByLabelText('Categoria de destino'), 'cat-1')
    await user.click(screen.getByRole('button', { name: 'Revisar e aplicar' }))

    await waitFor(() => {
      const preview = fetchMock.mock.calls.find(([url]) =>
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

  it('restaura página profunda buscando todas as páginas intermediárias', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/transactions/summary')) {
        return jsonResponse({}, 404)
      }
      if (url.includes('/transactions')) {
        const cursor = new URL(url, 'http://localhost').searchParams.get('cursor')
        if (cursor === 'page-3') {
          return Promise.resolve(
            jsonResponse({
              items: [{ ...OLD, id: 'page-3', description: 'Compra página 3' }],
              hasMore: false,
              total: 3,
              coverage: null,
            }),
          )
        }
        if (cursor === 'page-2') {
          return Promise.resolve(
            jsonResponse({
              items: [{ ...OLD, id: 'page-2', description: 'Compra página 2' }],
              hasMore: true,
              nextCursor: 'page-3',
              total: 3,
              coverage: null,
            }),
          )
        }
        return Promise.resolve(
          jsonResponse({
            items: [MANUAL],
            hasMore: true,
            nextCursor: 'page-2',
            total: 3,
            coverage: null,
          }),
        )
      }
      if (url.includes('/accounts') || url.includes('/categories')) {
        return Promise.resolve(jsonResponse({ items: [] }))
      }
      return Promise.resolve(jsonResponse({}, 404))
    })
    vi.stubGlobal('fetch', fetchMock)
    renderTransactions('/transactions?page=3')

    expect(await screen.findByText('Compra página 3')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('cursor=page-3'))).toBe(true)
  })

  it('voltar restaura a janela de paginação anterior', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/transactions/summary')) {
          return jsonResponse({}, 404)
        }
        if (url.includes('/transactions')) {
          const cursor = new URL(url, 'http://localhost').searchParams.get('cursor')
          if (cursor === 'page-2') {
            return Promise.resolve(
              jsonResponse({
                items: [{ ...OLD, id: 'page-2', description: 'Compra página 2' }],
                hasMore: false,
                total: 2,
                coverage: null,
              }),
            )
          }
          return Promise.resolve(
            jsonResponse({
              items: [MANUAL],
              hasMore: true,
              nextCursor: 'page-2',
              total: 2,
              coverage: null,
            }),
          )
        }
        if (url.includes('/accounts') || url.includes('/categories')) {
          return Promise.resolve(jsonResponse({ items: [] }))
        }
        return Promise.resolve(jsonResponse({}, 404))
      }),
    )
    const user = userEvent.setup()
    renderTransactions('/transactions')

    await screen.findByText('Conta de luz')
    await user.click(screen.getByRole('button', { name: 'Carregar mais' }))
    await screen.findByText('Compra página 2')
    await waitFor(() => {
      expect(screen.getByTestId('location').textContent).toContain('page=2')
    })

    await user.click(screen.getByRole('button', { name: 'voltar' }))
    await waitFor(() => {
      expect(screen.getByTestId('location').textContent).not.toContain('page=2')
    })
  })

  it('aplica filtros avançados e preserva na URL', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderTransactions()

    await screen.findByText('Conta de luz')
    await user.click(screen.getByRole('button', { name: /Mais filtros/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Filtros de transações' })
    await user.selectOptions(within(dialog).getByLabelText('Estado'), 'PENDING')
    await user.selectOptions(within(dialog).getByLabelText('Tipo'), 'DEBIT')
    await user.click(within(dialog).getByRole('button', { name: 'Aplicar filtros' }))

    await waitFor(() => {
      const location = screen.getByTestId('location').textContent ?? ''
      expect(location).toContain('status=PENDING')
      expect(location).toContain('type=DEBIT')
    })
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url]) =>
            String(url).includes('/transactions') &&
            String(url).includes('status=PENDING') &&
            String(url).includes('type=DEBIT'),
        ),
      ).toBe(true)
    })
    expect(screen.getByText('Estado: Pendente')).toBeInTheDocument()
  })

  it('abre o detalhe por transactionId fora da lista e limpa a origem ao fechar', async () => {
    stubApi()
    const user = userEvent.setup()
    renderTransactions('/transactions?month=2024-02&transactionId=manual-fora-da-lista')

    const dialog = await screen.findByRole('dialog', { name: 'Detalhes da transação' })
    expect(dialog).toBeVisible()
    expect(screen.getByTestId('location')).toHaveTextContent('transactionId=manual-fora-da-lista')
    await user.click(within(dialog).getAllByRole('button', { name: 'Fechar' })[0] as HTMLElement)
    await waitFor(() =>
      expect(screen.getByTestId('location')).not.toHaveTextContent('transactionId'),
    )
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

  it('volta para Investimentos pelo detalhe e depois de fechá-lo', async () => {
    stubApi()
    const user = userEvent.setup()
    renderTransactions(`/transactions?transactionId=manual-fora-da-lista${back}`)

    const dialog = await screen.findByRole('dialog', { name: 'Detalhes da transação' })
    expect(within(dialog).getByRole('link', { name: 'Voltar para Investimentos' })).toHaveAttribute(
      'href',
      '/investments?tab=income',
    )
    expect(screen.queryByText('Voltar à composição')).not.toBeInTheDocument()

    await user.click(within(dialog).getAllByRole('button', { name: 'Fechar' })[0] as HTMLElement)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('link', { name: 'Voltar para Investimentos' })).toHaveAttribute(
      'href',
      '/investments?tab=income',
    )
  })

  function stubMissing() {
    const mock = stubApi()
    const fallback = mock.getMockImplementation()!
    mock.mockImplementation((url: string, init: RequestInit) =>
      url.includes('/transactions/ausente')
        ? jsonResponse({ code: 'NOT_FOUND' }, 404)
        : fallback(url, init),
    )
  }

  it.each([
    [back, 'Voltar para Investimentos', '/investments?tab=income'],
    ['&returnTo=%2Finvestments', 'Voltar para Investimentos', '/investments'],
    ['&returnTo=%2Fbudgets%2F2026-11', 'Voltar à composição', '/budgets/2026-11'],
    ['&returnTo=https%3A%2F%2Fexample.test', 'Voltar para transações', '/transactions'],
    ['&returnTo=%2F%2Fexample.test', 'Voltar para transações', '/transactions'],
    ['&returnTo=%2Finvestments-x', 'Voltar para transações', '/transactions'],
    ['&returnTo=%2Foutra', 'Voltar para transações', '/transactions'],
  ])('com %s oferece %s', async (query, label, href) => {
    stubMissing()
    renderTransactions(`/transactions?transactionId=ausente${query}`)

    expect(await screen.findByRole('link', { name: label })).toHaveAttribute('href', href)
  })
})

it('consulta as mesmas datas na lista e no resumo e volta ao mês anterior pelo histórico', async () => {
  const request = stubApi()
  renderTransactions('/transactions?month=2024-02&q=parcial&page=2')
  const user = userEvent.setup()
  await waitFor(() =>
    expect(
      request.mock.calls.filter(
        ([url]) => /transactions(?:\/summary)?\?/.test(url) && url.includes('to=2024-02-29'),
      ).length,
    ).toBeGreaterThanOrEqual(2),
  )
  await user.click(screen.getByRole('button', { name: 'Próximo mês' }))
  expect(screen.getByTestId('location')).toHaveTextContent('month=2024-03')
  expect(screen.getByTestId('location')).not.toHaveTextContent('page=')
  await user.click(screen.getByRole('button', { name: 'voltar' }))
  expect(screen.getByTestId('location')).toHaveTextContent('month=2024-02')
})

it('explica a fatura sem compras individuais e mostra o total do grupo público', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (url.includes('/transactions/summary')) {
        return jsonResponse({
          currency: 'BRL',
          income: '0.00',
          expenses: '300.00',
          result: '-300.00',
          countedCount: 1,
          excluded: [],
          otherCurrencies: [],
          coverage: { status: 'FULL' },
          months: [],
        })
      }
      if (url.includes('/transactions')) {
        return jsonResponse({
          items: [],
          hasMore: false,
          total: 0,
          coverage: { status: 'FULL', indexedCount: 0, totalCount: 0 },
        })
      }
      if (url.includes('/accounts')) return jsonResponse({ items: [] })
      if (url.includes('/categories')) return jsonResponse({ items: [] })
      return jsonResponse({}, 404)
    }),
  )

  renderTransactions(`/transactions?month=2026-10&categoryId=${CARD_UNDETAILED_CATEGORY_ID}`)

  expect(
    await screen.findByRole('heading', { name: 'Fatura sem compras individuais' }),
  ).toBeVisible()
  expect(screen.getByText(/O total da fatura do banco aparece na barra de totais/)).toBeVisible()
  expect(screen.getByText(`Categoria: ${CARD_UNDETAILED_CATEGORY_NAME}`)).toBeVisible()
  expect((await screen.findAllByText(/R\$\s*300,00/)).length).toBeGreaterThan(0)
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
  expect(request.mock.calls.some(([url]) => url.includes('q=parcialx'))).toBe(false)
})
