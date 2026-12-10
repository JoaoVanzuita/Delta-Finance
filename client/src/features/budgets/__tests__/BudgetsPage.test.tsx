import userEvent from '@testing-library/user-event'
import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  budgetsApi,
  categoriesApi,
  goalsApi,
  recurringApi,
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

describe('BudgetsPage (Planejar)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(categoriesApi, 'categories').mockResolvedValue({ items: [] })
    vi.spyOn(budgetsApi, 'limits').mockResolvedValue({
      month: '2026-11',
      currency: 'BRL',
      items: [],
    })
    vi.spyOn(recurringApi, 'rules').mockResolvedValue({ items: [], nextCursor: null })
    vi.spyOn(recurringApi, 'agenda').mockResolvedValue({
      items: [],
      nextCursor: null,
      today: '2026-11-10',
      zone: 'America/Sao_Paulo',
      generatedThrough: '2026-12-31',
      coverage: { complete: true, gapFrom: null, gapTo: null },
    })
    vi.spyOn(goalsApi, 'goals').mockResolvedValue({ items: [] })
  })

  it('reúne herói, contas fixas e metas em uma página sem abas', async () => {
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({ month: month(), revision: 'rev-1' })
    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })

    expect(await screen.findByText('Ainda pode gastar')).toBeInTheDocument()
    expect(screen.getAllByText(/R\$\s*110,00/).length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: 'Contas fixas' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Metas' })).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.queryByText(/Ver composição/)).not.toBeInTheDocument()
    // Tocar na categoria leva ao Extrato do recorte.
    expect(screen.getByRole('link', { name: 'Ver lançamentos de Alimentação' })).toHaveAttribute(
      'href',
      expect.stringContaining('/transactions?'),
    )
  })

  it('edita o limite tocando no valor, sem diálogo', async () => {
    const user = userEvent.setup()
    const base = month()
    const food = {
      ...base.categories[0]!,
      limit: '400.00',
      limitWriteToken: 'token-food',
      limitVersion: 1,
      remaining: '260.00',
    }
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({
      month: { ...base, categories: [food] },
      revision: 'rev-1',
    })
    const put = vi.spyOn(budgetsApi, 'putCategory').mockResolvedValue({
      scope: 'CATEGORY',
      categoryId: 'cat-food',
      month: '2026-11',
      currency: 'BRL',
      limit: '500.00',
      version: 2,
      writeToken: 't2',
      effectiveFrom: '2026-11',
      derived: false,
    })
    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })

    await user.click(await screen.findByRole('button', { name: 'Editar limite de Alimentação' }))
    const field = screen.getByLabelText(/Limite de Alimentação/)
    await user.clear(field)
    await user.type(field, '500,00')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() =>
      expect(put).toHaveBeenCalledWith(
        '2026-11',
        'cat-food',
        { limit: '500.00', currency: 'BRL' },
        'token-food',
        'FROM_HERE',
      ),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('em mês passado pergunta só este mês ou daqui em diante', async () => {
    const user = userEvent.setup()
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({ month: month(), revision: 'rev-1' })
    const put = vi.spyOn(budgetsApi, 'putCategory').mockResolvedValue({
      scope: 'CATEGORY',
      categoryId: 'cat-food',
      month: '2020-01',
      currency: 'BRL',
      limit: '90.00',
      version: 1,
      writeToken: 't',
      effectiveFrom: '2020-01',
      derived: false,
    })
    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2020-01' })

    await user.click(await screen.findByRole('button', { name: 'Definir limite de Alimentação' }))
    await user.type(screen.getByLabelText(/Limite de Alimentação/), '90')
    await user.click(screen.getByRole('radio', { name: 'Só este mês' }))
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() =>
      expect(put).toHaveBeenCalledWith(
        '2020-01',
        'cat-food',
        { limit: '90', currency: 'BRL' },
        expect.stringMatching(/^create\//),
        'ONLY_THIS_MONTH',
      ),
    )
  })

  it('mostra o erro e permite tentar novamente quando a leitura falha', async () => {
    vi.spyOn(budgetsApi, 'month').mockRejectedValue(
      new ApiError(500, 'INTERNAL_ERROR', 'Falha ao ler o mês.'),
    )
    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar os gastos',
    )
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
  })
})
