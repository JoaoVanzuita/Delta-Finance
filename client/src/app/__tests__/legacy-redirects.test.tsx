import { screen } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  CardInvoicesRedirect,
  InvoiceLegacyRedirect,
  ReconciliationRedirect,
} from '@/app/legacy-redirects'
import { renderWithProviders } from '@/test/render'

function CardStub() {
  const location = useLocation()
  return (
    <p>
      cartao{location.pathname}
      {location.search}
    </p>
  )
}

function TransactionsStub() {
  const location = useLocation()
  return (
    <p>
      transacoes{location.pathname}
      {location.search}
    </p>
  )
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': status >= 400 ? 'application/problem+json' : 'application/json',
    },
  })
}

function renderLegacy(route: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/invoices/:id" element={<InvoiceLegacyRedirect />} />
      <Route path="/cards/:accountId/invoices" element={<CardInvoicesRedirect />} />
      <Route path="/cards/:accountId" element={<CardStub />} />
      <Route path="/reconciliation" element={<ReconciliationRedirect />} />
      <Route path="/transactions" element={<TransactionsStub />} />
    </Routes>,
    { route },
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('adaptadores de URL antiga', () => {
  it('resolve a fatura pelo ID e preserva mês, identidade e destaques internos', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        jsonResponse({
          id: 'invoice-dec',
          cardAccountId: 'card-1',
          dueDate: '2026-12-15',
        }),
      ),
    )

    renderLegacy(
      '/invoices/invoice-dec?itemId=item-1&paymentId=payment-1&returnTo=/budgets%3Fmonth%3D2026-12',
    )

    expect(
      await screen.findByText(/cartao\/cards\/card-1\?month=2026-12&invoiceId=invoice-dec/),
    ).toHaveTextContent(/itemId=item-1/)
    expect(screen.getByText(/itemId=item-1/)).toHaveTextContent(/paymentId=payment-1/)
    expect(screen.getByText(/itemId=item-1/)).toHaveTextContent(/returnTo=%2Fbudgets/)
  })

  it('ignora returnTo externo ao orçamento', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        jsonResponse({
          id: 'invoice-dec',
          cardAccountId: 'card-1',
          dueDate: '2026-12-15',
        }),
      ),
    )

    renderLegacy('/invoices/invoice-dec?returnTo=https%3A%2F%2Fexample.com')

    const target = await screen.findByText(/cartao\/cards\/card-1\?month=2026-12/)
    expect(target).not.toHaveTextContent('returnTo')
  })

  it('explica alvo ausente sem redirecionar para cartão arbitrário', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => jsonResponse({ code: 'NOT_FOUND' }, 404)),
    )

    renderLegacy('/invoices/invoice-missing')

    expect(await screen.findByText('Fatura não encontrada')).toBeInTheDocument()
  })

  it('traduz a lista antiga e a aba de configurações para o mês preservado', async () => {
    renderLegacy('/cards/card-1/invoices?month=2026-11&tab=settings')

    expect(
      await screen.findByText('cartao/cards/card-1?month=2026-11&tab=settings'),
    ).toBeInTheDocument()
  })

  it('aplica o mês civil padrão quando a URL antiga não informa um mês válido', async () => {
    renderLegacy('/cards/card-1/invoices?month=invalido')

    const target = await screen.findByText(/cartao\/cards\/card-1\?month=/)
    expect(target.textContent).toMatch(/month=\d{4}-\d{2}/)
  })

  it('preserva a aba de transações da lista antiga de faturas', async () => {
    renderLegacy('/cards/card-1/invoices?month=2026-11&tab=transactions')

    expect(
      await screen.findByText('cartao/cards/card-1?month=2026-11&tab=transactions'),
    ).toBeInTheDocument()
  })

  it('resolve o endereço antigo de reconciliação na lista de transações a confirmar', async () => {
    renderLegacy('/reconciliation')

    expect(await screen.findByText('transacoes/transactions?toConfirm=true')).toBeInTheDocument()
  })
})
