import { useLocation, useNavigate } from 'react-router'
import userEvent from '@testing-library/user-event'
import { act, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  budgetsApi,
  categoriesApi,
  type BudgetEntry,
  type BudgetLimitList,
  type BudgetMonth,
  type BudgetQuality,
} from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { renderWithProviders } from '@/test/render'

import { BudgetsPage } from '../pages/BudgetsPage'

const COMPLETE: BudgetQuality = {
  coverage: 'COMPLETE',
  freshness: 'NOT_APPLICABLE',
  reason: null,
  sources: [],
}

function month(overrides: Partial<BudgetMonth> = {}): BudgetMonth {
  return {
    month: '2026-11',
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    timeZone: 'America/Sao_Paulo',
    currency: 'BRL',
    general: {
      scope: 'GENERAL',
      categoryId: null,
      categoryName: 'Mês inteiro',
      canSetLimit: true,
      limitVersion: 1,
      limitWriteToken: 'token',
      spent: '140.00',
      limit: '250.00',
      remaining: '110.00',
      percentage: '56',
      band: 'NORMAL',
      excludedCount: 1,
    },
    categories: [
      {
        scope: 'CATEGORY',
        categoryId: 'cat-food',
        categoryName: 'Alimentação',
        canSetLimit: true,
        limitVersion: null,
        limitWriteToken: null,
        spent: '140.00',
        limit: null,
        remaining: null,
        percentage: null,
        band: null,
        excludedCount: 1,
      },
    ],
    quality: COMPLETE,
    ...overrides,
  }
}

const ENTRY: BudgetEntry = {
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
}

