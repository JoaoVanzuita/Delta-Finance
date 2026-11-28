import { useState } from 'react'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { InstallmentsSection } from '@/features/invoices/components/InstallmentsSection'
import type { Invoice } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function invoice(id: string, cycleStart: string, cycleEnd: string, dueDate: string): Invoice {
  return {
    id,
    cardAccountId: 'card-1',
    cycleStart,
    cycleEnd,
    closingDate: cycleEnd,
    dueDate,
    status: 'CLOSED',
    total: '0.00',
    paymentsTotal: '0.00',
    outstanding: '0.00',
    appliedCredit: '0.00',
    minimumPayment: null,
    source: 'LOCAL',
    hasAdjustments: false,
    adjustmentCount: 0,
    providerBill: null,
    missingPurchases: false,
  } as unknown as Invoice
}

function installment(invoiceId: string, id: string, amount: string, number: number) {
  return {
    id,
    invoiceId,
    kind: 'INSTALLMENT',
    reportingEffect: 'EXPENSE_INCREASE',
    source: 'IMPORTED',
    description: `Parcela ${number}`,
    amount,
    occurredOn: '2027-01-10',
    installmentNumber: number,
    totalInstallments: 3,
  }
}

const PAST = Array.from({ length: 6 }, (_, index) =>
  invoice(
    `invoice-past-${index}`,
    `2025-0${index + 1}-06`,
    `2025-0${index + 2}-05`.replace('2025-13', '2026-01'),
    `2025-0${index + 2}-15`.replace('2025-13', '2026-01'),
  ),
)
const FUTURE_ONE = invoice('invoice-future-1', '2027-01-06', '2027-02-05', '2027-02-15')
const FUTURE_TWO = invoice('invoice-future-2', '2027-02-06', '2027-03-05', '2027-03-15')
const INVOICES = [...PAST, FUTURE_ONE, FUTURE_TWO]

