import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { TransactionTotalsBar } from '@/features/transactions/components/TransactionTotalsBar'
import { renderWithProviders } from '@/test/render'

const SUMMARY = {
  scope: 'PERIOD',
  from: '2026-11-01',
  to: '2026-11-30',
  income: '1000.00',
  expenses: '31.00',
  result: '969.00',
  countedCount: 4,
  excluded: [
    { reason: 'OWN_TRANSFER', count: 1, amount: '200.00' },
    { reason: 'INVOICE_PAYMENT', count: 1, amount: '122.00' },
    { reason: 'PENDING', count: 2, amount: '30.00' },
    { reason: 'FOREIGN_CURRENCY', count: 1, amount: null },
  ],
  otherCurrencies: [{ currency: 'USD', count: 1, income: '0.00', expenses: '20.00' }],
  carriedInstallments: null,
  months: [],
  coverage: null,
}

function respond(...responses: [unknown, number?][]) {
  const queue = [...responses]
  const mock = vi.fn((url: string) => {
    if (!url.includes('/transactions/summary')) {
      return Promise.resolve(new Response('{}', { status: 404 }))
    }
    const [body, status = 200] = queue.length > 1 ? queue.shift()! : queue[0]!
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      }),
    )
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

function bar() {
  return screen.findByRole('region', { name: 'Totais do filtro' })
}

/** `Intl` separa símbolo e número com espaço não separável. */
function text(element: HTMLElement) {
  return (element.textContent ?? '').replace(/\s/g, ' ')
}

describe('barra de totais', () => {
  afterEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('mostra os três números e explica o que ficou fora', async () => {
    const fetchMock = respond([SUMMARY])
    renderWithProviders(<TransactionTotalsBar filters={{ q: 'café', from: '2026-11-01' }} />)

    const region = await bar()
    await within(region).findByText('Entradas')
    const content = text(region)
    expect(content).toContain('R$ 1.000,00')
    expect(content).toContain('R$ 31,00')
    expect(content).toContain('+R$ 969,00')
    expect(content).toContain('4 lançamentos · 5 fora do resultado')
    expect(content).toContain('Entre suas contas: R$ 200,00')
    expect(content).toContain('Pagamento de fatura · compras já somadas: R$ 122,00')
    expect(content).toContain('2 pendentes')
    expect(content).toContain('1 em outra moeda')
    expect(content).toContain('US$ 20,00 em outra moeda, fora do total')
    expect(content).not.toContain('Últimos 12 meses')
    expect(content).not.toContain('Total parcial')
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('q=caf%C3%A9&from=2026-11-01')
  })

  it('informa quantas transações do recorte estão ignoradas', async () => {
    respond([{ ...SUMMARY, excluded: [{ reason: 'IGNORED_BY_USER', count: 2, amount: null }] }])
    renderWithProviders(<TransactionTotalsBar filters={{ q: 'café' }} />)

    const region = await bar()
    await within(region).findByText('Entradas')
    expect(text(region)).toContain('2 ignoradas nas análises')
  })

  it('explica as parcelas de compras anteriores incluídas nas saídas', async () => {
    respond([{ ...SUMMARY, carriedInstallments: { count: 1, amount: '100.00' } }])
    renderWithProviders(<TransactionTotalsBar filters={{}} />)

    const region = await bar()
    await within(region).findByText('Entradas')
    expect(text(region)).toContain('Inclui parcelas de compras anteriores: R$ 100,00')
  })

  it('avisa o escopo sem período e a cobertura parcial', async () => {
    respond([
      {
        ...SUMMARY,
        scope: 'LAST_12_MONTHS',
        coverage: { status: 'PARTIAL', indexedCount: 1, totalCount: 3 },
      },
    ])
    renderWithProviders(<TransactionTotalsBar filters={{}} />)

    const region = await bar()
    expect(await within(region).findByText('Últimos 12 meses')).toBeInTheDocument()
    expect(text(region)).toContain('Total parcial · busca parcial (1 de 3)')
  })

  it('some quando o recorte não tem lançamentos', async () => {
    const fetchMock = respond([{ ...SUMMARY, countedCount: 0, excluded: [], otherCurrencies: [] }])
    renderWithProviders(<TransactionTotalsBar filters={{}} />)

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await vi.waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Totais do filtro' })).not.toBeInTheDocument(),
    )
  })

  it('pede um período menor quando há lançamentos demais', async () => {
    respond([
      { type: 'about:blank', title: 'Conflito', status: 409, code: 'SUMMARY_TOO_LARGE' },
      409,
    ])
    renderWithProviders(<TransactionTotalsBar filters={{}} />)

    expect(
      await screen.findByText('Há lançamentos demais para somar. Escolha um período menor.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument()
  })

  it('permite tentar de novo depois de um erro', async () => {
    respond([{ status: 500, code: 'INTERNAL_ERROR' }, 500], [SUMMARY])
    const user = userEvent.setup()
    renderWithProviders(<TransactionTotalsBar filters={{}} />)

    expect(await screen.findByText('Não foi possível somar este recorte.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))

    expect(await screen.findByText('Entradas')).toBeInTheDocument()
  })

  it('não expõe nenhum valor quando a máscara está ativa', async () => {
    window.localStorage.setItem('delta.dashboard.visibility.teste', 'true')
    respond([SUMMARY])
    renderWithProviders(
      <ValueVisibilityProvider namespace="teste">
        <TransactionTotalsBar filters={{}} />
      </ValueVisibilityProvider>,
    )

    const region = await bar()
    await within(region).findByText('Entradas')
    expect(region.outerHTML).not.toMatch(/1\.000|31,00|969|200,00|122,00|20,00/)
    expect(text(region)).toContain('R$ ••••')
  })
})
