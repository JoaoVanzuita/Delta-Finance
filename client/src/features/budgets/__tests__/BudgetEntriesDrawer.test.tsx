import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { budgetsApi } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { renderWithProviders } from '@/test/render'

import { BudgetEntriesDrawer } from '../components/BudgetEntriesDrawer'

describe('BudgetEntriesDrawer', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('mostra sinais, motivo e detalhes do crédito aplicado', async () => {
    vi.spyOn(budgetsApi, 'entries').mockResolvedValue({
      items: [
        {
          lineId: 'line-1',
          sourceType: 'TRANSACTION',
          sourceId: 'tx-1',
          transactionId: 'tx-1',
          invoiceId: null,
          itemId: null,
          paymentId: null,
          occurredOn: '2026-10-28',
          analysisDate: '2026-11-05',
          analysisDateSource: 'INVOICE_DUE' as const,
          description: 'Compra 100',
          origin: 'MANUAL',
          sourceCategoryId: 'cat-food',
          allocatedCategoryId: 'cat-food',
          originalAmount: '-100.00',
          originalCurrency: 'BRL',
          contribution: '100.00',
          purchaseId: null,
          received: null,
          acceptedAgainstPurchase: null,
          appliedToMonth: null,
          unappliedAmount: null,
          reasonCode: null,
        },
        {
          lineId: 'line-2',
          sourceType: 'TRANSACTION',
          sourceId: 'tx-2',
          transactionId: 'tx-2',
          invoiceId: null,
          itemId: null,
          paymentId: null,
          occurredOn: '2026-11-04',
          analysisDate: '2026-11-04',
          analysisDateSource: 'POSTED' as const,
          description: 'Estorno 20',
          origin: 'MANUAL',
          sourceCategoryId: 'cat-other',
          allocatedCategoryId: 'cat-food',
          originalAmount: '20.00',
          originalCurrency: 'BRL',
          contribution: '-20.00',
          purchaseId: 'tx-1',
          received: '20.00',
          acceptedAgainstPurchase: '20.00',
          appliedToMonth: '20.00',
          unappliedAmount: '0.00',
          reasonCode: null,
        },
      ],
      hasMore: false,
      nextCursor: null,
    })

    renderWithProviders(
      <BudgetEntriesDrawer
        open
        month="2026-11"
        revision="rev-1"
        scope="CATEGORY"
        categoryId="cat-food"
        view="CONTRIBUTIONS"
        targetName="Alimentação"
        onClose={vi.fn()}
        onReload={vi.fn()}
      />,
    )

    expect(await screen.findByText('Compra 100')).toBeInTheDocument()
    // F19: a compra de cartão mostra a data da compra e a fatura em que conta.
    expect(screen.getByText(/28\/10\/2026 · Fatura vence 05\/11/)).toBeInTheDocument()
    expect(screen.getAllByText(/Fatura vence/)).toHaveLength(1)
    expect(screen.getByText('+R$ 100,00')).toBeInTheDocument()
    expect(screen.getByText('−R$ 20,00')).toBeInTheDocument()
    expect(screen.getByText('Detalhes')).toBeInTheDocument()
    expect(
      screen.queryByText('Entradas que compõem este total no período selecionado.'),
    ).not.toBeInTheDocument()
  })

  it('explica revisão antiga e oferece recarga', async () => {
    vi.spyOn(budgetsApi, 'entries').mockRejectedValue(
      new ApiError(409, 'SPENDING_VIEW_CHANGED', 'Mudou'),
    )

    renderWithProviders(
      <BudgetEntriesDrawer
        open
        month="2026-11"
        revision="rev-old"
        scope="GENERAL"
        view="CONTRIBUTIONS"
        targetName="Mês inteiro"
        onClose={vi.fn()}
        onReload={vi.fn()}
      />,
    )

    expect(
      await screen.findByText('Os lançamentos mudaram. Abra a composição atualizada.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Abrir composição atualizada' })).toBeInTheDocument()
  })

  it('mostra categoria e origem sem selo global de exclusões', async () => {
    vi.spyOn(budgetsApi, 'entries').mockResolvedValue({
      items: [
        {
          lineId: 'line-1',
          sourceType: 'TRANSACTION',
          sourceId: 'tx-1',
          transactionId: 'tx-1',
          invoiceId: null,
          itemId: null,
          paymentId: null,
          occurredOn: '2026-11-02',
          analysisDate: '2026-11-02',
          analysisDateSource: 'POSTED' as const,
          description: 'Compra 100',
          origin: 'MANUAL',
          sourceCategoryId: 'cat-food',
          allocatedCategoryId: 'cat-food',
          originalAmount: '-100.00',
          originalCurrency: 'BRL',
          contribution: '100.00',
          purchaseId: null,
          received: null,
          acceptedAgainstPurchase: null,
          appliedToMonth: null,
          unappliedAmount: null,
          reasonCode: null,
        },
        {
          lineId: 'line-2',
          sourceType: 'TRANSACTION',
          sourceId: 'tx-2',
          transactionId: 'tx-2',
          invoiceId: null,
          itemId: null,
          paymentId: null,
          occurredOn: '2026-11-04',
          analysisDate: '2026-11-04',
          analysisDateSource: 'POSTED' as const,
          description: 'Estorno 20',
          origin: 'MANUAL',
          sourceCategoryId: 'cat-other',
          allocatedCategoryId: 'cat-food',
          originalAmount: '20.00',
          originalCurrency: 'BRL',
          contribution: '-20.00',
          purchaseId: 'tx-1',
          received: '20.00',
          acceptedAgainstPurchase: '20.00',
          appliedToMonth: '20.00',
          unappliedAmount: '0.00',
          reasonCode: null,
        },
      ],
      hasMore: false,
      nextCursor: null,
    })

    renderWithProviders(
      <BudgetEntriesDrawer
        open
        month="2026-11"
        revision="rev-1"
        scope="GENERAL"
        view="CONTRIBUTIONS"
        targetName="Mês inteiro"
        categoryNames={
          new Map([
            ['cat-food', 'Alimentação'],
            ['cat-other', 'Outra'],
          ])
        }
        onClose={vi.fn()}
        onReload={vi.fn()}
      />,
    )

    expect(await screen.findByText('Compra 100')).toBeInTheDocument()
    expect(screen.getAllByText(/Alimentação/).length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Abrir lançamento Compra 100' })).toBeInTheDocument()
    expect(screen.getByText('Detalhes')).toBeInTheDocument()
    expect(screen.queryByText('2 lançamentos fora do gasto')).not.toBeInTheDocument()
  })

  it('carrega mais páginas e descarta linhas antigas em 409 na continuação', async () => {
    const first = {
      lineId: 'line-1',
      sourceType: 'TRANSACTION' as const,
      sourceId: 'tx-1',
      transactionId: 'tx-1',
      invoiceId: null,
      itemId: null,
      paymentId: null,
      occurredOn: '2026-11-02',
      analysisDate: '2026-11-02',
      analysisDateSource: 'POSTED' as const,
      description: 'Compra 100',
      origin: 'MANUAL',
      sourceCategoryId: 'cat-food',
      allocatedCategoryId: 'cat-food',
      originalAmount: '-100.00',
      originalCurrency: 'BRL',
      contribution: '100.00',
      purchaseId: null,
      received: null,
      acceptedAgainstPurchase: null,
      appliedToMonth: null,
      unappliedAmount: null,
      reasonCode: null,
    }
    const entries = vi
      .spyOn(budgetsApi, 'entries')
      .mockResolvedValueOnce({ items: [first], hasMore: true, nextCursor: 'c1' })
      .mockRejectedValueOnce(new ApiError(409, 'SPENDING_VIEW_CHANGED', 'Mudou'))

    renderWithProviders(
      <BudgetEntriesDrawer
        open
        month="2026-11"
        revision="rev-1"
        scope="CATEGORY"
        categoryId="cat-food"
        view="CONTRIBUTIONS"
        targetName="Alimentação"
        onClose={vi.fn()}
        onReload={vi.fn()}
      />,
    )

    expect(await screen.findByText('Compra 100')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Carregar mais' }))

    expect(
      await screen.findByText('Os lançamentos mudaram. Abra a composição atualizada.'),
    ).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Compra 100')).not.toBeInTheDocument())
    expect(entries).toHaveBeenCalledTimes(2)
  })

  it('explica a composição vazia e os motivos de exclusão', async () => {
    vi.spyOn(budgetsApi, 'entries').mockResolvedValue({
      items: [
        {
          lineId: 'line-1',
          sourceType: 'TRANSACTION',
          sourceId: 'tx-1',
          transactionId: 'tx-1',
          invoiceId: null,
          itemId: null,
          paymentId: null,
          occurredOn: '2026-11-05',
          analysisDate: '2026-11-05',
          analysisDateSource: 'POSTED' as const,
          description: 'Compra pendente',
          origin: 'MANUAL',
          sourceCategoryId: 'cat-food',
          allocatedCategoryId: 'cat-food',
          originalAmount: '-15.00',
          originalCurrency: 'BRL',
          contribution: null,
          purchaseId: null,
          received: null,
          acceptedAgainstPurchase: null,
          appliedToMonth: null,
          unappliedAmount: null,
          reasonCode: 'PENDING_PURCHASE',
        },
      ],
      hasMore: false,
      nextCursor: null,
    })

    renderWithProviders(
      <BudgetEntriesDrawer
        open
        month="2026-11"
        revision="rev-1"
        scope="CATEGORY"
        categoryId="cat-food"
        view="EXCLUSIONS"
        targetName="Alimentação"
        onClose={vi.fn()}
        onReload={vi.fn()}
      />,
    )

    expect((await screen.findAllByText('Compra pendente')).length).toBeGreaterThan(0)
    expect(screen.getByText(/R\$\s*15,00/)).toBeInTheDocument()
    expect(screen.queryByText('2 lançamentos fora do gasto')).not.toBeInTheDocument()

    vi.spyOn(budgetsApi, 'entries').mockResolvedValue({
      items: [],
      hasMore: false,
      nextCursor: null,
    })
    renderWithProviders(
      <BudgetEntriesDrawer
        open
        month="2026-11"
        revision="rev-2"
        scope="GENERAL"
        view="CONTRIBUTIONS"
        targetName="Mês inteiro"
        onClose={vi.fn()}
        onReload={vi.fn()}
      />,
    )

    expect(
      await screen.findByText(
        'Consulte outro mês para ver compras, pois ainda não houve gastos neste período.',
      ),
    ).toBeInTheDocument()
  })

  it('abre a fatura do banco sem detalhamento', async () => {
    vi.spyOn(budgetsApi, 'entries').mockResolvedValue({
      items: [
        {
          lineId: 'line-bill',
          sourceType: 'OFFICIAL_BILL',
          sourceId: 'bill-1',
          transactionId: null,
          invoiceId: 'bill-1',
          itemId: null,
          paymentId: null,
          occurredOn: '2027-02-05',
          analysisDate: '2027-02-05',
          analysisDateSource: 'OFFICIAL_DUE' as const,
          description: 'Fatura do banco',
          origin: 'IMPORTED',
          sourceCategoryId: null,
          allocatedCategoryId: '00000000-0000-0000-0000-00000000ca7d',
          originalAmount: '-300.00',
          originalCurrency: 'BRL',
          contribution: '300.00',
          purchaseId: null,
          received: null,
          acceptedAgainstPurchase: null,
          appliedToMonth: null,
          unappliedAmount: null,
          reasonCode: null,
        },
      ],
      hasMore: false,
      nextCursor: null,
    })

    renderWithProviders(
      <BudgetEntriesDrawer
        open
        month="2027-02"
        revision="rev-1"
        scope="GENERAL"
        view="CONTRIBUTIONS"
        targetName="Mês inteiro"
        onClose={vi.fn()}
        onReload={vi.fn()}
      />,
    )

    const link = await screen.findByRole('link', { name: 'Abrir fatura do banco Fatura do banco' })
    expect(link.getAttribute('href')).toContain('/invoices/bill-1')
    expect(screen.getByText(/Fatura do banco · vence 05\/02/)).toBeInTheDocument()
  })
})
