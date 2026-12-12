import userEvent from '@testing-library/user-event'
import { screen, waitFor, within } from '@testing-library/react'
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
    expect(screen.getByRole('button', { name: /Alimentação/ })).toBeInTheDocument()
    expect(document.querySelector('.decoration-dotted')).toBeNull()
  })

  it('rotula a linha com o que sobra e o que passou', async () => {
    const base = month()
    const row = (name: string, id: string, spent: string, limit: string) => ({
      ...base.categories[0]!,
      categoryId: id,
      categoryName: name,
      spent,
      limit,
      limitWriteToken: `t-${id}`,
      limitVersion: 1,
    })
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({
      month: {
        ...base,
        categories: [
          row('Alimentação', 'cat-food', '320.00', '500.00'),
          row('Transporte', 'cat-transport', '540.00', '500.00'),
          { ...base.categories[0]!, categoryId: 'cat-fun', categoryName: 'Lazer', spent: '70.00' },
        ],
      },
      revision: 'rev-1',
    })
    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })

    const food = await screen.findByRole('button', { name: /Alimentação/ })
    expect(food).toHaveTextContent('R$ 180 livre')
    expect(food).toHaveTextContent('R$ 320 de R$ 500')
    const transport = screen.getByRole('button', { name: /Transporte/ })
    expect(transport).toHaveTextContent('R$ 40 acima')
    expect(screen.getByText('R$ 40 acima')).toHaveClass('text-danger')
    const fun = screen.getByRole('button', { name: /Lazer/ })
    expect(fun).toHaveTextContent('Sem limite')
    expect(fun).toHaveTextContent('R$ 70')
  })

  it('abre o editor único ao tocar na linha, com valor atual e link para lançamentos', async () => {
    const user = userEvent.setup()
    const base = month()
    const food = {
      ...base.categories[0]!,
      limit: '500.00',
      limitWriteToken: 'token-food',
      limitVersion: 1,
    }
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({
      month: { ...base, categories: [food] },
      revision: 'rev-1',
    })
    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })

    await user.click(await screen.findByRole('button', { name: /Alimentação/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Editar limite' })
    expect(within(dialog).getByLabelText('Valor em reais')).toHaveValue('500,00')
    expect(within(dialog).getByRole('link', { name: 'Ver lançamentos' })).toHaveAttribute(
      'href',
      expect.stringContaining('categoryId=cat-food'),
    )
    expect(within(dialog).getByRole('button', { name: 'Remover limite' })).toBeInTheDocument()
  })

  it('mostra o ritmo por dia no mês corrente, contando hoje', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-19T15:00:00-03:00'))
    try {
      const base = month()
      vi.spyOn(budgetsApi, 'month').mockResolvedValue({
        month: {
          ...base,
          general: { ...base.general, spent: '1800.00', limit: '3000.00', remaining: '1200.00' },
        },
        revision: 'rev-1',
      })
      renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })
      const hero = await screen.findByRole('region', { name: 'Orçamento do mês' })
      expect(hero).toHaveTextContent('Gasto no mês')
      expect(hero).toHaveTextContent(/1\.800,00/)
      expect(hero).toHaveTextContent('Limite')
      expect(hero).toHaveTextContent(/3\.000,00/)
      expect(hero).toHaveTextContent('Ainda pode gastar')
      expect(hero).toHaveTextContent(/1\.200,00/)
      expect(hero).toHaveTextContent('R$ 100 por dia')
      expect(screen.getByRole('button', { name: 'Editar limite' })).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('com limite derivado das categorias compara só o gasto delas e mostra o total à parte', async () => {
    const base = month()
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({
      month: {
        ...base,
        general: {
          ...base.general,
          spent: '2000.00',
          limitedSpent: '140.00',
          limit: '500.00',
          remaining: '360.00',
          percentage: '28',
          limitDerived: true,
          limitWriteToken: null,
        },
      },
      revision: 'rev-1',
    })
    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })
    const hero = await screen.findByRole('region', { name: 'Orçamento do mês' })
    // Em destaque, o gasto do mês todo; o limite e o saldo vêm da comparação só das categorias com limite.
    expect(hero).toHaveTextContent('Gasto no mês')
    expect(hero).toHaveTextContent(/2\.000,00/)
    expect(hero).toHaveTextContent('Limite')
    expect(hero).toHaveTextContent(/500,00/)
    expect(hero).toHaveTextContent('R$ 140 de R$ 500 nas categorias com limite')
    expect(hero).toHaveTextContent('Ainda pode gastar')
    expect(hero).toHaveTextContent(/360,00/)
    expect(screen.queryByText('Acima do limite')).not.toBeInTheDocument()
  })

  it('em outro mês mostra só gasto e limite, sem ritmo', async () => {
    vi.spyOn(budgetsApi, 'month').mockResolvedValue({ month: month(), revision: 'rev-1' })
    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })
    const hero = await screen.findByRole('region', { name: 'Orçamento do mês' })
    expect(hero).toHaveTextContent(/140,00/)
    expect(hero).toHaveTextContent(/250,00/)
    expect(hero).not.toHaveTextContent('por dia')
  })

  it('edita o limite no editor da folha', async () => {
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

    await user.click(await screen.findByRole('button', { name: /Alimentação/ }))
    const field = await screen.findByLabelText('Valor em reais')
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

    await user.click(await screen.findByRole('button', { name: /Alimentação/ }))
    await user.type(await screen.findByLabelText('Valor em reais'), '90')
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