describe('BudgetsPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(categoriesApi, 'categories').mockResolvedValue({ items: [] })
    vi.spyOn(budgetsApi, 'limits').mockResolvedValue({
      month: '2026-11',
      currency: 'BRL',
      items: [],
    })
  })

  it('mostra gasto, limite, restante e percentual do limite', async () => {
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({
      month: month(),
      revision: 'rev-1',
    })

    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })

    expect(await screen.findByText('Gasto R$ 140,00')).toBeInTheDocument()
    expect(screen.getByText('R$ 250,00')).toBeInTheDocument()
    expect(screen.getByText('56% do limite')).toBeInTheDocument()
    expect(screen.getByText(/^Restante/)).toBeInTheDocument()
    expect(screen.getByText('R$ 110,00')).toBeInTheDocument()
    expect(screen.queryByText('% das despesas')).not.toBeInTheDocument()
  })

  it('mês sem configuração usa o vazio com uma CTA', async () => {
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({
      month: month({
        general: {
          scope: 'GENERAL',
          categoryId: null,
          categoryName: 'Mês inteiro',
          canSetLimit: true,
          limitVersion: null,
          limitWriteToken: null,
          spent: '0.00',
          limit: null,
          remaining: null,
          percentage: null,
          band: null,
          excludedCount: 0,
        },
        categories: [],
      }),
      revision: 'rev-1',
    })

    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })

    expect(
      await screen.findByText(
        'Como este mês ainda está sem orçamento, escolha quanto pretende gastar.',
      ),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Definir limite' }).length).toBeGreaterThan(0)
    expect(screen.queryByText('0% utilizado')).not.toBeInTheDocument()
    expect(screen.queryByText('Não informado')).not.toBeInTheDocument()
  })

  it('anuncia carregamento uma vez e recupera a leitura com tentativa novamente', async () => {
    let resolveMonth: ((value: { month: BudgetMonth; revision: string }) => void) | undefined
    vi.spyOn(budgetsApi, 'month').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveMonth = resolve
        }),
    )
    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })

    expect(await screen.findByText('Carregando orçamento…')).toBeInTheDocument()
    resolveMonth?.({ month: month(), revision: 'rev-1' })
    expect(await screen.findByText('Gasto R$ 140,00')).toBeInTheDocument()

    vi.spyOn(budgetsApi, 'month').mockRejectedValueOnce(
      new ApiError(500, 'INTERNAL_ERROR', 'Falha ao ler o mês.'),
    )
    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-12' })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar os gastos',
    )
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
  })

  it('mantém os limites consultáveis quando a leitura dos gastos falha', async () => {
    vi.spyOn(budgetsApi, 'month').mockRejectedValue(
      new ApiError(500, 'INTERNAL_ERROR', 'Falha ao ler o mês.'),
    )
    const limits: BudgetLimitList = {
      month: '2026-11',
      currency: 'BRL',
      items: [
        {
          scope: 'GENERAL',
          categoryId: null,
          month: '2026-11',
          currency: 'BRL',
          limit: '250.00',
          version: 1,
          writeToken: 'token-general',
        },
        {
          scope: 'CATEGORY',
          categoryId: 'cat-food',
          month: '2026-11',
          currency: 'BRL',
          limit: '400.00',
          version: 1,
          writeToken: 'token-food',
        },
      ],
    }
    vi.mocked(budgetsApi.limits).mockResolvedValue(limits)
    vi.mocked(categoriesApi.categories).mockResolvedValue({
      items: [
        {
          id: 'cat-food',
          name: 'Alimentação',
          kind: 'EXPENSE',
          predefined: false,
          active: true,
        },
      ],
    })

    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })

    expect(await screen.findByText('Não foi possível carregar os gastos')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Limites salvos' })).toBeInTheDocument()
    expect(screen.getByText('Mês inteiro')).toBeInTheDocument()
    expect(screen.getByText('Alimentação')).toBeInTheDocument()
    expect(screen.getByText('R$ 250,00')).toBeInTheDocument()
    expect(screen.getByText('R$ 400,00')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Editar limite do mês inteiro' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Editar limite de Alimentação' })).toBeInTheDocument()
    expect(screen.queryByText('R$ 0,00')).not.toBeInTheDocument()
    expect(screen.queryByText(/do limite/)).not.toBeInTheDocument()
    expect(budgetsApi.limits).toHaveBeenCalledWith('2026-11')
  })

  it('dados parciais aparecem uma vez com janela e datas conhecidas', async () => {
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({
      month: month({
        quality: {
          coverage: 'PARTIAL',
          freshness: 'CURRENT',
          reason: 'COVERAGE_PARTIAL',
          sources: [
            {
              label: 'Conta parcial',
              productType: 'TRANSACTIONS',
              importStatus: 'PARTIAL',
              coverage: 'PARTIAL',
              periodStart: '2026-11-01T00:00:00Z',
              periodEnd: '2026-11-30T23:59:59Z',
              lastImportCompletedAt: '2026-11-30T12:00:00Z',
              lastAttemptAt: '2026-11-30T13:00:00Z',
              providerUpdatedAt: '2026-11-30T11:00:00Z',
            },
          ],
        },
      }),
      revision: 'rev-1',
    })

    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })

    expect(await screen.findByText('Dados parciais')).toBeInTheDocument()
    expect(screen.getAllByText('Dados parciais')).toHaveLength(1)
    expect(screen.getByText('Detalhes')).toBeInTheDocument()
    expect(screen.getByText(/janela de/)).toBeInTheDocument()
    expect(screen.getByText(/última tentativa/)).toBeInTheDocument()
    expect(screen.queryByText('Estimado')).not.toBeInTheDocument()
    expect(screen.queryByText('Oficial')).not.toBeInTheDocument()
  })

  it('zero conhecido com limite mostra 0% e restante igual ao limite', async () => {
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({
      month: month({
        general: {
          scope: 'GENERAL',
          categoryId: null,
          categoryName: 'Mês inteiro',
          canSetLimit: true,
          limitVersion: 1,
          limitWriteToken: 'token',
          spent: '0.00',
          limit: '250.00',
          remaining: '250.00',
          percentage: '0',
          band: 'NORMAL',
          excludedCount: 0,
        },
        categories: [
          {
            scope: 'CATEGORY',
            categoryId: 'cat-food',
            categoryName: 'Alimentação',
            canSetLimit: true,
            limitVersion: 1,
            limitWriteToken: 'token',
            spent: '0.00',
            limit: '100.00',
            remaining: '100.00',
            percentage: '0',
            band: 'NORMAL',
            excludedCount: 0,
          },
        ],
      }),
      revision: 'rev-1',
    })

    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })

    expect(await screen.findByText(/Gasto R\$\s*0,00/)).toBeInTheDocument()
    expect(screen.getAllByText('0% do limite').length).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByText('Restante').length).toBeGreaterThanOrEqual(2)
  })

  it('mês inteiro com 80% mostra gasto, limite, restante e composição', async () => {
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({
      month: month({
        general: {
          scope: 'GENERAL',
          categoryId: null,
          categoryName: 'Mês inteiro',
          canSetLimit: true,
          limitVersion: 1,
          limitWriteToken: 'token',
          spent: '200.00',
          limit: '250.00',
          remaining: '50.00',
          percentage: '80',
          band: 'NEAR',
          excludedCount: 0,
        },
        categories: [],
      }),
      revision: 'rev-1',
    })

    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })

    expect(await screen.findByRole('heading', { name: 'Mês inteiro' })).toBeInTheDocument()
    expect(screen.getByText('Gasto')).toBeInTheDocument()
    expect(screen.getByText(/R\$\s*200,00/)).toBeInTheDocument()
    expect(screen.getByText('80% do limite')).toBeInTheDocument()
    expect(screen.getByText('Perto do limite')).toBeInTheDocument()
    expect(screen.getByText(/^Restante/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ver composição/ })).toBeInTheDocument()
    expect(screen.queryByText('0% utilizado')).not.toBeInTheDocument()
  })

  it('limite geral atingido usa o destaque textual uma vez', async () => {
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({
      month: month({
        general: {
          scope: 'GENERAL',
          categoryId: null,
          categoryName: 'Mês inteiro',
          canSetLimit: true,
          limitVersion: 1,
          limitWriteToken: 'token',
          spent: '250.00',
          limit: '250.00',
          remaining: '0.00',
          percentage: '100',
          band: 'REACHED',
          excludedCount: 0,
        },
        categories: [],
      }),
      revision: 'rev-1',
    })

    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })

    expect(await screen.findByText('Limite atingido')).toBeInTheDocument()
    expect(screen.getAllByText('Limite atingido')).toHaveLength(1)
  })

  it('sem contas usa a orientação de cadastro e mantém o limite consultável', async () => {
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({
      month: month({
        general: {
          scope: 'GENERAL',
          categoryId: null,
          categoryName: 'Mês inteiro',
          canSetLimit: true,
          limitVersion: 1,
          limitWriteToken: 'token',
          spent: null,
          limit: '250.00',
          remaining: null,
          percentage: null,
          band: null,
          excludedCount: null,
        },
        categories: [],
        quality: {
          coverage: 'UNKNOWN',
          freshness: 'UNKNOWN',
          reason: 'NO_ACCOUNTS',
          sources: [],
        },
      }),
      revision: 'rev-1',
    })

    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })

    expect(
      await screen.findByText('Cadastre uma conta para acompanhar os gastos deste mês.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cadastrar conta' })).toHaveAttribute(
      'href',
      '/accounts/new',
    )
    expect(screen.queryByText(/verifique as conexões/)).not.toBeInTheDocument()
    expect(screen.getByText('R$ 250,00')).toBeInTheDocument()
  })

  it('não repete o mês no rodapé e reconsulta ao voltar o foco', async () => {
    const monthSpy = vi.spyOn(budgetsApi, 'month').mockResolvedValue({
      month: month(),
      revision: 'rev-1',
    })
    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })

    await screen.findByText('Gasto R$ 140,00')
    expect(screen.queryByText(/Mês de novembro de 2026/)).not.toBeInTheDocument()

    const callsBefore = monthSpy.mock.calls.length
    window.dispatchEvent(new Event('focus'))
    await waitFor(() => expect(monthSpy.mock.calls.length).toBeGreaterThan(callsBefore))
  })

  it('cobertura desconhecida preserva o limite e omite métricas de gasto', async () => {
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({
      month: month({
        general: {
          scope: 'GENERAL',
          categoryId: null,
          categoryName: 'Mês inteiro',
          canSetLimit: true,
          limitVersion: 1,
          limitWriteToken: 'token',
          spent: null,
          limit: '250.00',
          remaining: null,
          percentage: null,
          band: null,
          excludedCount: null,
        },
        categories: [],
        quality: {
          coverage: 'UNKNOWN',
          freshness: 'UNKNOWN',
          reason: 'NO_PROVEN_COVERAGE',
          sources: [],
        },
      }),
      revision: 'rev-1',
    })

    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })

    expect(
      await screen.findByText(
        'Como os dados deste mês estão indisponíveis, verifique as conexões.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Gasto indisponível')).toBeInTheDocument()
    expect(screen.getByText('R$ 250,00')).toBeInTheDocument()
    expect(screen.queryByText('R$ 0,00')).not.toBeInTheDocument()
    await waitFor(() => expect(budgetsApi.month).toHaveBeenCalled())
  })

  it('restaura o drawer e o foco a partir da URL de retorno', async () => {
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({
      month: month({
        categories: [
          {
            scope: 'CATEGORY',
            categoryId: 'cat-food',
            categoryName: 'Alimentação',
            canSetLimit: true,
            limitVersion: null,
            limitWriteToken: null,
            spent: '140.00',
            limit: null,
            remaining: null,
            percentage: null,
            band: null,
            excludedCount: 1,
          },
        ],
      }),
      revision: 'rev-1',
    })
    vi.spyOn(budgetsApi, 'entries').mockResolvedValue({
      items: [ENTRY],
      hasMore: false,
      nextCursor: null,
    })

    renderWithProviders(<BudgetsPage />, {
      route:
        '/budgets?month=2026-11&drawer=contributions&scope=CATEGORY&categoryId=cat-food&focusLineId=line-1',
    })

    const link = await screen.findByRole('link', { name: 'Abrir lançamento Compra 100' })
    await waitFor(() => expect(link).toHaveFocus())
    expect(link.getAttribute('href')).toContain('returnTo=')
    expect(link.getAttribute('href')).toContain('focusLineId%3Dline-1')
    expect(link.getAttribute('href')).toContain('pages%3D1')
  })

  it('recarrega páginas até restaurar a linha focada', async () => {
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({
      month: month({
        categories: [
          {
            scope: 'CATEGORY',
            categoryId: 'cat-food',
            categoryName: 'Alimentação',
            canSetLimit: true,
            limitVersion: null,
            limitWriteToken: null,
            spent: '140.00',
            limit: null,
            remaining: null,
            percentage: null,
            band: null,
            excludedCount: 1,
          },
        ],
      }),
      revision: 'rev-1',
    })
    const entries = vi.spyOn(budgetsApi, 'entries').mockImplementation(async (_month, query) => {
      if (!query.cursor) {
        return { items: [ENTRY], hasMore: true, nextCursor: 'cursor-2' }
      }
      return {
        items: [
          {
            ...ENTRY,
            lineId: 'line-2',
            sourceId: 'tx-2',
            transactionId: 'tx-2',
            description: 'Compra 200',
            contribution: '200.00',
            originalAmount: '-200.00',
          },
        ],
        hasMore: false,
        nextCursor: null,
      }
    })

    renderWithProviders(<BudgetsPage />, {
      route:
        '/budgets?month=2026-11&drawer=contributions&scope=CATEGORY&categoryId=cat-food&pages=2&focusLineId=line-2',
    })

    const link = await screen.findByRole('link', { name: 'Abrir lançamento Compra 200' })
    await waitFor(() => expect(link).toHaveFocus())
    expect(entries).toHaveBeenCalledTimes(2)
    expect(link.getAttribute('href')).toContain('pages%3D2')
  })
})