describe('parcelas futuras', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('consulta apenas o período atual e os ciclos futuros', async () => {
    const requested: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        requested.push(url)
        if (url.includes('/invoices/invoice-future-1')) {
          return jsonResponse({
            ...FUTURE_ONE,
            items: [installment('invoice-future-1', 'item-1', '120.00', 1)],
          })
        }
        if (url.includes('/invoices/invoice-future-2')) {
          return jsonResponse({
            ...FUTURE_TWO,
            items: [installment('invoice-future-2', 'item-2', '80.00', 2)],
          })
        }
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderWithProviders(<InstallmentsSection invoices={INVOICES} currency="BRL" />)

    await user.click(screen.getByText('Parcelas futuras'))

    expect(await screen.findByText('Parcela 1')).toBeInTheDocument()
    expect(screen.getByText('Parcela 2')).toBeInTheDocument()
    expect(screen.getByText(/R\$\s*120,00/)).toBeInTheDocument()
    expect(screen.getByText(/R\$\s*80,00/)).toBeInTheDocument()
    expect(screen.getByText(/2 ciclos consultados/)).toBeInTheDocument()
    expect(requested.some((url) => url.includes('invoice-past'))).toBe(false)
    expect(requested.filter((url) => url.includes('invoice-future-1'))).toHaveLength(1)
    expect(requested.filter((url) => url.includes('invoice-future-2'))).toHaveLength(1)
  })

  it('preserva os ciclos carregados e repete apenas o que falhou', async () => {
    let failFirst = true
    const requested: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        requested.push(url)
        if (url.includes('/invoices/invoice-future-1')) {
          if (failFirst) return jsonResponse({}, 500)
          return jsonResponse({
            ...FUTURE_ONE,
            items: [installment('invoice-future-1', 'item-1', '120.00', 1)],
          })
        }
        if (url.includes('/invoices/invoice-future-2')) {
          return jsonResponse({
            ...FUTURE_TWO,
            items: [installment('invoice-future-2', 'item-2', '80.00', 2)],
          })
        }
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderWithProviders(<InstallmentsSection invoices={INVOICES} currency="BRL" />)

    await user.click(screen.getByText('Parcelas futuras'))
    const alert = await screen.findByText('Parcelas parcialmente indisponíveis')
    expect(alert).toBeInTheDocument()
    expect(screen.getByText('Parcela 2')).toBeInTheDocument()
    expect(screen.getByText(/R\$\s*80,00/)).toBeInTheDocument()
    const failedCycle = alert.closest('[role="alert"]') as HTMLElement
    expect(within(failedCycle).getByText(/06\/01\/2027 a 05\/02\/2027/)).toBeInTheDocument()

    failFirst = false
    await user.click(within(failedCycle).getByRole('button', { name: 'Tentar novamente' }))

    expect(await screen.findByText('Parcela 1')).toBeInTheDocument()
    expect(screen.getByText(/R\$\s*120,00/)).toBeInTheDocument()
    expect(requested.filter((url) => url.includes('invoice-future-1'))).toHaveLength(2)
    expect(requested.filter((url) => url.includes('invoice-future-2'))).toHaveLength(1)
  })

  it('localiza a próxima parcela na primeira expansão com a ordem decrescente da API', async () => {
    const requested: string[] = []
    // A API entrega o ciclo mais recente primeiro; a próxima parcela está no ciclo imediatamente
    // futuro, que aparece depois dos ciclos mais distantes e cai na segunda página.
    const FAR_CYCLES = Array.from({ length: 6 }, (_, index) => {
      const month = 7 - index
      const endMonth = month === 12 ? 1 : month + 1
      return invoice(
        `invoice-far-${month}`,
        `2027-${String(month).padStart(2, '0')}-06`,
        `2027-${String(endMonth).padStart(2, '0')}-05`,
        `2027-${String(endMonth).padStart(2, '0')}-15`,
      )
    })
    const NEXT_CYCLE = invoice('invoice-next', '2027-01-06', '2027-02-05', '2027-02-15')
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        requested.push(url)
        if (url.includes('/invoices/invoice-next')) {
          return jsonResponse({
            ...NEXT_CYCLE,
            items: [installment('invoice-next', 'item-next', '80.00', 2)],
          })
        }
        const far = FAR_CYCLES.find((candidate) => url.includes(`/invoices/${candidate.id}`))
        if (far) {
          return jsonResponse({
            ...far,
            items: [
              {
                ...installment(far.id, `item-${far.id}`, '10.00', 1),
                totalInstallments: 1,
              },
            ],
          })
        }
        return jsonResponse({}, 404)
      }),
    )
    function Harness() {
      const [invoices, setInvoices] = useState<Invoice[]>(FAR_CYCLES)
      const [hasNextPage, setHasNextPage] = useState(true)
      return (
        <InstallmentsSection
          invoices={invoices}
          currency="BRL"
          hasNextPage={hasNextPage}
          onLoadMore={() => {
            setInvoices([...FAR_CYCLES, NEXT_CYCLE])
            setHasNextPage(false)
          }}
        />
      )
    }
    const user = userEvent.setup()
    renderWithProviders(<Harness />)

    // Seção fechada: nenhuma leitura de detalhe por linha.
    expect(requested).toHaveLength(0)
    await user.click(screen.getByText('Parcelas futuras'))
    expect(
      screen.queryByText('Nenhuma compra parcelada nos ciclos futuros.'),
    ).not.toBeInTheDocument()

    // Uma única expansão basta: a segunda página é buscada antes de concluir que não há parcelas.
    expect(await screen.findByText('Parcela 2')).toBeInTheDocument()
    expect(screen.getByText(/Ciclo 06\/01\/2027 a 05\/02\/2027/)).toBeInTheDocument()
    expect(screen.getByText(/vence 15\/02\/2027 · parcela 2\/3/)).toBeInTheDocument()
    expect(screen.getByText(/R\$\s*80,00/)).toBeInTheDocument()
    expect(
      screen.queryByText('Nenhuma compra parcelada nos ciclos futuros.'),
    ).not.toBeInTheDocument()
    expect(requested.filter((url) => url.includes('invoice-next'))).toHaveLength(1)
    for (const far of FAR_CYCLES) {
      expect(requested.filter((url) => url.includes(far.id))).toHaveLength(1)
    }
  })

  it('alcança a parcela mais próxima quando a primeira página já tem uma distante', async () => {
    const DISTANT = invoice('invoice-distant', '2027-06-06', '2027-07-05', '2027-07-15')
    const NEAR = invoice('invoice-near', '2027-01-06', '2027-02-05', '2027-02-15')
    const requested: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        requested.push(url)
        if (url.includes('/invoices/invoice-distant')) {
          return jsonResponse({
            ...DISTANT,
            items: [
              {
                ...installment('invoice-distant', 'item-distant', '10.00', 2),
                description: 'Parcela distante',
              },
            ],
          })
        }
        if (url.includes('/invoices/invoice-near')) {
          return jsonResponse({
            ...NEAR,
            items: [
              {
                ...installment('invoice-near', 'item-near', '80.00', 3),
                description: 'Parcela próxima',
              },
            ],
          })
        }
        return jsonResponse({}, 404)
      }),
    )
    function Harness() {
      const [invoices, setInvoices] = useState<Invoice[]>([DISTANT])
      const [hasNextPage, setHasNextPage] = useState(true)
      return (
        <InstallmentsSection
          invoices={invoices}
          currency="BRL"
          hasNextPage={hasNextPage}
          onLoadMore={() => {
            setInvoices([DISTANT, NEAR])
            setHasNextPage(false)
          }}
        />
      )
    }
    const user = userEvent.setup()
    renderWithProviders(<Harness />)

    await user.click(screen.getByText('Parcelas futuras'))

    expect(await screen.findByText('Parcela próxima')).toBeInTheDocument()
    expect(screen.getByText('Parcela distante')).toBeInTheDocument()
    // A parcela do ciclo mais próximo aparece antes da parcela distante.
    expect(
      screen
        .getByText('Parcela próxima')
        .compareDocumentPosition(screen.getByText('Parcela distante')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(requested.filter((url) => url.includes('invoice-distant'))).toHaveLength(1)
    expect(requested.filter((url) => url.includes('invoice-near'))).toHaveLength(1)
    expect(
      screen.queryByText('Nenhuma compra parcelada nos ciclos futuros.'),
    ).not.toBeInTheDocument()
  })

  it('encontra a parcela no sétimo ciclo carregado na primeira expansão', async () => {
    const SEVEN = Array.from({ length: 7 }, (_, index) => {
      const month = index + 1
      const nextMonth = month + 1
      return invoice(
        `invoice-seven-${month}`,
        `2027-${String(month).padStart(2, '0')}-06`,
        `2027-${String(nextMonth).padStart(2, '0')}-05`,
        `2027-${String(nextMonth).padStart(2, '0')}-15`,
      )
    })
    const requested: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        requested.push(url)
        if (url.includes('/invoices/invoice-seven-7')) {
          return jsonResponse({
            ...SEVEN[6],
            items: [installment('invoice-seven-7', 'item-seven', '80.00', 3)],
          })
        }
        const target = SEVEN.find((candidate) => url.includes(`/invoices/${candidate.id}`))
        return jsonResponse({ ...(target ?? SEVEN[0]), items: [] })
      }),
    )
    const user = userEvent.setup()
    renderWithProviders(<InstallmentsSection invoices={SEVEN} currency="BRL" />)

    expect(requested).toHaveLength(0)
    await user.click(screen.getByText('Parcelas futuras'))

    expect(await screen.findByText('Parcela 3')).toBeInTheDocument()
    expect(screen.getByText(/Ciclo 06\/07\/2027 a 05\/08\/2027/)).toBeInTheDocument()
    expect(screen.getByText(/R\$\s*80,00/)).toBeInTheDocument()
    expect(
      screen.queryByText('Nenhuma compra parcelada nos ciclos futuros.'),
    ).not.toBeInTheDocument()
    for (const cycle of SEVEN) {
      expect(requested.filter((url) => url.includes(cycle.id))).toHaveLength(1)
    }
  })
})