it('salta para fevereiro bissexto e consulta o mês escolhido', async () => {
  const request = vi
    .spyOn(budgetsApi, 'month')
    .mockResolvedValue({ month: month(), revision: 'rev-1' })
  vi.spyOn(categoriesApi, 'categories').mockResolvedValue({ items: [] })
  renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: /Escolher mês, novembro/ }))
  await user.selectOptions(screen.getByLabelText('Mês'), '02')
  await user.clear(screen.getByLabelText('Ano'))
  await user.type(screen.getByLabelText('Ano'), '2024')
  await user.click(screen.getByRole('button', { name: 'Confirmar' }))
  await waitFor(() => expect(request).toHaveBeenLastCalledWith('2024-02'))
})

it('fecha o editor ao mudar o mês por navegação e restaura o mês ao voltar', async () => {
  vi.spyOn(categoriesApi, 'categories').mockResolvedValue({ items: [] })
  const request = vi
    .spyOn(budgetsApi, 'month')
    .mockResolvedValue({ month: month(), revision: 'rev-1' })
  let navigate!: ReturnType<typeof useNavigate>
  function LocationProbe() {
    navigate = useNavigate()
    return <output>{useLocation().search}</output>
  }
  renderWithProviders(
    <>
      <BudgetsPage />
      <LocationProbe />
    </>,
    { route: '/budgets?month=2026-11' },
  )
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Editar limite' }))
  expect(screen.getByRole('dialog')).toBeVisible()
  await act(() => navigate('/budgets?month=2026-12'))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await waitFor(() => expect(request).toHaveBeenLastCalledWith('2026-12'))
  await act(() => navigate(-1))
  expect(screen.getByRole('button', { name: /Escolher mês, novembro de 2026/ })).toBeVisible()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
